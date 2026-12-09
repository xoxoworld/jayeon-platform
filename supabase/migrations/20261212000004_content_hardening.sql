-- Stage 4 hardening: serialise move_faq with inserts, DB-side length limits, strict save_site_stats input.

-- ── move_faq: same advisory lock (key + scope) as the faqs_set_scope trigger ──
create or replace function public.move_faq(p_id bigint, p_direction text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_self public.faqs;
  v_other public.faqs;
  v_count int;
begin
  if p_direction not in ('up', 'down') then
    raise exception 'invalid direction %', p_direction using errcode = '22023';
  end if;

  select * into v_self from public.faqs where id = p_id;
  if not found then
    return false;
  end if;

  -- Same key and scope encoding as faqs_set_scope (1 = demo, 0 = real); held until commit.
  perform pg_advisory_xact_lock(hashtext('faqs_admin:sort_order'), case when v_self.is_demo then 1 else 0 end);

  -- Re-read: the row may have moved or vanished while waiting for the lock.
  select * into v_self from public.faqs where id = p_id;
  if not found then
    return false;
  end if;

  if p_direction = 'up' then
    select * into v_other from public.faqs f
    where f.is_demo = v_self.is_demo and (f.sort_order, f.id) < (v_self.sort_order, v_self.id)
    order by f.sort_order desc, f.id desc limit 1;
  else
    select * into v_other from public.faqs f
    where f.is_demo = v_self.is_demo and (f.sort_order, f.id) > (v_self.sort_order, v_self.id)
    order by f.sort_order asc, f.id asc limit 1;
  end if;
  if not found then
    return false;
  end if;

  begin
    update public.faqs
      set sort_order = case id when v_self.id then v_other.sort_order else v_self.sort_order end
      where id in (v_self.id, v_other.id);
    get diagnostics v_count = row_count;
    if v_count <> 2 then
      raise exception 'not editable' using errcode = 'P0002';
    end if;
  exception when sqlstate 'P0002' then
    return false; -- the sub-transaction is rolled back, nothing changed
  end;
  return true;
end;
$$;

revoke execute on function public.move_faq(bigint, text) from public, anon;
grant execute on function public.move_faq(bigint, text) to authenticated;

-- ── length limits (mirror lib/content/limits) ─────────────────────────────
alter table public.faqs
  add constraint faqs_question_length check (char_length(question) between 1 and 200),
  add constraint faqs_answer_length check (char_length(answer) between 1 and 2000);

alter table public.site_stats
  add constraint site_stats_label_length check (char_length(label) between 1 and 30),
  add constraint site_stats_suffix_length check (char_length(suffix) <= 10);

-- ── save_site_stats: exactly 4 entries ────────────────────────────────────
create or replace function public.save_site_stats(p_stats jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_count int;
begin
  if jsonb_typeof(p_stats) is distinct from 'array' or jsonb_array_length(p_stats) <> 4 then
    raise exception 'p_stats must be an array of 4 stats' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_stats)
  loop
    update public.site_stats
      set label = v_item->>'label',
          value = (v_item->>'value')::int,
          suffix = v_item->>'suffix'
      where key = v_item->>'key'
        and is_demo = (public.current_app_role() = 'demo');
    get diagnostics v_count = row_count;
    if v_count = 0 then
      raise exception 'site stat not editable: %', v_item->>'key' using errcode = '42501';
    end if;
  end loop;
end;
$$;

revoke execute on function public.save_site_stats(jsonb) from public, anon;
grant execute on function public.save_site_stats(jsonb) to authenticated;

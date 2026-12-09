-- Stage 4: FAQ admin permissions.
--   anon      → published, non-demo faqs only
--   owner     → read / create / edit / delete real faqs
--   staff     → read / create / edit real faqs, never delete
--   demo      → read / create / edit / delete demo faqs only (max 20 rows)
-- Enforced here (RLS + column grants + triggers), not in the UI.

-- ── columns ───────────────────────────────────────────────────────────────
alter table public.faqs
  add column is_demo boolean not null default false;

-- Demo copies of the current real faqs (data only; is_seed stays false).
insert into public.faqs (question, answer, sort_order, is_published, is_seed, is_demo)
select question, answer, sort_order, is_published, false, true
from public.faqs
where not is_demo;

-- ── helpers ───────────────────────────────────────────────────────────────
-- Demo is a shared public account: cap the number of demo faq rows (reset copies included).
-- VOLATILE + advisory lock, see demo_work_allowed in works_cms.
create or replace function public.demo_faq_allowed()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'demo' then
    return true;
  end if;
  perform pg_advisory_xact_lock(hashtext('faqs_admin:demo_faqs'));
  return (select count(*) from public.faqs where is_demo) < 20;
end;
$$;

revoke execute on function public.demo_faq_allowed() from public, anon;
grant execute on function public.demo_faq_allowed() to authenticated, service_role;

-- ── triggers ──────────────────────────────────────────────────────────────
-- Scope and position are decided by the database; the client cannot send them.
-- A null role (service role, seeding) keeps the values it supplies itself.
create or replace function public.faqs_set_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is null then
    return new;
  end if;
  new.is_demo := public.current_app_role() = 'demo';
  perform pg_advisory_xact_lock(hashtext('faqs_admin:sort_order'), case when new.is_demo then 1 else 0 end);
  new.sort_order := coalesce((select max(f.sort_order) from public.faqs f where f.is_demo = new.is_demo), -1) + 1;
  return new;
end;
$$;

revoke execute on function public.faqs_set_scope() from public, anon, authenticated;

create trigger faqs_set_scope
  before insert on public.faqs
  for each row execute function public.faqs_set_scope();

-- Swaps sort_order with the neighbour above/below among the rows RLS lets the caller see
-- (same is_demo scope). Returns false and changes nothing when there is no neighbour or
-- either row is not editable.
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

-- ── privileges ────────────────────────────────────────────────────────────
revoke all on public.faqs from authenticated;
grant select, delete on public.faqs to authenticated;
grant insert (question, answer, is_published) on public.faqs to authenticated;
grant update (question, answer, sort_order, is_published) on public.faqs to authenticated;
grant usage on sequence public.faqs_id_seq to authenticated;

-- ── policies ──────────────────────────────────────────────────────────────
-- Public read is anon only: policies are OR-ed, so leaving authenticated here
-- would let demo read real faqs.
drop policy "published faqs are public" on public.faqs;
create policy "published faqs are public" on public.faqs
  for select to anon using (is_published and not is_demo);

create policy "admins read own scope faqs" on public.faqs
  for select to authenticated
  using (
    (public.current_app_role() in ('owner', 'staff') and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  );

create policy "admins add faqs" on public.faqs
  for insert to authenticated
  with check (public.current_app_role() is not null and public.demo_faq_allowed());

create policy "admins update own scope faqs" on public.faqs
  for update to authenticated
  using (
    (public.current_app_role() in ('owner', 'staff') and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  )
  with check (
    (public.current_app_role() in ('owner', 'staff') and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  );

create policy "owner and demo delete own scope faqs" on public.faqs
  for delete to authenticated
  using (
    (public.current_app_role() = 'owner' and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  );

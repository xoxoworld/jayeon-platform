-- Stage 4: site stats (the 4 main-page numbers) admin permissions.
--   anon         → real stats only
--   owner, staff → read / edit real stats (label, value, suffix only)
--   demo         → read / edit demo stats only
-- Nobody can insert or delete rows: the 4 keys are fixed.
-- Enforced here (RLS + column grants + check), not in the UI.

-- ── columns ───────────────────────────────────────────────────────────────
alter table public.site_stats
  add column is_demo boolean not null default false;

alter table public.site_stats drop constraint site_stats_pkey;
alter table public.site_stats add primary key (key, is_demo);

alter table public.site_stats
  add constraint site_stats_value_nonnegative check (value >= 0);

-- Demo copies of the current real stats.
insert into public.site_stats (key, label, value, suffix, sort_order, is_demo)
select key, label, value, suffix, sort_order, true
from public.site_stats
where not is_demo;

-- ── atomic save ───────────────────────────────────────────────────────────
-- p_stats: [{key, label, value, suffix}]. Runs as the caller, so RLS decides which
-- rows are editable; the scope (real / demo) comes from the role, never the client.
-- If any key matches no editable row the whole call fails and nothing is saved.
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

-- ── privileges ────────────────────────────────────────────────────────────
revoke all on public.site_stats from authenticated;
grant select on public.site_stats to authenticated;
grant update (label, value, suffix) on public.site_stats to authenticated;

-- ── policies ──────────────────────────────────────────────────────────────
-- Public read is anon only: policies are OR-ed, so leaving authenticated here
-- would let demo read real stats.
drop policy "site stats are public" on public.site_stats;
create policy "site stats are public" on public.site_stats
  for select to anon using (not is_demo);

create policy "admins read own scope site stats" on public.site_stats
  for select to authenticated
  using (
    (public.current_app_role() in ('owner', 'staff') and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  );

create policy "admins update own scope site stats" on public.site_stats
  for update to authenticated
  using (
    (public.current_app_role() in ('owner', 'staff') and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  )
  with check (
    (public.current_app_role() in ('owner', 'staff') and not is_demo)
    or (public.current_app_role() = 'demo' and is_demo)
  );

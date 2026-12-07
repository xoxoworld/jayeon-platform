-- Review fixes for stage 2.
-- 1) Do not depend on the project's default table privileges: some Supabase
--    projects (and the local CLI stack) auto-grant everything on new tables to
--    anon/authenticated, which would make the column-level UPDATE grant moot.
--    Revoke first, then grant exactly what the policies expect.
revoke all on public.profiles, public.inquiries, public.inquiry_notes, public.rate_limits
  from anon, authenticated;
revoke all on sequence public.inquiry_notes_id_seq from anon, authenticated;

grant select, delete on public.inquiries to authenticated;
grant update (status, assignee_id) on public.inquiries to authenticated;
grant select, insert, delete on public.inquiry_notes to authenticated;
grant usage on sequence public.inquiry_notes_id_seq to authenticated;
grant select, update on public.profiles to authenticated;

-- 2) The demo quota covers every history row a demo account causes — notes and
--    trigger-written status changes — so status flapping can't flood the shared
--    timeline either. 100 rows between nightly resets.
create or replace function public.demo_quota_left()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'demo' then
    return true;
  end if;
  return (
    select count(*) from public.inquiry_notes n
    join public.profiles p on p.id = n.author_id
    where p.role = 'demo'
  ) < 100;
end;
$$;

create or replace function public.demo_note_allowed(p_body text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_app_role() is distinct from 'demo' then
    return true;
  end if;
  return char_length(p_body) <= 300 and public.demo_quota_left();
end;
$$;

revoke execute on function public.demo_quota_left() from public, anon;
grant execute on function public.demo_quota_left() to authenticated, service_role;

drop policy "admins update visible inquiries" on public.inquiries;
create policy "admins update visible inquiries" on public.inquiries
  for update to authenticated
  using (
    public.current_app_role() in ('owner', 'staff')
    or (public.current_app_role() = 'demo' and source = 'seed')
  )
  with check (
    public.current_app_role() in ('owner', 'staff')
    or (public.current_app_role() = 'demo' and source = 'seed' and public.demo_quota_left())
  );

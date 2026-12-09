-- Stage 3 review fixes: bound what the demo role can do with its own JWT.
--
-- 1. uploads_insert_allowed(): a demo user may hold at most 10 objects in its own
--    uploads/<uid>/ folder (pending originals), so the bucket policy cannot be
--    used to park unlimited files. Other roles are unrestricted.
-- 2. demo_upload_allowed(): cheap pre-check of the 30-uploads-per-day demo cap so
--    the server action can refuse before downloading/processing anything. The
--    table has no user column, so it counts all rows like work_image_allowed.
--    work_image_allowed refuses once count > 30 (its own row is already counted by
--    the BEFORE INSERT trigger), so "count >= 30" means no room is left.

create or replace function public.uploads_insert_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_app_role() = 'demo' then
      (select count(*)
         from storage.objects o
        where o.bucket_id = 'uploads'
          and (storage.foldername(o.name))[1] = auth.uid()::text) < 10
    else true
  end;
$$;

create or replace function public.demo_upload_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_app_role() = 'demo' then
      (select count(*) from public.demo_uploads) < 30
    else true
  end;
$$;

revoke execute on function public.uploads_insert_allowed() from public, anon;
revoke execute on function public.demo_upload_allowed() from public, anon;
grant execute on function public.uploads_insert_allowed() to authenticated;
grant execute on function public.demo_upload_allowed() to authenticated;

drop policy "uploads: own folder insert" on storage.objects;
create policy "uploads: own folder insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and public.current_app_role() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.uploads_insert_allowed()
  );

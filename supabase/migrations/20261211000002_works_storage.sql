-- Stage 3: private buckets for CMS originals (uploads) and demo-work images
-- (portfolio-demo). Public `portfolio` keeps service-role-only writes.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public)
values ('portfolio-demo', 'portfolio-demo', false)
on conflict (id) do update set public = excluded.public;

-- uploads: any role holder, only inside their own <uid>/ folder.
create policy "uploads: own folder insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and public.current_app_role() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "uploads: own folder select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'uploads'
    and public.current_app_role() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "uploads: own folder delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'uploads'
    and public.current_app_role() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- portfolio-demo: read-only (signed URLs) for any role holder; writes are
-- service-role only. No authenticated write policies exist on portfolio or
-- portfolio-demo.
create policy "portfolio-demo: roles can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-demo' and public.current_app_role() is not null);

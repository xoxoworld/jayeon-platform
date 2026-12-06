-- New tables get no default privileges on this project: grant explicitly.
-- RLS policies (previous migration) still decide which rows anon/authenticated see.

grant usage on schema public to anon, authenticated, service_role;

grant select on public.categories, public.works, public.work_images, public.faqs, public.site_stats
  to anon, authenticated;

grant all on public.categories, public.works, public.work_images, public.faqs, public.site_stats
  to service_role;
grant usage, select on all sequences in schema public to service_role;

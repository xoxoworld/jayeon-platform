-- Stage 5: re-seeding keeps work ids (the id is the detail page URL).
-- Seed works are upserted by legacy_id instead of deleted and re-inserted:
--   * listed rows keep their id; every seed field (detail fields included) is
--     overwritten, because the seed files are the source of truth for seed rows
--   * only is_seed rows missing from p_works are deleted
--   * work_images of seed works are deleted and inserted again
--   * faqs as before
-- Still one transaction: any failure (e.g. a duplicate legacy_id in p_works)
-- rolls everything back. Same signature, security and grants as 20261211000003.
create or replace function public.reseed_public_content(p_works jsonb, p_images jsonb, p_faqs jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.works w
  where w.is_seed
    and not exists (
      select 1 from jsonb_array_elements(p_works) as e(value)
      where (e.value->>'legacy_id')::int = w.legacy_id
    );

  insert into public.works (
    legacy_id, category_slug, cover_path, sort_order, is_published, is_seed,
    title, region_code, status, started_on, completed_on, scale, client_type, summary, is_featured
  )
  select
    w.legacy_id, w.category_slug, null, w.sort_order, true, true,
    w.title, w.region_code, coalesce(w.status, 'completed'), w.started_on, w.completed_on,
    w.scale, w.client_type, w.summary, coalesce(w.is_featured, false)
  from jsonb_to_recordset(p_works) as w(
    legacy_id int, category_slug text, sort_order int,
    title text, region_code text, status text, started_on date, completed_on date,
    scale text, client_type text, summary text, is_featured boolean
  )
  on conflict (legacy_id) do update set
    category_slug = excluded.category_slug,
    cover_path    = excluded.cover_path,
    sort_order    = excluded.sort_order,
    is_published  = excluded.is_published,
    is_seed       = excluded.is_seed,
    title         = excluded.title,
    region_code   = excluded.region_code,
    status        = excluded.status,
    started_on    = excluded.started_on,
    completed_on  = excluded.completed_on,
    scale         = excluded.scale,
    client_type   = excluded.client_type,
    summary       = excluded.summary,
    is_featured   = excluded.is_featured;

  delete from public.work_images wi
  using public.works w
  where wi.work_id = w.id and w.is_seed;

  insert into public.work_images (work_id, path, thumb_path, sort_order)
  select works.id, i.path, i.thumb_path, i.sort_order
  from jsonb_to_recordset(p_images) as i(legacy_id int, path text, thumb_path text, sort_order int)
  join public.works on works.legacy_id = i.legacy_id and works.is_seed;

  delete from public.faqs where is_seed;

  insert into public.faqs (question, answer, sort_order, is_published, is_seed)
  select f.question, f.answer, (e.ord - 1)::int, true, true
  from jsonb_array_elements(p_faqs) with ordinality as e(value, ord)
  cross join lateral jsonb_to_record(e.value) as f(question text, answer text);
end;
$$;

revoke execute on function public.reseed_public_content(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.reseed_public_content(jsonb, jsonb, jsonb) to service_role;

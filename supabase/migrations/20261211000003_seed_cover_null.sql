-- Seed works no longer pin a cover_path: the first image (by sort_order) is the cover,
-- so admin reordering of images changes the cover. Same function otherwise.
create or replace function public.reseed_public_content(p_works jsonb, p_images jsonb, p_faqs jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.works where is_seed;

  insert into public.works (legacy_id, category_slug, cover_path, sort_order, is_published, is_seed)
  select w.legacy_id, w.category_slug, null, w.sort_order, true, true
  from jsonb_to_recordset(p_works) as w(legacy_id int, category_slug text, sort_order int);

  insert into public.work_images (work_id, path, thumb_path, sort_order)
  select works.id, i.path, i.thumb_path, i.sort_order
  from jsonb_to_recordset(p_images) as i(legacy_id int, path text, thumb_path text, sort_order int)
  join public.works on works.legacy_id = i.legacy_id;

  delete from public.faqs where is_seed;

  insert into public.faqs (question, answer, sort_order, is_published, is_seed)
  select f.question, f.answer, (e.ord - 1)::int, true, true
  from jsonb_array_elements(p_faqs) with ordinality as e(value, ord)
  cross join lateral jsonb_to_record(e.value) as f(question text, answer text);
end;
$$;

revoke execute on function public.reseed_public_content(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.reseed_public_content(jsonb, jsonb, jsonb) to service_role;

-- Existing seed rows: the first image becomes the cover (see fetchWorks fallback).
update public.works set cover_path = null where is_seed;

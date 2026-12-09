-- Stage 4: demo copies of faqs and site_stats are rebuilt from the real rows by one
-- function, called from the nightly reset and from the seed script (a fresh `db reset`
-- has empty tables when the stage-4 migrations run, so they made no copies then).
-- Service role only: it runs with a null app role, so faqs_set_scope keeps is_demo as given.
create or replace function public.rebuild_demo_content()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.faqs where is_demo;
  insert into public.faqs (question, answer, sort_order, is_published, is_seed, is_demo)
  select question, answer, sort_order, is_published, false, true
  from public.faqs
  where not is_demo;

  delete from public.site_stats where is_demo;
  insert into public.site_stats (key, label, value, suffix, sort_order, is_demo)
  select key, label, value, suffix, sort_order, true
  from public.site_stats
  where not is_demo;
end;
$$;

revoke execute on function public.rebuild_demo_content() from public, anon, authenticated;
grant execute on function public.rebuild_demo_content() to service_role;

-- Stage 4: the nightly reset also rebuilds the demo faq and stats copies.
-- Same signature and grants as 20261211000004.
create or replace function public.reset_demo_data(p_inquiries jsonb, p_owner uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_note jsonb;
  v_id   uuid;
begin
  delete from public.inquiries where source = 'seed';

  for v_item in select * from jsonb_array_elements(p_inquiries) loop
    insert into public.inquiries (source, name, phone, category, area, detail, status, assignee_id, created_at, updated_at)
    values (
      'seed',
      v_item->>'name',
      v_item->>'phone',
      v_item->>'category',
      v_item->>'area',
      v_item->>'detail',
      v_item->>'status',
      case when v_item->>'assignee' = 'owner' then p_owner end,
      now() - make_interval(days => (v_item->>'days_ago')::int),
      now() - make_interval(days => (v_item->>'days_ago')::int)
    )
    returning id into v_id;

    for v_note in select * from jsonb_array_elements(coalesce(v_item->'notes', '[]'::jsonb)) loop
      insert into public.inquiry_notes (inquiry_id, author_id, kind, body, from_status, to_status, created_at)
      values (
        v_id,
        p_owner,
        v_note->>'kind',
        v_note->>'body',
        v_note->>'from_status',
        v_note->>'to_status',
        now() - make_interval(days => (v_note->>'days_ago')::int)
      );
    end loop;
  end loop;

  delete from public.inquiries where source = 'public' and created_at < now() - interval '7 days';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  delete from public.works where is_demo;
  delete from public.demo_uploads where true;
  perform public.rebuild_demo_content();
end;
$$;

revoke execute on function public.reset_demo_data(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.reset_demo_data(jsonb, uuid) to service_role;

-- Nightly demo reset (scripts/reset.ts via GitHub Actions). One transaction:
-- seed inquiries go back to their seeded state, public submissions older than
-- 7 days are purged, stale rate-limit windows are dropped.
-- Seed rows are inserted directly, so the status-history trigger does not fire;
-- their history notes come from the seed file.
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
end;
$$;

revoke execute on function public.reset_demo_data(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.reset_demo_data(jsonb, uuid) to service_role;

-- Stage 7: deliver public inquiries to sitequote (견적 관리 데모).
-- Delivery state lives on the inquiry row. Only the service role writes it: the inquiry route
-- (right after the response, via after()) and the cron route UptimeRobot calls every 5 minutes.
-- Admins read it through the existing table-level select grant; column updates stay limited
-- to status and assignee_id.
-- Rows that exist before this migration (seed and old public ones) keep forward_status null
-- and are never sent.

alter table public.inquiries
  add column forward_status   text check (forward_status in ('pending', 'sent', 'failed')),
  add column forward_attempts int not null default 0 check (forward_attempts >= 0),
  add column forward_next_at  timestamptz,
  add column forward_error    text check (char_length(forward_error) <= 40),
  add column forwarded_at     timestamptz;

create index inquiries_forward_due_idx on public.inquiries (forward_next_at)
  where forward_status = 'pending';

-- Same as 20261209000002, except new public inquiries start as pending and due now.
create or replace function public.submit_inquiry(
  p_ip_hash        text,
  p_name           text,
  p_phone          text,
  p_category       text,
  p_area           text,
  p_detail         text,
  p_window_max     int default 3,
  p_window_minutes int default 10,
  p_daily_max      int default 200
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window_seconds int := p_window_minutes * 60;
  v_window_start   timestamptz := to_timestamp(floor(extract(epoch from now()) / v_window_seconds) * v_window_seconds);
  v_count          int;
  v_id             uuid;
begin
  insert into public.rate_limits as r (ip_hash, window_start, count)
  values (p_ip_hash, v_window_start, 1)
  on conflict (ip_hash, window_start) do update set count = r.count + 1
  returning r.count into v_count;
  if v_count > p_window_max then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.rate_limits as r (ip_hash, window_start, count)
  values ('__global__', date_trunc('day', now()), 1)
  on conflict (ip_hash, window_start) do update set count = r.count + 1
  returning r.count into v_count;
  if v_count > p_daily_max then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.inquiries (source, name, phone, category, area, detail, forward_status, forward_next_at)
  values ('public', p_name, p_phone, p_category, p_area, p_detail, 'pending', now())
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.submit_inquiry(text, text, text, text, text, text, int, int, int)
  from public, anon, authenticated;
grant execute on function public.submit_inquiry(text, text, text, text, text, text, int, int, int)
  to service_role;

-- Claims due deliveries so two senders (after() and the cron URL) never send the same row:
-- a claimed row is pushed 2 minutes ahead, and skip locked lets a parallel claim pass it by.
-- If both still send, sitequote's Idempotency-Key makes the second one a no-op.
create or replace function public.claim_inquiry_forwards(p_id uuid default null, p_limit int default 5)
returns table (
  id               uuid,
  name             text,
  phone            text,
  category         text,
  area             text,
  detail           text,
  forward_attempts int
)
language sql
security invoker
set search_path = ''
as $$
  update public.inquiries i
     set forward_next_at = now() + interval '2 minutes'
   where i.id in (
           select d.id from public.inquiries d
            where d.forward_status = 'pending'
              and d.forward_next_at <= now()
              and (p_id is null or d.id = p_id)
            order by d.forward_next_at
            limit greatest(p_limit, 0)
            for update skip locked
         )
  returning i.id, i.name, i.phone, i.category, i.area, i.detail, i.forward_attempts
$$;

revoke execute on function public.claim_inquiry_forwards(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_inquiry_forwards(uuid, int) to service_role;

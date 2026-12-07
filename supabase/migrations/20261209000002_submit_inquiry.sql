-- Public inquiry submission. Only the service role may call it, and the app
-- calls it only from POST /api/inquiries, so the per-IP limit and the honeypot
-- in front of it cannot be bypassed with the public anon key.
-- Counter bumps and the insert share one transaction: a rejected or invalid
-- submission rolls its counts back.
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

  insert into public.inquiries (source, name, phone, category, area, detail)
  values ('public', p_name, p_phone, p_category, p_area, p_detail)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.submit_inquiry(text, text, text, text, text, text, int, int, int)
  from public, anon, authenticated;
grant execute on function public.submit_inquiry(text, text, text, text, text, text, int, int, int)
  to service_role;

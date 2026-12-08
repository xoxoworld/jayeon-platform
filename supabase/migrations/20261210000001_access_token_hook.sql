-- Custom access token hook: copies profiles.role into the access token as the
-- `app_role` claim so separately deployed services (visit-booking-api) can
-- authorize without querying this database. No profile -> no claim.

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  claims jsonb;
  user_role text;
begin
  select p.role::text into user_role
  from public.profiles p
  where p.id = (event->>'user_id')::uuid;

  claims := event->'claims';
  if user_role is not null then
    claims := jsonb_set(claims, '{app_role}', to_jsonb(user_role));
    event := jsonb_set(event, '{claims}', claims);
  end if;

  return event;
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;

grant select on table public.profiles to supabase_auth_admin;
create policy "auth admin reads roles" on public.profiles
  for select to supabase_auth_admin using (true);

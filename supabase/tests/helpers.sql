-- Shared test helpers, loaded by each *.test.sql with \i.
-- Run SQL and insist it fails with an error whose message contains `code`.
create or replace function pg_temp.expect_error(q text, code text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'expected error % but % succeeded', code, q;
exception when others then
  if sqlerrm not like '%' || code || '%' then
    raise exception 'expected error % from %, got: %', code, q, sqlerrm;
  end if;
end $$;
create or replace function pg_temp.eq(got anyelement, want anyelement, what text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;
-- become a signed-in browser user (same rights as the anon key + their JWT)
create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  execute 'set role service_role';
end $$;
-- make a user with a handle (the auth trigger creates the profile)
create or replace function pg_temp.new_user(handle text, admin boolean default false) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into auth.users (email) values (handle || '@test.local') returning id into v;
  update public.profiles set handle = new_user.handle, is_admin = admin where id = v;
  return v;
end $$;

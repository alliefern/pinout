-- Top Friends rules from migration 0022. NOTICE "ok ..." lines are the passing checks.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('tf_maya') as a, pg_temp.new_user('tf_rook') as b, pg_temp.new_user('tf_banned') as c \gset
select array_agg(pg_temp.new_user('tf_pal' || i)) as pals from generate_series(1, 10) i \gset
update public.profiles set banned_at = now() where id = :'c';

select pg_temp.as_user(:'a');
do $$
declare
  me uuid := auth.uid();
  rook uuid := (select id from public.profiles where handle = 'tf_rook');
  pals uuid[] := (select array_agg(id order by handle) from public.profiles where handle like 'tf_pal%');
begin
  perform public.set_top_friends(array[pals[3], rook, pals[1], rook, me]);
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = me), 3, 'duplicates and yourself are skipped');
  perform pg_temp.eq((select friend_id from public.profile_top_friends where user_id = me order by position limit 1), pals[3], 'your order is kept');
  perform pg_temp.expect_error(format('select public.set_top_friends(%L::uuid[])', pals[1:9]), 'top_friends_max');
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = me), 3, 'a refused list changes nothing');
  perform public.set_top_friends(pals[1:8]);
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = me), 8, 'eight is fine');
  perform pg_temp.expect_error(format('insert into public.profile_top_friends (friend_id) values (%L)', pals[9]), 'row-level security');
  perform pg_temp.expect_error(format('insert into public.profile_top_friends (user_id, friend_id) values (%L, %L)', rook, pals[9]), 'row-level security');
  perform pg_temp.expect_error(format('insert into public.profile_top_friends (friend_id) values (%L)', me), 'row-level security');
  raise notice 'ok   up to 8 top friends, in your order, no duplicates, not yourself, only your own list';
  perform public.set_top_friends('{}');
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = me), 0, 'an empty list clears it');
  perform public.set_top_friends(array[rook, pals[2]]);
  raise notice 'ok   an empty list clears your top friends';
end $$;
reset role;

select pg_temp.as_user(:'b');
do $$
declare maya uuid := (select id from public.profiles where handle = 'tf_maya');
begin
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = maya), 2, 'anyone can read a top friends list');
  perform public.set_top_friends('{}');
  delete from public.profile_top_friends where user_id = maya;
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = maya), 2, 'nobody else can clear it');
  raise notice 'ok   top friends are public to read, private to write';
end $$;
reset role;

select pg_temp.as_user(:'c');
do $$ begin
  perform pg_temp.expect_error(format('select public.set_top_friends(array[%L]::uuid[])', (select id from public.profiles where handle = 'tf_rook')), 'row-level security');
  raise notice 'ok   banned members can''t set top friends';
end $$;
reset role;

do $$ begin
  set local role anon;
  perform pg_temp.expect_error('select public.set_top_friends(''{}'')', 'permission denied');
  raise notice 'ok   signed-out visitors can''t call set_top_friends';
end $$;
reset role;

-- deleting a friend's account takes them off everyone's list
do $$ begin
  delete from auth.users where id = (select id from public.profiles where handle = 'tf_rook');
  perform pg_temp.eq((select count(*)::int from public.profile_top_friends where user_id = (select id from public.profiles where handle = 'tf_maya')), 1, 'cascade');
  raise notice 'ok   a deleted account drops off everyone''s top friends';
end $$;

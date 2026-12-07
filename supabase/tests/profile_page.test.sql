-- Profile page rules from migration 0021. NOTICE "ok ..." lines are the passing checks.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('maya') as a, pg_temp.new_user('rook') as b, pg_temp.new_user('banned') as c \gset
update public.profiles set banned_at = now() where id = :'c';

-- ---------------------------------------------------------------- About box
select pg_temp.as_user(:'a');
do $$ begin
  insert into public.profile_pages (about_html) values ('<b>hi</b>');
  update public.profile_pages set about_html = '<i>hello</i>' where user_id = auth.uid();
  perform pg_temp.expect_error(format('insert into public.profile_pages (user_id, about_html) values (%L, ''x'')', (select id from public.profiles where handle = 'rook')), 'row-level security');
  perform pg_temp.expect_error(format('update public.profile_pages set about_html = %L where user_id = auth.uid()', repeat('x', 5001)), 'check');
  raise notice 'ok   you write your own About box, nobody else''s, max 5000 characters';
end $$;
reset role;
select pg_temp.as_user(:'b');
do $$ begin
  perform pg_temp.eq((select about_html from public.profile_pages where user_id = (select id from public.profiles where handle = 'maya')), '<i>hello</i>', 'others can read it');
  update public.profile_pages set about_html = 'pwned' where user_id = (select id from public.profiles where handle = 'maya');
  perform pg_temp.eq((select about_html from public.profile_pages where user_id = (select id from public.profiles where handle = 'maya')), '<i>hello</i>', 'others can''t change it');
  raise notice 'ok   About boxes are public to read, private to write';
end $$;
reset role;

-- ---------------------------------------------------------------- links
select pg_temp.as_user(:'a');
do $$
declare i int;
begin
  for i in 1..12 loop
    insert into public.profile_links (title, url, position) values ('Link ' || i, 'https://example.com/' || i, i);
  end loop;
  perform pg_temp.expect_error('insert into public.profile_links (title, url) values (''13'', ''https://example.com/13'')', 'row-level security');
  raise notice 'ok   12 links max';
  delete from public.profile_links where title = 'Link 12';
  perform pg_temp.expect_error('insert into public.profile_links (title, url) values (''x'', ''javascript:alert(1)'')', 'link_url_safe');
  perform pg_temp.expect_error('insert into public.profile_links (title, url) values (''x'', ''https://ok.example/"><script>'')', 'link_url_safe');
  perform pg_temp.expect_error('insert into public.profile_links (title, url, image_url) values (''x'', ''https://ok.example'', ''https://evil.example/track.gif'')', 'link_image_ours');
  perform pg_temp.expect_error('insert into public.profile_links (title, url, image_url) values (''x'', ''https://ok.example'', ''https://abc.supabase.co/storage/v1/object/public/attachments/x.png'')', 'link_image_ours');
  perform pg_temp.expect_error('insert into public.profile_links (title, url) values (''   '', ''https://ok.example'')', 'link_title_len');
  insert into public.profile_links (title, url, image_url) values ('pic', 'https://ok.example', 'https://abc.supabase.co/storage/v1/object/public/avatars/u/x.webp');
  raise notice 'ok   links: http(s) only, pictures only from our avatars bucket, titles required';
end $$;
reset role;

select pg_temp.as_user(:'b');
do $$
declare mine uuid; theirs uuid := (select id from public.profile_links where title = 'Link 1');
begin
  insert into public.profile_links (title, url) values ('Rook''s', 'https://rook.example') returning id into mine;
  perform pg_temp.expect_error(format('insert into public.profile_links (user_id, title, url) values (%L, ''x'', ''https://x.example'')', (select id from public.profiles where handle = 'maya')), 'row-level security');
  update public.profile_links set title = 'hijacked' where id = theirs;
  delete from public.profile_links where id = theirs;
  perform public.reorder_profile_links(array[theirs, mine]);
  perform pg_temp.eq((select title from public.profile_links where id = theirs), 'Link 1', 'can''t edit or delete someone else''s link');
  perform pg_temp.eq((select position from public.profile_links where id = theirs), 1, 'reorder leaves other people''s rows alone');
  perform pg_temp.eq((select position from public.profile_links where id = mine), 2, 'reorder moves your own');
  raise notice 'ok   links: only yours to edit, delete or reorder';
end $$;
reset role;

select pg_temp.as_user(:'c');
do $$ begin
  perform pg_temp.expect_error('insert into public.profile_links (title, url) values (''x'', ''https://x.example'')', 'row-level security');
  perform pg_temp.expect_error('insert into public.profile_pages (about_html) values (''x'')', 'row-level security');
  raise notice 'ok   banned members can''t add links or an About box';
end $$;
reset role;

-- ---------------------------------------------------------------- featured box: server only
select pg_temp.as_user(:'a');
do $$ begin
  perform pg_temp.expect_error('insert into public.profile_feeds (user_id, kind, source, item) values (auth.uid(), ''blog'', ''x'', ''{"image_url":"https://evil.example/x.png"}'')', 'row-level security');
  raise notice 'ok   the browser can''t write the featured box (so no unscanned pictures)';
end $$;
reset role;
select pg_temp.as_service();
insert into public.profile_feeds (user_id, kind, source, item) values (:'a', 'youtube', '@maya', '{"title":"t","url":"https://www.youtube.com/watch?v=AAAAAAAAAAA","video_id":"AAAAAAAAAAA"}');
reset role;
select pg_temp.as_user(:'b');
do $$ begin
  perform pg_temp.eq((select count(*)::int from public.profile_feeds), 1, 'anyone can read the featured box');
  raise notice 'ok   featured boxes are public to read';
end $$;
reset role;

-- ---------------------------------------------------------------- cursor
select pg_temp.as_user(:'a');
do $$ begin
  update public.profiles set cursor = 'rocket' where id = auth.uid();
  perform pg_temp.expect_error('update public.profiles set cursor = ''url(evil)'' where id = auth.uid()', 'cursor_format');
  raise notice 'ok   cursor is a preset name, nothing else';
end $$;
reset role;

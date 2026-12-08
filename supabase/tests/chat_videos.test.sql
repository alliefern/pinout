-- Chat video limits from migration 0023. NOTICE "ok ..." lines are the passing checks.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('cv_reel') as a \gset
do $$
declare
  me uuid := (select id from public.profiles where handle = 'cv_reel');
  q text[] := (select allowed_mime_types from storage.buckets where id = 'quarantine');
begin
  perform pg_temp.eq((select file_size_limit::bigint from storage.buckets where id = 'quarantine'), 52428800::bigint, 'quarantine takes 50 MB');
  perform pg_temp.eq((select file_size_limit::bigint from storage.buckets where id = 'attachments'), 52428800::bigint, 'attachments take 50 MB');
  perform pg_temp.eq(q @> array['video/mp4','video/quicktime','video/webm'], true, 'quarantine accepts the three video types');
  perform pg_temp.eq(q @> array['image/png','image/jpeg','image/gif','image/webp','application/pdf','text/markdown','application/json'], true, 'the old file types are still allowed');
  perform pg_temp.eq('video/x-matroska' = any(q), false, 'other video types are not');
  raise notice 'ok   buckets take MP4, MOV and WebM up to 50 MB, old types untouched';

  insert into public.attachments (user_id, path, url, name, mime, size)
    values (me, 'x/clip.mp4', 'https://example.test/clip.mp4', 'clip.mp4', 'video/mp4', 52428800);
  perform pg_temp.expect_error(format(
    'insert into public.attachments (user_id, path, url, name, mime, size) values (%L, %L, %L, %L, %L, %s)',
    me, 'x/big.mp4', 'https://example.test/big.mp4', 'big.mp4', 'video/mp4', 52428801), 'attachments_size_check');
  raise notice 'ok   attachment rows allow 50 MB and no more';
end $$;

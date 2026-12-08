-- Chat videos: MP4, MOV and WebM up to 50 MB (and 60 seconds, checked by the app
-- and the scanner). Every video is scanned frame by frame before it's published,
-- and the app refuses videos entirely when no scanner is set up. Safe to run twice.
--
-- Other files keep their 10 MB limit; the upload route enforces that per type.

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/png','image/jpeg','image/gif','image/webp','application/json','text/markdown',
                               'text/plain','application/pdf','video/mp4','video/quicktime','video/webm']
where id = 'quarantine';

update storage.buckets set file_size_limit = 52428800 where id = 'attachments';

alter table public.attachments drop constraint if exists attachments_size_check;
alter table public.attachments add constraint attachments_size_check check (size <= 52428800);

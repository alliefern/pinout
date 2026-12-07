-- Profile page glow-up: a personal cursor, an About box with light HTML, a featured
-- YouTube/blog box and link rows you can drag into order. Safe to run twice.
--
-- What lives where, and who can write it:
--   profiles.cursor     preset name, set by you; only changes what YOU see
--   profile_pages       your About box (raw light HTML, rendered through an allowlist
--                       on the way out, never inserted as HTML); you write it
--   profile_links       your link rows; you write them, max 12
--   profile_feeds       your featured YouTube/blog box. You only choose the source, through
--                       /api/profile-feed. The server fetches the latest item, copies and
--                       scans its picture, and is the only thing that writes this table,
--                       so nobody can point a profile at an unscanned image.

alter table public.profiles add column if not exists cursor text not null default 'default';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cursor_format') then
    -- the app keeps the real list; an unknown name just shows the normal cursor
    alter table public.profiles add constraint cursor_format check (cursor ~ '^[a-z]{1,16}$');
  end if;
end $$;

-- About box: its own table so the chat roster (which loads every profile) stays light
create table if not exists public.profile_pages (
  user_id uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  about_html text not null default '' check (char_length(about_html) <= 5000),
  updated_at timestamptz not null default now()
);
alter table public.profile_pages enable row level security;
drop policy if exists "profile pages readable" on public.profile_pages;
create policy "profile pages readable" on public.profile_pages for select using (true);
drop policy if exists "profile pages own insert" on public.profile_pages;
create policy "profile pages own insert" on public.profile_pages for insert
  with check (auth.uid() = user_id and not exists (
    select 1 from public.profiles where id = auth.uid() and banned_at is not null));
drop policy if exists "profile pages own update" on public.profile_pages;
create policy "profile pages own update" on public.profile_pages for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and not exists (
    select 1 from public.profiles where id = auth.uid() and banned_at is not null));

-- Link rows: square picture on the left, text on the right
create table if not exists public.profile_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  position integer not null default 0,
  title text not null,
  note text,
  url text not null,
  image_url text,
  created_at timestamptz not null default now(),
  constraint link_title_len check (char_length(btrim(title)) between 1 and 60),
  constraint link_note_len check (note is null or char_length(note) <= 100),
  constraint link_url_safe check (char_length(url) <= 500 and url ~* '^https?://[^[:space:]"''<>\\]+$'),
  -- pictures come from our own (scanned) avatars bucket, never from someone else's server
  constraint link_image_ours check (image_url is null or (
    char_length(image_url) <= 1000
    and image_url ~ '^https://[^[:space:]"''()<>\\]+/storage/v1/object/public/avatars/[^[:space:]"''()<>\\]+$'))
);
create index if not exists profile_links_user on public.profile_links (user_id, position);
alter table public.profile_links enable row level security;
drop policy if exists "profile links readable" on public.profile_links;
create policy "profile links readable" on public.profile_links for select using (true);
drop policy if exists "profile links own insert" on public.profile_links;
create policy "profile links own insert" on public.profile_links for insert
  with check (auth.uid() = user_id
    and not exists (select 1 from public.profiles where id = auth.uid() and banned_at is not null)
    and (select count(*) from public.profile_links l where l.user_id = auth.uid()) < 12);
drop policy if exists "profile links own update" on public.profile_links;
create policy "profile links own update" on public.profile_links for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and not exists (
    select 1 from public.profiles where id = auth.uid() and banned_at is not null));
drop policy if exists "profile links own delete" on public.profile_links;
create policy "profile links own delete" on public.profile_links for delete using (auth.uid() = user_id);

-- Drag-to-reorder in one call. Runs as the caller, so RLS keeps it to your own rows.
create or replace function public.reorder_profile_links(p_ids uuid[])
returns void language sql security invoker set search_path = public as $$
  update public.profile_links l set position = x.ord
  from unnest(p_ids) with ordinality as x(id, ord)
  where l.id = x.id and l.user_id = auth.uid();
$$;
revoke execute on function public.reorder_profile_links(uuid[]) from public, anon;
grant execute on function public.reorder_profile_links(uuid[]) to authenticated;

-- Featured box: your latest YouTube video and/or blog post
create table if not exists public.profile_feeds (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('youtube', 'blog')),
  -- what you typed: a channel, a video, a blog or a feed URL
  source text not null check (char_length(source) <= 500),
  -- the resolved feed we poll (null for a single pinned video)
  feed_url text check (feed_url is null or char_length(feed_url) <= 1000),
  -- latest item: title, url, video_id, image_url (our storage), published_at, summary
  item jsonb check (item is null or pg_column_size(item) <= 4096),
  -- storage path of the copied picture, so the server can delete it when the item changes
  image_path text,
  fetched_at timestamptz,
  refresh_after timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.profile_feeds enable row level security;
drop policy if exists "profile feeds readable" on public.profile_feeds;
create policy "profile feeds readable" on public.profile_feeds for select using (true);
-- no write policies: only /api/profile-feed (service role) writes here

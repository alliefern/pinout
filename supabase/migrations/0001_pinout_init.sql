-- Pinout: initial schema
-- Run with `supabase db push` or paste into the Supabase SQL editor.


-- Safety check: Pinout needs its own empty Supabase project. Stop before
-- touching anything if this database already belongs to another app.
do $$
begin
  if to_regclass('public.profiles') is not null then
    raise exception 'This database already has a public.profiles table. Pinout needs its own fresh Supabase project: create a new project and run this script there.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles + permanent pin numbers
-- ---------------------------------------------------------------------------
create sequence if not exists public.pin_seq start 1;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  pin integer not null unique default nextval('public.pin_seq'),
  handle text,
  country text,
  timezone text,
  avatar_url text,
  status text not null default 'building',
  wiring_note text,
  wiring_note_at timestamptz,
  stack_tags text[] not null default '{}',
  socials jsonb not null default '{}'::jsonb,
  card_theme text not null default 'paper',
  is_admin boolean not null default false,
  banned_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  constraint handle_format check (handle is null or handle ~ '^[A-Za-z0-9_.-]{2,24}$'),
  constraint stack_tags_max check (coalesce(array_length(stack_tags, 1), 0) <= 2),
  constraint wiring_note_len check (wiring_note is null or char_length(wiring_note) <= 80),
  constraint status_valid check (status in (
    'building','shipping','wiring','debugging','prompting','caffeinating',
    'in the zone','breaking prod','sleeping zzz','unplugged')),
  constraint theme_valid check (card_theme in (
    'paper','pcb','1990s','2000s','rainbow','progress','trans','bi','lesbian',
    'pan','nonbinary','ace','queer'))
);
create unique index profiles_handle_lower on public.profiles (lower(handle));

-- New auth user -> profile row with the next pin
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, avatar_url)
  values (new.id, new.raw_user_meta_data ->> 'avatar_url');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

-- Users can't promote themselves, change their pin or unban themselves
create or replace function public.guard_profile_columns()
returns trigger language plpgsql as $$
begin
  -- auth.uid() is null for the SQL editor / service role, so admins can be set there
  if auth.uid() is not null and not public.is_admin() then
    new.id := old.id;
    new.pin := old.pin;
    new.is_admin := old.is_admin;
    new.banned_at := old.banned_at;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_columns();

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  description text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.rooms (slug, description, position) values
  ('lobby', 'Plug in, say hi, drop what you''re wiring up today.', 1),
  ('vibe-coding', 'Claude, Cursor, Windsurf, and praying the build passes.', 2),
  ('image-and-video', 'Prompts, workflows, LoRAs, and fighting with weird hands.', 3),
  ('agents-and-auto', 'Scrapers, cron jobs, and bots doing the boring stuff.', 4),
  ('ship-it', 'Drop your live links. Hype only, no unsolicited critiques.', 5),
  ('rubber-duck', 'Short-circuited on a bug? Talk it out here until it clicks.', 6),
  ('lounge', 'Unplugged chat. Pets, snacks, desk setups, and touching grass.', 7);

-- ---------------------------------------------------------------------------
-- Attachments (only rows written by the moderation API can be posted)
-- ---------------------------------------------------------------------------
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  path text not null,
  url text not null,
  name text not null,
  mime text not null,
  size integer not null check (size <= 10485760),
  created_at timestamptz not null default now()
);

create table public.moderation_log (
  id bigserial primary key,
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null,          -- nsfw | bad_type | too_large | rate_limit ...
  detail jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Messages. Enter/leave logs are NOT stored: they're realtime broadcast only.
-- ---------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'text' check (kind in ('text','ship','prompt','poll')),
  body text not null default '',
  data jsonb not null default '{}'::jsonb,
  reply_to uuid references public.messages (id) on delete set null,
  attachment jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint body_len check (char_length(body) <= 4000)
);
create index messages_room_created on public.messages (room_id, created_at desc);
create index messages_user_created on public.messages (user_id, created_at desc);

create table public.reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  stamp text not null check (stamp in ('hype','relatable','smart','cooking','shipped')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, stamp)
);

create table public.poll_votes (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  option_index integer not null check (option_index between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table public.prompt_copies (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Sprints
-- ---------------------------------------------------------------------------
create table public.sprints (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  minutes integer not null check (minutes between 1 and 180),
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sprints_room_ends on public.sprints (room_id, ends_at desc);

create table public.sprint_participants (
  sprint_id uuid not null references public.sprints (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (sprint_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Vote Box
-- ---------------------------------------------------------------------------
create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('room','feature')),
  title text not null check (char_length(title) between 2 and 60),
  pitch text not null check (char_length(pitch) between 2 and 120),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'open' check (status in ('open','shipped')),
  votes integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.idea_votes (
  idea_id uuid not null references public.ideas (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);

create or replace function public.sync_idea_votes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.ideas set votes = (
    select count(*) from public.idea_votes where idea_id = coalesce(new.idea_id, old.idea_id)
  ) where id = coalesce(new.idea_id, old.idea_id);
  return null;
end $$;

create trigger idea_votes_sync after insert or delete on public.idea_votes
  for each row execute function public.sync_idea_votes();

-- ---------------------------------------------------------------------------
-- Sponsors
-- ---------------------------------------------------------------------------
create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,
  description text not null check (char_length(description) <= 65),
  icon_url text,
  active boolean not null default true,
  impressions integer not null default 0,
  clicks integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.sponsors (name, url, description, icon_url) values
  ('Cursor', 'https://cursor.com', 'The AI code editor built for shipping fast.', null),
  ('Apify', 'https://apify.com', 'Scrape any site and feed clean data straight to your agents.', null);

create table public.sponsor_inquiries (
  id uuid primary key default gen_random_uuid(),
  tool_name text not null check (char_length(tool_name) between 1 and 60),
  url text not null check (char_length(url) <= 300),
  pitch text not null check (char_length(pitch) <= 65),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status text not null default 'new' check (status in ('new','approved','declined')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Link preview cache (written by the server with the service role)
-- ---------------------------------------------------------------------------
create table public.link_previews (
  url text primary key,
  title text,
  description text,
  domain text not null,
  fetched_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RPC: post_message — the only way to insert a message.
-- Enforces bans, cooldowns, burst limits, duplicate blocking and link spam.
-- ---------------------------------------------------------------------------
create or replace function public.post_message(
  p_room_id uuid,
  p_kind text default 'text',
  p_body text default '',
  p_data jsonb default '{}'::jsonb,
  p_reply_to uuid default null,
  p_attachment_id uuid default null
) returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_body text := btrim(coalesce(p_body, ''));
  v_att public.attachments;
  v_att_json jsonb := null;
  v_links integer;
  v_row public.messages;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.handle is null then raise exception 'not_onboarded'; end if;
  if v_profile.banned_at is not null then raise exception 'banned'; end if;
  if p_kind not in ('text','ship','prompt','poll') then raise exception 'bad_kind'; end if;

  if p_attachment_id is not null then
    select * into v_att from public.attachments where id = p_attachment_id and user_id = v_uid;
    if v_att.id is null then raise exception 'bad_attachment'; end if;
    v_att_json := jsonb_build_object('id', v_att.id, 'url', v_att.url, 'name', v_att.name,
                                     'mime', v_att.mime, 'size', v_att.size);
  end if;

  if v_body = '' and v_att_json is null and p_kind <> 'poll' then raise exception 'empty'; end if;
  if char_length(v_body) > 4000 then raise exception 'too_long'; end if;

  -- cooldown: 1.5s between messages
  if exists (select 1 from public.messages where user_id = v_uid
             and created_at > now() - interval '1500 milliseconds') then
    raise exception 'rate_limit';
  end if;
  -- burst: max 8 messages per 30s
  if (select count(*) from public.messages where user_id = v_uid
      and created_at > now() - interval '30 seconds') >= 8 then
    raise exception 'rate_limit';
  end if;
  -- duplicates within 2 minutes
  if v_body <> '' and exists (select 1 from public.messages where user_id = v_uid
      and body = v_body and created_at > now() - interval '2 minutes') then
    raise exception 'duplicate';
  end if;
  -- link spam: max 3 links per message, max 6 links per 5 minutes
  v_links := (select count(*) from regexp_matches(v_body, 'https?://', 'g'));
  if v_links > 3 then raise exception 'link_spam'; end if;
  if v_links > 0 and (select coalesce(sum(x.cnt), 0) from (
        select (select count(*) from regexp_matches(m.body, 'https?://', 'g')) as cnt
        from public.messages m where m.user_id = v_uid and m.created_at > now() - interval '5 minutes') x
      ) + v_links > 6 then
    raise exception 'link_spam';
  end if;

  if p_kind = 'poll' then
    if jsonb_typeof(p_data -> 'options') <> 'array'
       or jsonb_array_length(p_data -> 'options') not between 2 and 6
       or coalesce(p_data ->> 'question', '') = '' then
      raise exception 'bad_poll';
    end if;
  end if;

  insert into public.messages (room_id, user_id, kind, body, data, reply_to, attachment)
  values (p_room_id, v_uid, p_kind, v_body, coalesce(p_data, '{}'::jsonb), p_reply_to, v_att_json)
  returning * into v_row;

  update public.profiles set last_seen_at = now() where id = v_uid;
  return v_row;
end $$;

create or replace function public.log_moderation(p_uid uuid, p_kind text, p_detail jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.moderation_log (user_id, kind, detail) values (p_uid, p_kind, p_detail);
$$;
revoke execute on function public.log_moderation(uuid, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC helpers
-- ---------------------------------------------------------------------------
create or replace function public.record_prompt_copy(p_message_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.prompt_copies (message_id, user_id)
  select p_message_id, auth.uid()
  where exists (select 1 from public.messages where id = p_message_id and kind = 'prompt' and user_id <> auth.uid())
  on conflict do nothing;
end $$;

create or replace function public.start_sprint(p_room_id uuid, p_minutes integer)
returns public.sprints language plpgsql security definer set search_path = public as $$
declare v_row public.sprints;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and banned_at is not null) then
    raise exception 'banned';
  end if;
  if exists (select 1 from public.sprints where room_id = p_room_id and ends_at > now()) then
    raise exception 'sprint_running';
  end if;
  insert into public.sprints (room_id, created_by, minutes, ends_at)
  values (p_room_id, auth.uid(), p_minutes, now() + make_interval(mins => p_minutes))
  returning * into v_row;
  insert into public.sprint_participants (sprint_id, user_id) values (v_row.id, auth.uid());
  return v_row;
end $$;

create or replace function public.track_sponsor(p_id uuid, p_event text)
returns void language sql security definer set search_path = public as $$
  update public.sponsors set
    impressions = impressions + (case when p_event = 'impression' then 1 else 0 end),
    clicks = clicks + (case when p_event = 'click' then 1 else 0 end)
  where id = p_id and active;
$$;

-- Admin tools
create or replace function public.admin_delete_message(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.messages set deleted_at = now(), body = '', attachment = null, data = '{}'::jsonb where id = p_id;
end $$;

create or replace function public.admin_ban_user(p_user uuid, p_ban boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.profiles set banned_at = case when p_ban then now() else null end where id = p_user;
end $$;

create or replace function public.admin_approve_inquiry(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.sponsor_inquiries;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into v from public.sponsor_inquiries where id = p_id;
  insert into public.sponsors (name, url, description) values (v.tool_name, v.url, left(v.pitch, 65));
  update public.sponsor_inquiries set status = 'approved' where id = p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Profile diagnostic stats
-- ---------------------------------------------------------------------------
create or replace function public.profile_stats(p_user uuid, p_since timestamptz default null)
returns jsonb language sql stable security definer set search_path = public as $$
  with since as (select coalesce(p_since, '-infinity'::timestamptz) as t)
  select jsonb_build_object(
    'ships', (select count(*) from messages, since where user_id = p_user and kind = 'ship'
              and deleted_at is null and created_at >= since.t),
    'focus_minutes', (select coalesce(sum(s.minutes), 0) from sprints s
                      join sprint_participants sp on sp.sprint_id = s.id, since
                      where sp.user_id = p_user and s.ends_at <= now() and s.ends_at >= since.t),
    'prompts_copied', (select count(*) from prompt_copies pc join messages m on m.id = pc.message_id, since
                       where m.user_id = p_user and pc.user_id <> p_user and pc.created_at >= since.t),
    'top_stamp', (select jsonb_build_object('stamp', r.stamp, 'count', count(*))
                  from reactions r join messages m on m.id = r.message_id, since
                  where m.user_id = p_user and r.created_at >= since.t
                  group by r.stamp order by count(*) desc limit 1),
    'home_room', (select ro.slug from messages m join rooms ro on ro.id = m.room_id, since
                  where m.user_id = p_user and m.created_at >= since.t
                  group by ro.slug order by count(*) desc limit 1)
  );
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.attachments enable row level security;
alter table public.moderation_log enable row level security;
alter table public.messages enable row level security;
alter table public.reactions enable row level security;
alter table public.poll_votes enable row level security;
alter table public.prompt_copies enable row level security;
alter table public.sprints enable row level security;
alter table public.sprint_participants enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.sponsors enable row level security;
alter table public.sponsor_inquiries enable row level security;
alter table public.link_previews enable row level security;

-- Public-first: profiles, rooms, messages and reactions are world-readable
create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles self update" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

create policy "rooms readable" on public.rooms for select using (true);

create policy "attachments own" on public.attachments for select using (auth.uid() = user_id);

create policy "messages readable" on public.messages for select using (true);
-- inserts only via post_message(); deletes via admin_delete_message()

create policy "reactions readable" on public.reactions for select using (true);
create policy "reactions own insert" on public.reactions for insert
  with check (auth.uid() = user_id and not exists (
    select 1 from public.profiles where id = auth.uid() and banned_at is not null));
create policy "reactions own delete" on public.reactions for delete using (auth.uid() = user_id);

create policy "poll votes readable" on public.poll_votes for select using (true);
create policy "poll votes own insert" on public.poll_votes for insert with check (auth.uid() = user_id);
create policy "poll votes own update" on public.poll_votes for update using (auth.uid() = user_id);
create policy "poll votes own delete" on public.poll_votes for delete using (auth.uid() = user_id);

create policy "prompt copies readable" on public.prompt_copies for select using (true);

create policy "sprints readable" on public.sprints for select using (true);
create policy "sprint participants readable" on public.sprint_participants for select using (true);
create policy "sprint join" on public.sprint_participants for insert
  with check (auth.uid() = user_id and exists (
    select 1 from public.sprints where id = sprint_id and ends_at > now()));

create policy "ideas readable" on public.ideas for select using (true);
create policy "ideas own insert" on public.ideas for insert
  with check (auth.uid() = user_id and status = 'open' and votes = 0);
create policy "ideas admin update" on public.ideas for update using (public.is_admin());
create policy "ideas admin delete" on public.ideas for delete using (public.is_admin());

create policy "idea votes readable" on public.idea_votes for select using (true);
create policy "idea votes own insert" on public.idea_votes for insert with check (auth.uid() = user_id);
create policy "idea votes own delete" on public.idea_votes for delete using (auth.uid() = user_id);

create policy "sponsors readable" on public.sponsors for select using (active or public.is_admin());
create policy "sponsors admin write" on public.sponsors for all using (public.is_admin()) with check (public.is_admin());

create policy "inquiries insert" on public.sponsor_inquiries for insert with check (status = 'new');
create policy "inquiries admin read" on public.sponsor_inquiries for select using (public.is_admin());
create policy "inquiries admin update" on public.sponsor_inquiries for update using (public.is_admin());

create policy "link previews readable" on public.link_previews for select using (true);

create policy "moderation admin read" on public.moderation_log for select using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.messages, public.reactions, public.poll_votes, public.sprints,
  public.sprint_participants, public.profiles, public.ideas;

-- ---------------------------------------------------------------------------
-- Storage: quarantine (private, user uploads land here first) and
-- attachments/avatars (public, only the server writes approved files)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('quarantine', 'quarantine', false, 10485760,
    array['image/png','image/jpeg','image/gif','image/webp','application/json','text/markdown','text/plain','application/pdf']),
  ('attachments', 'attachments', true, 10485760, null),
  ('avatars', 'avatars', true, 2097152, array['image/png','image/jpeg','image/gif','image/webp'])
on conflict (id) do nothing;

create policy "quarantine own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'quarantine' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "quarantine own read" on storage.objects for select to authenticated
  using (bucket_id = 'quarantine' and (storage.foldername(name))[1] = auth.uid()::text);

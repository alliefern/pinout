-- 0018_characters: Character Builder (the first mini app).
--
-- Owner-only everything. The browser reads its own rows; writes go through the
-- app's API routes (service role) or a few small RPCs that check ownership.
-- Reference photos and generated images live in the private `studio` bucket and
-- are only ever served through short-lived signed URLs. Nothing here is public:
-- an image becomes public only when its owner drops it into chat, which copies
-- it into the `attachments` bucket after a fresh moderation scan.

-- ---------------------------------------------------------------------------
-- Plan limits, server-side. Mirrors PLANS in src/lib/billing/plans.ts
-- (test/plans-match.test.mjs fails if they drift). null = no cap.
-- ---------------------------------------------------------------------------
create table if not exists public.plan_entitlements (
  plan text primary key,
  max_characters integer,
  max_timelines_per_character integer,
  max_nodes integer not null,
  max_reference_photos integer not null,
  max_locked_refs integer not null,
  concurrent_jobs integer not null,
  daily_generations integer not null,
  constraint plan_entitlements_plan check (plan in ('free', 'studio', 'power'))
);
insert into public.plan_entitlements values
  ('free',   1,    1,    6,  4,  2, 1, 20),
  ('studio', null, null, 24, 8,  3, 2, 150),
  ('power',  null, null, 24, 12, 4, 4, 400)
on conflict (plan) do update set
  max_characters = excluded.max_characters,
  max_timelines_per_character = excluded.max_timelines_per_character,
  max_nodes = excluded.max_nodes,
  max_reference_photos = excluded.max_reference_photos,
  max_locked_refs = excluded.max_locked_refs,
  concurrent_jobs = excluded.concurrent_jobs,
  daily_generations = excluded.daily_generations;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- the shared library, for every app's uploads and outputs
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  app_id text not null,
  kind text not null,
  storage_path text not null unique,
  width integer,
  height integer,
  mime text not null,
  bytes integer not null,
  source text not null,
  moderation text not null default 'clean',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint assets_source check (source in ('upload', 'generated')),
  constraint assets_moderation check (moderation in ('clean', 'blocked')),
  constraint assets_kind check (kind in ('reference', 'image')),
  constraint assets_path_owner check (split_part(storage_path, '/', 1) = user_id::text)
);
create index if not exists assets_user on public.assets (user_id, created_at desc) where deleted_at is null;

-- "This is me, or I have permission to use these photos", ticked once
create table if not exists public.app_consents (
  user_id uuid not null references public.profiles (id) on delete cascade,
  consent text not null,
  agreed_at timestamptz not null default now(),
  primary key (user_id, consent),
  constraint app_consents_kind check (consent in ('reference_photos'))
);

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  -- creation order for slot ranking; timestamps can tie inside one transaction
  seq bigint generated always as identity,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  dna jsonb not null default '{}'::jsonb,
  dna_version integer not null default 1,
  cover_asset_id uuid references public.assets (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint characters_name_len check (char_length(btrim(name)) between 1 and 40),
  constraint characters_dna_object check (jsonb_typeof(dna) = 'object' and pg_column_size(dna) < 8192)
);
create index if not exists characters_user on public.characters (user_id, created_at) where deleted_at is null;

create table if not exists public.character_refs (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  locked boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (character_id, asset_id)
);

create table if not exists public.timelines (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  pitch text not null,
  model text not null,
  -- estimated story-model cost, summed into the daily budget kill switch
  est_cost_usd numeric(10, 4) not null default 0,
  created_at timestamptz not null default now(),
  constraint timelines_title_len check (char_length(title) between 1 and 80),
  constraint timelines_pitch_len check (char_length(pitch) between 1 and 600)
);
create index if not exists timelines_character on public.timelines (character_id, created_at);

create table if not exists public.timeline_nodes (
  id uuid primary key default gen_random_uuid(),
  timeline_id uuid not null references public.timelines (id) on delete cascade,
  position integer not null,
  title text not null,
  beat text not null default '',
  wardrobe text not null default '',
  prompts jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint nodes_title_len check (char_length(title) between 1 and 80),
  constraint nodes_beat_len check (char_length(beat) <= 600),
  constraint nodes_wardrobe_len check (char_length(wardrobe) <= 200),
  constraint nodes_prompts check (jsonb_typeof(prompts) = 'array' and jsonb_array_length(prompts) between 3 and 4)
);
create index if not exists timeline_nodes_timeline on public.timeline_nodes (timeline_id, position);

create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  app_id text not null default 'characters',
  character_id uuid references public.characters (id) on delete cascade,
  node_id uuid references public.timeline_nodes (id) on delete set null,
  prompt text not null,
  prompt_source text not null,
  library_prompt_id uuid references public.library_prompts (id) on delete set null,
  tier text not null,
  model_key text not null,
  ledger_id uuid references public.credit_ledger (id) on delete set null,
  credits_spent integer not null default 0,
  status text not null default 'queued',
  provider text not null,
  provider_request_id text,
  asset_id uuid references public.assets (id) on delete set null,
  est_cost_usd numeric(10, 4) not null default 0,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint generations_source check (prompt_source in ('node', 'library', 'custom', 'chat')),
  constraint generations_tier check (tier in ('standard', 'premium')),
  constraint generations_status check (status in ('queued', 'running', 'succeeded', 'failed', 'refunded')),
  constraint generations_prompt_len check (char_length(prompt) between 1 and 2000)
);
create index if not exists generations_user_time on public.generations (user_id, created_at desc);
create index if not exists generations_character on public.generations (character_id, created_at desc);
create index if not exists generations_open on public.generations (created_at) where status in ('queued', 'running');
create index if not exists generations_today on public.generations (created_at);

create table if not exists public.node_pins (
  node_id uuid not null references public.timeline_nodes (id) on delete cascade,
  generation_id uuid not null references public.generations (id) on delete cascade,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (node_id, generation_id)
);

-- ---------------------------------------------------------------------------
-- RLS: read your own, write nothing directly
-- ---------------------------------------------------------------------------
alter table public.plan_entitlements enable row level security;
alter table public.assets enable row level security;
alter table public.app_consents enable row level security;
alter table public.characters enable row level security;
alter table public.character_refs enable row level security;
alter table public.timelines enable row level security;
alter table public.timeline_nodes enable row level security;
alter table public.generations enable row level security;
alter table public.node_pins enable row level security;

drop policy if exists "entitlements readable" on public.plan_entitlements;
create policy "entitlements readable" on public.plan_entitlements for select to anon, authenticated using (true);
drop policy if exists "assets read own" on public.assets;
create policy "assets read own" on public.assets for select to authenticated using (user_id = auth.uid() and deleted_at is null);
drop policy if exists "consents read own" on public.app_consents;
create policy "consents read own" on public.app_consents for select to authenticated using (user_id = auth.uid());
drop policy if exists "characters read own" on public.characters;
create policy "characters read own" on public.characters for select to authenticated using (user_id = auth.uid() and deleted_at is null);
drop policy if exists "refs read own" on public.character_refs;
create policy "refs read own" on public.character_refs for select to authenticated
  using (exists (select 1 from public.characters c where c.id = character_id and c.user_id = auth.uid()));
drop policy if exists "timelines read own" on public.timelines;
create policy "timelines read own" on public.timelines for select to authenticated using (user_id = auth.uid());
drop policy if exists "nodes read own" on public.timeline_nodes;
create policy "nodes read own" on public.timeline_nodes for select to authenticated
  using (exists (select 1 from public.timelines t where t.id = timeline_id and t.user_id = auth.uid()));
drop policy if exists "generations read own" on public.generations;
create policy "generations read own" on public.generations for select to authenticated using (user_id = auth.uid());
drop policy if exists "pins read own" on public.node_pins;
create policy "pins read own" on public.node_pins for select to authenticated
  using (exists (select 1 from public.generations g where g.id = generation_id and g.user_id = auth.uid()));

revoke insert, update, delete, truncate on
  public.plan_entitlements, public.assets, public.app_consents, public.characters, public.character_refs,
  public.timelines, public.timeline_nodes, public.generations, public.node_pins
from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: a private bucket. Owners can read their own folder (so the browser
-- can mint its own signed URLs); only the server writes or deletes.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio', 'studio', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set public = false;

drop policy if exists "studio own read" on storage.objects;
create policy "studio own read" on storage.objects for select to authenticated
  using (bucket_id = 'studio' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Entitlements
-- ---------------------------------------------------------------------------
create or replace function public.entitlements_for(p_user uuid)
returns public.plan_entitlements language sql stable security definer set search_path = public as $$
  select e.* from public.plan_entitlements e where e.plan = public.current_plan(p_user);
$$;

-- the caller's plan and limits, for the UI
create or replace function public.my_entitlements()
returns public.plan_entitlements language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  return public.entitlements_for(auth.uid());
end $$;

-- 'edit' for characters inside the plan's slots (oldest first), 'view' past them
-- (kept after a downgrade, view-and-download only), 'none' if not yours.
create or replace function public.character_access(p_user uuid, p_character uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_max integer := (public.entitlements_for(p_user)).max_characters;
  v_rank integer;
begin
  select r.rank into v_rank from (
    select id, row_number() over (order by seq) as rank
      from public.characters where user_id = p_user and deleted_at is null
  ) r where r.id = p_character;
  if v_rank is null then return 'none'; end if;
  if v_max is null or v_rank <= v_max then return 'edit'; end if;
  return 'view';
end $$;

-- ---------------------------------------------------------------------------
-- Characters
-- ---------------------------------------------------------------------------
create or replace function public.create_character(p_user uuid, p_name text, p_dna jsonb)
returns public.characters language plpgsql security definer set search_path = public as $$
declare
  v_profile public.profiles;
  v_max integer;
  v_count integer;
  v_row public.characters;
begin
  -- one at a time per person, so two tabs can't both take the last slot
  select * into v_profile from public.profiles where id = p_user for update;
  if v_profile.id is null then raise exception 'not_signed_in'; end if;
  if v_profile.handle is null then raise exception 'not_onboarded'; end if;
  if v_profile.banned_at is not null then raise exception 'banned'; end if;
  v_max := (public.entitlements_for(p_user)).max_characters;
  select count(*) into v_count from public.characters where user_id = p_user and deleted_at is null;
  if v_max is not null and v_count >= v_max then raise exception 'slot_limit'; end if;
  if v_count >= 200 then raise exception 'slot_limit'; end if;  -- "unlimited" still has a ceiling
  insert into public.characters (user_id, name, dna) values (p_user, btrim(p_name), coalesce(p_dna, '{}'::jsonb))
  returning * into v_row;
  return v_row;
end $$;

-- rename is harmless, so the browser can do it directly
create or replace function public.rename_character(p_character uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update public.characters set name = btrim(p_name), updated_at = now()
   where id = p_character and user_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- References
-- ---------------------------------------------------------------------------
create or replace function public.add_character_ref(p_user uuid, p_character uuid, p_asset uuid)
returns public.character_refs language plpgsql security definer set search_path = public as $$
declare
  v_max integer := (public.entitlements_for(p_user)).max_reference_photos;
  v_row public.character_refs;
begin
  if public.character_access(p_user, p_character) <> 'edit' then raise exception 'slot_limit'; end if;
  perform 1 from public.characters where id = p_character for update;
  if (select count(*) from public.character_refs where character_id = p_character) >= v_max then raise exception 'too_many_refs'; end if;
  if not exists (select 1 from public.assets where id = p_asset and user_id = p_user and kind = 'reference' and moderation = 'clean' and deleted_at is null) then
    raise exception 'bad_asset';
  end if;
  insert into public.character_refs (character_id, asset_id, position)
  values (p_character, p_asset, coalesce((select max(position) + 1 from public.character_refs where character_id = p_character), 0))
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.set_ref_locked(p_ref uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_char uuid;
  v_max integer;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select r.character_id into v_char from public.character_refs r join public.characters c on c.id = r.character_id
   where r.id = p_ref and c.user_id = auth.uid() and c.deleted_at is null;
  if v_char is null then raise exception 'not_found'; end if;
  if p_locked then
    v_max := (public.entitlements_for(auth.uid())).max_locked_refs;
    if (select count(*) from public.character_refs where character_id = v_char and locked and id <> p_ref) >= v_max then
      raise exception 'too_many_refs';
    end if;
  end if;
  update public.character_refs set locked = p_locked where id = p_ref;
end $$;

-- ---------------------------------------------------------------------------
-- Timelines: written whole by the server after the story model replies
-- ---------------------------------------------------------------------------
create or replace function public.create_timeline(p_user uuid, p_character uuid, p_title text, p_pitch text, p_model text, p_nodes jsonb, p_est_cost numeric default 0)
returns public.timelines language plpgsql security definer set search_path = public as $$
declare
  v_ent public.plan_entitlements := public.entitlements_for(p_user);
  v_row public.timelines;
  v_node jsonb;
  v_i integer := 0;
begin
  if public.character_access(p_user, p_character) <> 'edit' then raise exception 'slot_limit'; end if;
  perform 1 from public.characters where id = p_character for update;
  if v_ent.max_timelines_per_character is not null
     and (select count(*) from public.timelines where character_id = p_character) >= v_ent.max_timelines_per_character then
    raise exception 'timeline_limit';
  end if;
  if jsonb_typeof(p_nodes) <> 'array' or jsonb_array_length(p_nodes) < 1 then raise exception 'bad_timeline'; end if;
  insert into public.timelines (character_id, user_id, title, pitch, model, est_cost_usd)
  values (p_character, p_user, left(btrim(p_title), 80), left(btrim(p_pitch), 600), p_model, greatest(coalesce(p_est_cost, 0), 0))
  returning * into v_row;
  for v_node in select * from jsonb_array_elements(p_nodes) limit v_ent.max_nodes loop
    insert into public.timeline_nodes (timeline_id, position, title, beat, wardrobe, prompts)
    values (v_row.id, v_i, left(v_node ->> 'title', 80), left(coalesce(v_node ->> 'beat', ''), 600),
            left(coalesce(v_node ->> 'wardrobe', ''), 200), v_node -> 'prompts');
    v_i := v_i + 1;
  end loop;
  return v_row;
end $$;

-- owner edits to nodes: rename, retell, edit one prompt
create or replace function public.edit_node(p_node uuid, p_title text default null, p_prompt_id text default null, p_prompt_text text default null)
returns public.timeline_nodes language plpgsql security definer set search_path = public as $$
declare
  v_row public.timeline_nodes;
  v_idx integer;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select n.* into v_row from public.timeline_nodes n join public.timelines t on t.id = n.timeline_id
   where n.id = p_node and t.user_id = auth.uid();
  if v_row.id is null then raise exception 'not_found'; end if;
  if p_title is not null then
    update public.timeline_nodes set title = left(btrim(p_title), 80) where id = p_node;
  end if;
  if p_prompt_id is not null then
    if char_length(btrim(coalesce(p_prompt_text, ''))) not between 1 and 600 then raise exception 'empty'; end if;
    select i - 1 into v_idx from jsonb_array_elements(v_row.prompts) with ordinality as p(v, i) where p.v ->> 'id' = p_prompt_id;
    if v_idx is null then raise exception 'not_found'; end if;
    update public.timeline_nodes
       set prompts = jsonb_set(prompts, array[v_idx::text], jsonb_build_object('id', p_prompt_id, 'text', btrim(p_prompt_text), 'edited', true))
     where id = p_node;
  end if;
  select * into v_row from public.timeline_nodes where id = p_node;
  return v_row;
end $$;

create or replace function public.reorder_nodes(p_timeline uuid, p_order uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.timelines where id = p_timeline and user_id = auth.uid()) then raise exception 'not_found'; end if;
  update public.timeline_nodes n set position = o.i - 1
    from unnest(p_order) with ordinality as o(id, i)
   where n.id = o.id and n.timeline_id = p_timeline;
end $$;

create or replace function public.delete_node(p_node uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from public.timeline_nodes n using public.timelines t
   where n.id = p_node and t.id = n.timeline_id and t.user_id = auth.uid();
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Pins
-- ---------------------------------------------------------------------------
create or replace function public.set_pin(p_node uuid, p_generation uuid, p_pinned boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.timeline_nodes n join public.timelines t on t.id = n.timeline_id where n.id = p_node and t.user_id = auth.uid())
     or not exists (select 1 from public.generations where id = p_generation and user_id = auth.uid() and status = 'succeeded') then
    raise exception 'not_found';
  end if;
  if p_pinned then
    insert into public.node_pins (node_id, generation_id, position)
    values (p_node, p_generation, coalesce((select max(position) + 1 from public.node_pins where node_id = p_node), 0))
    on conflict do nothing;
  else
    delete from public.node_pins where node_id = p_node and generation_id = p_generation;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Generation bookkeeping (service role)
-- ---------------------------------------------------------------------------
-- How many jobs are open and how many ran today, for the caps in the generate route
create or replace function public.generation_load(p_user uuid)
returns table (open_jobs integer, today integer, global_cost_today numeric)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from public.generations where user_id = p_user and status in ('queued', 'running') and created_at > now() - interval '30 minutes'),
    (select count(*)::int from public.generations where user_id = p_user and created_at > now() - interval '24 hours' and status <> 'refunded'),
    (select coalesce(sum(est_cost_usd), 0) from public.generations where created_at >= date_trunc('day', now()) and status <> 'refunded')
      + (select coalesce(sum(est_cost_usd), 0) from public.timelines where created_at >= date_trunc('day', now()));
$$;

-- Finish a job exactly once. The `where status in (...)` guard means two
-- finalizers racing (status poll + sweeper) can't both store or both refund.
create or replace function public.finish_generation(p_generation uuid, p_ok boolean, p_asset uuid default null, p_error text default null)
returns public.generations language plpgsql security definer set search_path = public as $$
declare
  v_row public.generations;
begin
  update public.generations
     set status = case when p_ok then 'succeeded' else 'failed' end,
         asset_id = case when p_ok then p_asset else asset_id end,
         error = case when p_ok then null else left(p_error, 300) end,
         finished_at = now()
   where id = p_generation and status in ('queued', 'running')
  returning * into v_row;
  if v_row.id is null then
    select * into v_row from public.generations where id = p_generation;
    return v_row;  -- someone else got there first; nothing changes
  end if;
  if not p_ok and v_row.ledger_id is not null then
    perform public.refund_credits(v_row.ledger_id, coalesce(left(p_error, 60), 'generation_failed'));
    update public.generations set status = 'refunded' where id = p_generation returning * into v_row;
  end if;
  return v_row;
end $$;

-- ---------------------------------------------------------------------------
-- Who can call what
-- ---------------------------------------------------------------------------
revoke execute on function public.entitlements_for(uuid) from public, anon, authenticated;
revoke execute on function public.character_access(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.create_character(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.add_character_ref(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.create_timeline(uuid, uuid, text, text, text, jsonb, numeric) from public, anon, authenticated;
revoke execute on function public.generation_load(uuid) from public, anon, authenticated;
revoke execute on function public.finish_generation(uuid, boolean, uuid, text) from public, anon, authenticated;
grant execute on function public.entitlements_for(uuid) to service_role;
grant execute on function public.character_access(uuid, uuid) to service_role;
grant execute on function public.create_character(uuid, text, jsonb) to service_role;
grant execute on function public.add_character_ref(uuid, uuid, uuid) to service_role;
grant execute on function public.create_timeline(uuid, uuid, text, text, text, jsonb, numeric) to service_role;
grant execute on function public.generation_load(uuid) to service_role;
grant execute on function public.finish_generation(uuid, boolean, uuid, text) to service_role;

revoke execute on function public.my_entitlements() from public, anon;
revoke execute on function public.rename_character(uuid, text) from public, anon;
revoke execute on function public.set_ref_locked(uuid, boolean) from public, anon;
revoke execute on function public.edit_node(uuid, text, text, text) from public, anon;
revoke execute on function public.reorder_nodes(uuid, uuid[]) from public, anon;
revoke execute on function public.delete_node(uuid) from public, anon;
revoke execute on function public.set_pin(uuid, uuid, boolean) from public, anon;
grant execute on function public.my_entitlements() to authenticated;
grant execute on function public.rename_character(uuid, text) to authenticated;
grant execute on function public.set_ref_locked(uuid, boolean) to authenticated;
grant execute on function public.edit_node(uuid, text, text, text) to authenticated;
grant execute on function public.reorder_nodes(uuid, uuid[]) to authenticated;
grant execute on function public.delete_node(uuid) to authenticated;
grant execute on function public.set_pin(uuid, uuid, boolean) to authenticated;

-- 0021: Character Builder, round two.
--   1. The reference portrait: every character starts with one (white pajamas,
--      white background, drawn from the DNA), reshot each time the DNA is saved.
--      It's a normal generated image that's also filed under References.
--   2. Storyline briefs: the answers someone gives before "Generate storyline &
--      prompts", kept with the timeline so a regenerated milestone still fits.
--   3. Add your own milestone.
--   4. The prompt chat's daily counter and cost (the chat itself is never stored),
--      counted in the daily AI budget.
-- Safe to run twice.

-- 1. Portraits ---------------------------------------------------------------
alter table public.character_refs add column if not exists portrait boolean not null default false;

alter table public.generations drop constraint if exists generations_source;
alter table public.generations add constraint generations_source
  check (prompt_source in ('node', 'library', 'custom', 'chat', 'portrait'));

-- File a finished portrait under References, replacing the previous portrait.
-- Returns null (no error) when there's no room, so the image just stays in the
-- Gallery: the job already succeeded and was paid for.
create or replace function public.set_portrait_ref(p_user uuid, p_generation uuid)
returns public.character_refs language plpgsql security definer set search_path = public as $$
declare
  v_gen public.generations;
  v_ent public.plan_entitlements := public.entitlements_for(p_user);
  v_row public.character_refs;
  v_locked boolean;
begin
  select * into v_gen from public.generations
   where id = p_generation and user_id = p_user and prompt_source = 'portrait' and status = 'succeeded' and asset_id is not null;
  if v_gen.id is null or v_gen.character_id is null then return null; end if;
  if public.character_access(p_user, v_gen.character_id) <> 'edit' then return null; end if;
  perform 1 from public.characters where id = v_gen.character_id for update;

  -- a newer portrait already filed wins: never replace it with an older one
  if exists (
    select 1 from public.character_refs r join public.generations g on g.asset_id = r.asset_id
     where r.character_id = v_gen.character_id and r.portrait and g.created_at > v_gen.created_at
  ) then
    return null;
  end if;

  delete from public.character_refs where character_id = v_gen.character_id and portrait;
  if (select count(*) from public.character_refs where character_id = v_gen.character_id) >= v_ent.max_reference_photos then
    return null;
  end if;
  v_locked := (select count(*) from public.character_refs where character_id = v_gen.character_id and locked) < v_ent.max_locked_refs;

  insert into public.character_refs (character_id, asset_id, position, locked, portrait)
  values (v_gen.character_id, v_gen.asset_id,
          coalesce((select min(position) - 1 from public.character_refs where character_id = v_gen.character_id), 0),
          v_locked, true)
  on conflict (character_id, asset_id) do update set portrait = true
  returning * into v_row;
  return v_row;
end $$;

-- 2. Storyline briefs -------------------------------------------------------
alter table public.timelines add column if not exists brief jsonb not null default '{}'::jsonb;
alter table public.timelines drop constraint if exists timelines_brief_object;
alter table public.timelines add constraint timelines_brief_object
  check (jsonb_typeof(brief) = 'object' and pg_column_size(brief) < 4096);

-- 3. Add your own milestone --------------------------------------------------
create or replace function public.add_node(p_timeline uuid, p_title text, p_beat text, p_prompts text[])
returns public.timeline_nodes language plpgsql security definer set search_path = public as $$
declare
  v_tl public.timelines;
  v_row public.timeline_nodes;
  v_prompts jsonb := '[]'::jsonb;
  v_p text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into v_tl from public.timelines where id = p_timeline and user_id = auth.uid();
  if v_tl.id is null then raise exception 'not_found'; end if;
  if public.character_access(auth.uid(), v_tl.character_id) <> 'edit' then raise exception 'slot_limit'; end if;
  perform 1 from public.timelines where id = p_timeline for update;
  if (select count(*) from public.timeline_nodes where timeline_id = p_timeline) >= (public.entitlements_for(auth.uid())).max_nodes then
    raise exception 'node_limit';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'empty'; end if;
  if coalesce(array_length(p_prompts, 1), 0) not between 3 and 4 then raise exception 'bad_timeline'; end if;
  foreach v_p in array p_prompts loop
    if char_length(btrim(coalesce(v_p, ''))) not between 1 and 600 then raise exception 'empty'; end if;
    v_prompts := v_prompts || jsonb_build_object('id', left(replace(gen_random_uuid()::text, '-', ''), 8), 'text', btrim(v_p), 'edited', true);
  end loop;
  insert into public.timeline_nodes (timeline_id, position, title, beat, wardrobe, prompts)
  values (p_timeline, coalesce((select max(position) + 1 from public.timeline_nodes where timeline_id = p_timeline), 0),
          btrim(p_title), left(btrim(coalesce(p_beat, '')), 600), '', v_prompts)
  returning * into v_row;
  return v_row;
end $$;

-- 4. Prompt chat usage --------------------------------------------------------
-- One row per person per day: a count and an estimated cost. What anyone typed
-- is never stored.
create table if not exists public.studio_chat_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default ((now() at time zone 'utc')::date),
  messages integer not null default 0,
  est_cost_usd numeric(10, 4) not null default 0,
  primary key (user_id, day)
);
alter table public.studio_chat_usage add column if not exists est_cost_usd numeric(10, 4) not null default 0;
alter table public.studio_chat_usage enable row level security;

-- Count one message; refuse past the day's limit. Old days are pruned as it goes.
drop function if exists public.bump_chat_usage(uuid, integer);
create or replace function public.bump_chat_usage(p_user uuid, p_limit integer, p_est_cost numeric default 0)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  delete from public.studio_chat_usage where user_id = p_user and day < (now() at time zone 'utc')::date - 7;
  insert into public.studio_chat_usage (user_id, day, messages, est_cost_usd) values (p_user, (now() at time zone 'utc')::date, 1, greatest(coalesce(p_est_cost, 0), 0))
  on conflict (user_id, day) do update
    set messages = public.studio_chat_usage.messages + 1,
        est_cost_usd = public.studio_chat_usage.est_cost_usd + greatest(coalesce(p_est_cost, 0), 0)
  returning messages into v_count;
  if v_count > p_limit then raise exception 'chat_limit'; end if;
  return p_limit - v_count;
end $$;

-- The daily AI budget now counts the prompt chat too.
create or replace function public.generation_load(p_user uuid)
returns table (open_jobs integer, today integer, global_cost_today numeric)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from public.generations where user_id = p_user and status in ('queued', 'running') and created_at > now() - interval '30 minutes'),
    (select count(*)::int from public.generations where user_id = p_user and created_at > now() - interval '24 hours' and status <> 'refunded'),
    (select coalesce(sum(est_cost_usd), 0) from public.generations where created_at >= date_trunc('day', now()) and status <> 'refunded')
      + (select coalesce(sum(est_cost_usd), 0) from public.timelines where created_at >= date_trunc('day', now()))
      + (select coalesce(sum(est_cost_usd), 0) from public.studio_chat_usage where day = (now() at time zone 'utc')::date);
$$;

-- Who can call what ------------------------------------------------------------
revoke execute on function public.set_portrait_ref(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.bump_chat_usage(uuid, integer, numeric) from public, anon, authenticated;
revoke execute on function public.generation_load(uuid) from public, anon, authenticated;
grant execute on function public.set_portrait_ref(uuid, uuid) to service_role;
grant execute on function public.bump_chat_usage(uuid, integer, numeric) to service_role;
grant execute on function public.generation_load(uuid) to service_role;

revoke execute on function public.add_node(uuid, text, text, text[]) from public, anon;
grant execute on function public.add_node(uuid, text, text, text[]) to authenticated;

-- Character Builder round two (0021): reference portraits, story briefs, your own
-- milestones, and the prompt chat's daily counter. NOTICE "ok ..." lines pass.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('r2_maker') as m, pg_temp.new_user('r2_other') as o \gset

-- a generated image, as finalize leaves it: an asset plus a succeeded generation
create or replace function pg_temp.shot(u uuid, ch uuid, src text, at timestamptz) returns uuid language plpgsql as $$
declare a uuid; g uuid;
begin
  insert into public.assets (user_id, app_id, kind, storage_path, mime, bytes, source)
  values (u, 'characters', 'image', u || '/' || gen_random_uuid() || '.png', 'image/png', 10, 'generated') returning id into a;
  insert into public.generations (user_id, character_id, prompt, prompt_source, tier, model_key, credits_spent, status, provider, asset_id, created_at)
  values (u, ch, 'portrait', src, 'standard', 'mock-standard', 1, 'succeeded', 'mock', a, at) returning id into g;
  return g;
end $$;

-- ---------------------------------------------------------------- portraits
select pg_temp.as_service();
do $$
declare
  m uuid := (select id from public.profiles where handle = 'r2_maker');
  o uuid := (select id from public.profiles where handle = 'r2_other');
  ch uuid := (public.create_character(m, 'Betty', '{}')).id;
  ent public.plan_entitlements := public.entitlements_for(m);
  g1 uuid; g2 uuid; g_old uuid; g_custom uuid; r public.character_refs;
begin
  g1 := pg_temp.shot(m, ch, 'portrait', now() - interval '2 minutes');
  r := public.set_portrait_ref(m, g1);
  perform pg_temp.eq(r.portrait, true, 'filed as the portrait');
  perform pg_temp.eq(r.locked, true, 'locked while there is room');
  perform pg_temp.eq((select count(*)::int from public.character_refs where character_id = ch), 1, 'one ref');

  -- a newer portrait replaces it, and goes first
  g2 := pg_temp.shot(m, ch, 'portrait', now() - interval '1 minute');
  r := public.set_portrait_ref(m, g2);
  perform pg_temp.eq((select count(*)::int from public.character_refs where character_id = ch and portrait), 1, 'still exactly one portrait');
  perform pg_temp.eq((select asset_id from public.character_refs where character_id = ch and portrait), (select asset_id from public.generations where id = g2), 'the newer one');
  perform pg_temp.eq((select count(*)::int from public.generations where id = g1 and status = 'succeeded'), 1, 'the old portrait stays in the gallery');

  -- an older portrait finishing late never replaces a newer one
  g_old := pg_temp.shot(m, ch, 'portrait', now() - interval '10 minutes');
  perform pg_temp.eq(public.set_portrait_ref(m, g_old) is null, true, 'late older portrait ignored');
  perform pg_temp.eq((select asset_id from public.character_refs where character_id = ch and portrait), (select asset_id from public.generations where id = g2), 'newest kept');

  -- only portraits, only your own, only succeeded
  g_custom := pg_temp.shot(m, ch, 'custom', now());
  perform pg_temp.eq(public.set_portrait_ref(m, g_custom) is null, true, 'a normal shot is not a portrait');
  perform pg_temp.eq(public.set_portrait_ref(o, g2) is null, true, 'someone else''s generation');
  update public.generations set status = 'failed' where id = g_old;
  perform pg_temp.eq(public.set_portrait_ref(m, g_old) is null, true, 'failed jobs aren''t filed');

  -- full refs: the portrait just stays in the gallery
  delete from public.character_refs where character_id = ch;
  for i in 1..ent.max_reference_photos loop
    g_custom := pg_temp.shot(m, ch, 'custom', now());
    insert into public.character_refs (character_id, asset_id, position, locked)
    values (ch, (select asset_id from public.generations where id = g_custom), i, false);
  end loop;
  perform pg_temp.eq(public.set_portrait_ref(m, pg_temp.shot(m, ch, 'portrait', now() + interval '1 minute')) is null, true, 'no room, no error');
  raise notice 'ok   portraits: filed and locked, newest wins, one at a time, never past the ref cap';
end $$;
reset role;

-- the browser can't file portraits or bump the counter itself
select pg_temp.as_user(:'m');
select pg_temp.expect_error(format('select public.set_portrait_ref(%L, %L)', :'m', gen_random_uuid()), 'permission denied');
select pg_temp.expect_error(format('select public.bump_chat_usage(%L, 1000)', :'m'), 'permission denied');
select pg_temp.expect_error('select * from public.studio_chat_usage', 'permission denied');
reset role;

-- ---------------------------------------------------------------- briefs and add_node
select pg_temp.as_service();
do $$
declare
  m uuid := (select id from public.profiles where handle = 'r2_maker');
  ch uuid := (select id from public.characters where user_id = m);
  tl uuid;
begin
  tl := (public.create_timeline(m, ch, 'Semester', 'pitch', 'mock', '[{"title":"A","beat":"","wardrobe":"","prompts":[{"id":"1","text":"x","edited":false},{"id":"2","text":"y","edited":false},{"id":"3","text":"z","edited":false}]}]')).id;
  update public.timelines set brief = '{"vibe":"Cozy"}' where id = tl;
  perform pg_temp.expect_error(format('update public.timelines set brief = ''[1]'' where id = %L', tl), 'timelines_brief_object');
  perform pg_temp.expect_error(format('update public.timelines set brief = jsonb_build_object(''x'', repeat(''a'', 5000)) where id = %L', tl), 'timelines_brief_object');
  perform set_config('r2.tl', tl::text, false);
  raise notice 'ok   a timeline keeps its brief: an object, under 4 KB';
end $$;
reset role;

select pg_temp.as_user(:'m');
do $$
declare
  tl uuid := current_setting('r2.tl')::uuid;
  n public.timeline_nodes;
  cap integer := (public.my_entitlements()).max_nodes;
begin
  n := public.add_node(tl, '  First recital ', 'Nerves, then the solo.', array['Betty backstage', 'Betty on stage', 'Betty bowing']);
  perform pg_temp.eq(n.title, 'First recital', 'title trimmed');
  perform pg_temp.eq(n.position, 1, 'appended at the end');
  perform pg_temp.eq(jsonb_array_length(n.prompts), 3, 'three prompts');
  perform pg_temp.eq((n.prompts -> 0 ->> 'edited')::boolean, true, 'hand-written prompts count as edited');
  perform pg_temp.expect_error(format('select public.add_node(%L, '''', ''b'', array[''a'',''b'',''c''])', tl), 'empty');
  perform pg_temp.expect_error(format('select public.add_node(%L, ''t'', ''b'', array[''a'',''b''])', tl), 'bad_timeline');
  perform pg_temp.expect_error(format('select public.add_node(%L, ''t'', ''b'', array[''a'',''b'',''c'',''d'',''e''])', tl), 'bad_timeline');
  perform pg_temp.expect_error(format('select public.add_node(%L, ''t'', ''b'', array[''a'',''b'',''  ''])', tl), 'empty');
  for i in 3..cap loop
    perform public.add_node(tl, 'Extra ' || i, '', array['a', 'b', 'c']);
  end loop;
  perform pg_temp.expect_error(format('select public.add_node(%L, ''One more'', '''', array[''a'',''b'',''c''])', tl), 'node_limit');
  raise notice 'ok   add_node: trimmed, 3 or 4 prompts, appended, capped by the plan';
end $$;
reset role;

select pg_temp.as_user(:'o');
select pg_temp.expect_error(format('select public.add_node(%L, ''t'', ''b'', array[''a'',''b'',''c''])', current_setting('r2.tl')), 'not_found');
reset role;

-- ---------------------------------------------------------------- the chat counter
select pg_temp.as_service();
do $$
declare
  m uuid := (select id from public.profiles where handle = 'r2_maker');
  before numeric := (select global_cost_today from public.generation_load(m));
begin
  perform pg_temp.eq(public.bump_chat_usage(m, 3, 0.02), 2, 'two left');
  perform pg_temp.eq(public.bump_chat_usage(m, 3, 0.02), 1, 'one left');
  perform pg_temp.eq(public.bump_chat_usage(m, 3), 0, 'none left');
  perform pg_temp.expect_error(format('select public.bump_chat_usage(%L, 3)', m), 'chat_limit');
  perform pg_temp.eq((select global_cost_today from public.generation_load(m)) - before, 0.04::numeric, 'chat cost counts toward the daily AI budget');
  insert into public.studio_chat_usage (user_id, day, messages) values (m, (now() at time zone 'utc')::date - 9, 5);
  perform public.bump_chat_usage(m, 1000, -5);
  perform pg_temp.eq((select count(*)::int from public.studio_chat_usage where user_id = m), 1, 'old days pruned');
  perform pg_temp.eq((select est_cost_usd from public.studio_chat_usage where user_id = m), 0.04::numeric(10, 4), 'a negative cost is ignored');
  raise notice 'ok   prompt chat: counted per day, refused past the limit, priced into the budget, pruned after a week';
end $$;
reset role;

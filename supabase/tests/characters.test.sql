-- Character Builder rules from migrations 0018 and 0019. NOTICE "ok ..." lines are the passing checks.
\set ON_ERROR_STOP 1
\i supabase/tests/helpers.sql

select pg_temp.new_user('maker') as m, pg_temp.new_user('peeker') as p \gset

-- ---------------------------------------------------------------- slots
select pg_temp.as_service();
do $$
declare m uuid := (select id from public.profiles where handle = 'maker'); c public.characters;
begin
  c := public.create_character(m, '  Betty  ', '{"age":"20s"}');
  perform pg_temp.eq(c.name, 'Betty', 'name trimmed');
  perform pg_temp.expect_error(format('select public.create_character(%L, ''Second'', ''{}'')', m), 'slot_limit');
  -- Studio Pass: more slots
  perform public.upsert_subscription(m, 'sub_m', 'price_studio', 'studio', 'active', now() + interval '30 days', false);
  perform pg_temp.expect_error(format('select public.create_character(%L, ''x'', ''[1,2]'')', m), 'characters_dna_object');
  perform public.create_character(m, 'Second', '{}');
  perform public.create_character(m, 'Third', '{}');
  perform pg_temp.eq((select count(*)::int from public.characters where user_id = m), 3, 'paid plan has room');
  raise notice 'ok   free plan stops at one character (slot_limit) in the database; paid plans don''t';
end $$;

-- ---------------------------------------------------------------- downgrade keeps characters, view-only past the slot
do $$
declare m uuid := (select id from public.profiles where handle = 'maker');
  betty uuid := (select id from public.characters where name = 'Betty');
  third uuid := (select id from public.characters where name = 'Third');
begin
  perform public.upsert_subscription(m, 'sub_m', 'price_studio', 'studio', 'canceled', now(), false);
  perform pg_temp.eq(public.character_access(m, betty), 'edit', 'oldest character stays editable');
  perform pg_temp.eq(public.character_access(m, third), 'view', 'extra characters are view-only');
  perform pg_temp.eq((select count(*)::int from public.characters where user_id = m and deleted_at is null), 3, 'nothing deleted on downgrade');
  perform pg_temp.expect_error(format('select public.create_timeline(%L, %L, ''t'', ''p'', ''mock'', ''[]'')', m, third), 'slot_limit');
  raise notice 'ok   after a downgrade, characters are kept; ones past the free slot are view-only';
end $$;
reset role;

-- ---------------------------------------------------------------- the browser can only read its own
select pg_temp.as_user(:'p');
do $$ begin
  perform pg_temp.eq((select count(*)::int from public.characters), 0, 'peeker sees no characters');
  perform pg_temp.eq((select count(*)::int from public.generations), 0, 'peeker sees no generations');
  perform pg_temp.expect_error(format('select public.create_character(%L, ''x'', ''{}'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error(format('insert into public.characters (user_id, name) values (%L, ''x'')', auth.uid()), 'permission denied');
  perform pg_temp.expect_error(format('insert into public.assets (user_id, app_id, kind, storage_path, mime, bytes, source) values (%L, ''characters'', ''image'', %L, ''image/png'', 1, ''generated'')', auth.uid(), auth.uid() || '/x.png'), 'permission denied');
  perform pg_temp.expect_error('update public.plan_entitlements set max_characters = 99', 'permission denied');
  perform pg_temp.expect_error('select * from public.finish_generation(gen_random_uuid(), true)', 'permission denied');
  perform pg_temp.expect_error(format('select public.rename_character(%L, ''mine now'')', (select id from public.characters limit 1)), 'not_found');
  perform pg_temp.eq((select max_characters from public.my_entitlements()), 1, 'peeker is on free');
  raise notice 'ok   browser role: reads only its own rows, writes nothing directly, can''t touch someone else''s character';
end $$;
reset role;

-- storage: someone else's studio files don't show up
select pg_temp.as_service();
insert into storage.objects (bucket_id, name, owner) values ('studio', (select id from public.profiles where handle = 'maker') || '/ref-1.jpg', (select id from public.profiles where handle = 'maker'));
reset role;
select pg_temp.as_user(:'p');
do $$ begin
  perform pg_temp.eq((select count(*)::int from storage.objects where bucket_id = 'studio'), 0, 'peeker sees no studio files');
  raise notice 'ok   the studio bucket only shows you your own folder';
end $$;
reset role;
select pg_temp.as_user(:'m');
do $$ begin
  perform pg_temp.eq((select count(*)::int from storage.objects where bucket_id = 'studio'), 1, 'maker sees their file');
  perform pg_temp.eq((select public from storage.buckets where id = 'studio'), false, 'bucket is private');
end $$;
reset role;

-- ---------------------------------------------------------------- references and timelines
select pg_temp.as_service();
do $$
declare m uuid := (select id from public.profiles where handle = 'maker');
  betty uuid := (select id from public.characters where name = 'Betty');
  a uuid; i int; t public.timelines; nodes jsonb;
begin
  for i in 1..5 loop
    insert into public.assets (user_id, app_id, kind, storage_path, mime, bytes, source)
    values (m, 'characters', 'reference', m || '/ref-' || i || '.png', 'image/png', 100, 'upload') returning id into a;
    if i <= 4 then perform public.add_character_ref(m, betty, a);
    else perform pg_temp.expect_error(format('select public.add_character_ref(%L, %L, %L)', m, betty, a), 'too_many_refs');
    end if;
  end loop;
  insert into public.assets (user_id, app_id, kind, storage_path, mime, bytes, source, moderation)
  values (m, 'characters', 'reference', m || '/blocked.png', 'image/png', 100, 'upload', 'blocked') returning id into a;
  perform pg_temp.expect_error(format('select public.add_character_ref(%L, %L, %L)', m, (select id from public.characters where name = 'Second'), a), 'slot_limit');

  select jsonb_agg(jsonb_build_object('title', 'Node ' || g, 'beat', 'b', 'wardrobe', 'w',
         'prompts', jsonb_build_array(jsonb_build_object('id', 'p1', 'text', 'one', 'edited', false), jsonb_build_object('id', 'p2', 'text', 'two', 'edited', false), jsonb_build_object('id', 'p3', 'text', 'three', 'edited', false))))
    into nodes from generate_series(1, 9) g;
  t := public.create_timeline(m, betty, 'First semester', 'Betty starts uni', 'mock-story', nodes);
  perform pg_temp.eq((select count(*)::int from public.timeline_nodes where timeline_id = t.id), 6, 'free plan keeps 6 nodes');
  perform pg_temp.expect_error(format('select public.create_timeline(%L, %L, ''again'', ''p'', ''mock'', %L)', m, betty, nodes), 'timeline_limit');
  raise notice 'ok   reference cap, clean-only references, one timeline of up to 6 nodes on free';
end $$;
reset role;

-- owner edits; someone else can't
select pg_temp.as_user(:'m');
do $$
declare n public.timeline_nodes := (select x from public.timeline_nodes x order by position limit 1);
  r uuid := (select id from public.character_refs order by position limit 1);
  r2 uuid := (select id from public.character_refs order by position offset 1 limit 1);
  r3 uuid := (select id from public.character_refs order by position offset 2 limit 1);
begin
  n := public.edit_node(n.id, 'Move-In Day', 'p2', 'Carrying a cello case up three flights');
  perform pg_temp.eq(n.title, 'Move-In Day', 'rename node');
  perform pg_temp.eq(n.prompts -> 1 ->> 'text', 'Carrying a cello case up three flights', 'edit prompt');
  perform pg_temp.eq((n.prompts -> 1 ->> 'edited')::boolean, true, 'marked edited');
  perform public.set_ref_locked(r, true);
  perform public.set_ref_locked(r2, true);
  perform pg_temp.expect_error(format('select public.set_ref_locked(%L, true)', r3), 'too_many_refs');
  raise notice 'ok   owners rename nodes, edit prompts and lock references, within the plan''s lock cap';
end $$;
reset role;
select pg_temp.as_user(:'p');
do $$ begin
  perform pg_temp.expect_error(format('select public.edit_node(%L, ''hijacked'')', (select id from public.timeline_nodes limit 1)), 'not_found');
  perform pg_temp.expect_error(format('select public.delete_node(%L)', (select id from public.timeline_nodes limit 1)), 'not_found');
end $$;
reset role;
do $$ begin
  perform pg_temp.eq((select count(*)::int from public.timeline_nodes where title = 'hijacked'), 0, 'peeker changed nothing');
  raise notice 'ok   nobody else can edit or delete your nodes';
end $$;

-- ---------------------------------------------------------------- jobs finish once; failures refund once
select pg_temp.as_service();
do $$
declare m uuid := (select id from public.profiles where handle = 'maker');
  betty uuid := (select id from public.characters where name = 'Betty');
  s record; g uuid; g2 uuid; bal int; r public.generations;
begin
  perform public.grant_pack_credits(m, 10, 'test-pack-maker');
  bal := (select plan_credits + pack_credits from public.wallets where user_id = m);
  select * into s from public.spend_credits(m, 'characters', 'premium_image', null, 'gen-key-0001', 'generation');
  insert into public.generations (user_id, character_id, prompt, prompt_source, tier, model_key, ledger_id, credits_spent, status, provider)
  values (m, betty, 'scene', 'node', 'premium', 'mock-premium', s.ledger_id, s.credits, 'running', 'mock') returning id into g;
  r := public.finish_generation(g, false, null, 'scan_blocked');
  perform pg_temp.eq(r.status, 'refunded', 'failed job is refunded');
  r := public.finish_generation(g, false, null, 'timeout');
  r := public.finish_generation(g, true, null, null);
  perform pg_temp.eq(r.status, 'refunded', 'a second finish changes nothing');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where refund_of = s.ledger_id), 1, 'exactly one refund row');
  perform pg_temp.eq((select plan_credits + pack_credits from public.wallets where user_id = m), bal, 'credits all back');

  select * into s from public.spend_credits(m, 'characters', 'standard_image', null, 'gen-key-0002', 'generation');
  insert into public.generations (user_id, character_id, prompt, prompt_source, tier, model_key, ledger_id, credits_spent, status, provider)
  values (m, betty, 'scene', 'node', 'standard', 'mock-standard', s.ledger_id, s.credits, 'running', 'mock') returning id into g2;
  r := public.finish_generation(g2, true, null, null);
  r := public.finish_generation(g2, false, null, 'late timeout');
  perform pg_temp.eq(r.status, 'succeeded', 'a late failure can''t undo a success');
  perform pg_temp.eq((select count(*)::int from public.credit_ledger where refund_of = s.ledger_id), 0, 'no refund for a success');
  perform pg_temp.eq((select open_jobs from public.generation_load(m)), 0, 'no open jobs left');
  raise notice 'ok   a job finishes once: failures refund exactly once, a success can''t be refunded by a late failure';
end $$;
reset role;

-- ---------------------------------------------------------------- studio chat cards
do $$
declare m uuid := (select id from public.profiles where handle = 'maker'); att uuid; room uuid := (select id from public.rooms where mode = 'chat' order by position limit 1); msg public.messages;
begin
  if room is null then
    insert into public.rooms (slug, description, position, mode) values ('artwork', 'art', 50, 'chat') returning id into room;
  end if;
  insert into public.attachments (user_id, path, url, name, mime, size) values (m, m || '/drop.png', 'https://x.test/drop.png', 'drop.png', 'image/png', 10) returning id into att;
  perform set_config('request.jwt.claim.sub', m::text, true);
  set local role authenticated;
  perform pg_temp.expect_error(format('select public.post_message(%L, ''studio'', '''', ''{"label":"Move-In Day"}'')', room), 'empty');
  perform pg_temp.expect_error(format('select public.post_message(%L, ''studio'', '''', ''{"label":""}'', null, %L)', room, att), 'empty');
  msg := public.post_message(room, 'studio', '', '{"label":"Move-In Day","prompt":"Carrying a cello","evil":"x"}', null, att);
  perform pg_temp.eq(msg.data ->> 'label', 'Move-In Day', 'label kept');
  perform pg_temp.eq(msg.data ? 'evil', false, 'unknown fields dropped');
  perform pg_temp.eq(msg.kind, 'studio', 'studio kind accepted');
  reset role;
  raise notice 'ok   studio cards need an image and a label; only known fields are kept';
end $$;

-- removal requests (0020)
do $$
declare
  owner uuid := pg_temp.new_user('rr_owner');
  other uuid := pg_temp.new_user('rr_other');
  room uuid := (select id from public.rooms where slug = 'artwork');
  att uuid;
  msg public.messages;
  txt public.messages;
begin
  insert into public.attachments (user_id, path, url, name, mime, size) values (owner, owner || '/s.svg', 'https://x/s.svg', 's.svg', 'image/svg+xml', 10) returning id into att;
  perform pg_temp.as_user(owner);
  msg := public.post_message(room, 'studio', '', '{"label":"Recital"}'::jsonb, null, att);
  perform pg_temp.as_service();
  insert into public.messages (room_id, user_id, kind, body) values (room, owner, 'text', 'hello there') returning * into txt;
  perform pg_temp.as_user(other);
  perform public.request_removal(msg.id, 'that is my face');
  perform public.request_removal(msg.id, 'asking twice');
  perform pg_temp.expect_error(format('select public.request_removal(%L, ''x'')', txt.id), 'not_found');
  perform pg_temp.as_service();
  perform pg_temp.eq((select count(*)::int from public.moderation_log where kind = 'removal_request' and user_id = other), 1, 'one request per message');
  perform pg_temp.eq((select detail ->> 'excerpt' from public.moderation_log where kind = 'removal_request' and user_id = other), 'that is my face', 'reason kept');
  raise notice 'ok   anyone can ask to remove a studio card, once per card, and only studio cards';
end $$;

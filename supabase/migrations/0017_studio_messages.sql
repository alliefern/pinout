-- 0017_studio_messages: a `studio` message kind for Character Builder's Drop to Chat.
-- post_message is copied from 0007 unchanged except for the allowed kinds and the
-- studio block (marked below). Safe to run twice.

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text','ship','prompt','poll','feedback','studio'));

-- same as 0007, plus: kind 'studio' (an image card with a label and an optional prompt)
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
  v_mode text;
  v_data jsonb := coalesce(p_data, '{}'::jsonb);
  v_reply uuid := p_reply_to;
  v_url text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.handle is null then raise exception 'not_onboarded'; end if;
  if v_profile.banned_at is not null then raise exception 'banned'; end if;
  if p_kind not in ('text','ship','prompt','poll','feedback','studio') then raise exception 'bad_kind'; end if;

  -- feedback rooms take cards only; cards only go in feedback rooms
  select mode into v_mode from public.rooms where id = p_room_id;
  if v_mode is null then raise exception 'bad_room'; end if;
  if v_mode = 'announce' and not public.is_admin() then raise exception 'admin_only'; end if;
  if v_mode = 'feedback' and p_kind <> 'feedback' then raise exception 'cards_only'; end if;
  if p_kind = 'feedback' and v_mode <> 'feedback' then raise exception 'wrong_room'; end if;

  if p_attachment_id is not null then
    select * into v_att from public.attachments where id = p_attachment_id and user_id = v_uid;
    if v_att.id is null then raise exception 'bad_attachment'; end if;
    v_att_json := jsonb_build_object('id', v_att.id, 'url', v_att.url, 'name', v_att.name,
                                     'mime', v_att.mime, 'size', v_att.size);
  end if;

  if v_body = '' and v_att_json is null and p_kind not in ('poll','feedback') then raise exception 'empty'; end if;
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

  if p_kind = 'feedback' then
    v_url := btrim(coalesce(p_data ->> 'url', ''));
    if v_url !~ '^https?://[^\s]+\.[^\s]+$' or char_length(v_url) > 500 then raise exception 'bad_url'; end if;
    if char_length(v_body) > 280 then raise exception 'too_long'; end if;
    if v_att_json is not null then raise exception 'bad_attachment'; end if;
    -- max 3 cards a day, and no reposting the same link within a week
    if (select count(*) from public.messages where user_id = v_uid and kind = 'feedback'
        and created_at > now() - interval '24 hours') >= 3 then
      raise exception 'feedback_limit';
    end if;
    if exists (select 1 from public.messages where user_id = v_uid and kind = 'feedback'
        and data ->> 'url' = v_url and created_at > now() - interval '7 days') then
      raise exception 'duplicate';
    end if;
    -- keep only known preview fields, trimmed; preview images must be https
    v_data := jsonb_strip_nulls(jsonb_build_object(
      'url', v_url,
      'domain', left(nullif(btrim(p_data ->> 'domain'), ''), 120),
      'title', left(nullif(btrim(p_data ->> 'title'), ''), 140),
      'description', left(nullif(btrim(p_data ->> 'description'), ''), 240),
      'image', case when (p_data ->> 'image') ~ '^https://' then left(p_data ->> 'image', 1000) end
    ));
    v_reply := null;
  end if;

  if p_kind = 'studio' then
    -- a studio card is an image the server already scanned and copied (the drop route),
    -- plus a short label and, if the author chose to share it, the prompt
    if v_att_json is null or v_att.mime not like 'image/%' then raise exception 'bad_attachment'; end if;
    if char_length(btrim(coalesce(p_data ->> 'label', ''))) not between 1 and 80 then raise exception 'empty'; end if;
    v_data := jsonb_strip_nulls(jsonb_build_object(
      'label', btrim(p_data ->> 'label'),
      'prompt', left(nullif(btrim(p_data ->> 'prompt'), ''), 600),
      'app', 'characters'
    ));
  end if;

  if p_kind = 'poll' then
    if jsonb_typeof(p_data -> 'options') <> 'array'
       or jsonb_array_length(p_data -> 'options') not between 2 and 6
       or coalesce(p_data ->> 'question', '') = '' then
      raise exception 'bad_poll';
    end if;
  end if;

  insert into public.messages (room_id, user_id, kind, body, data, reply_to, attachment)
  values (p_room_id, v_uid, p_kind, v_body, v_data, v_reply, v_att_json)
  returning * into v_row;

  update public.profiles set last_seen_at = now() where id = v_uid;
  return v_row;
end $$;

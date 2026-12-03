-- Pinout: "I'm stuck". Flag your own message, it shows in "Needs a hand" until
-- you mark it solved, and you must name at least one person who unstuck you.
-- Safe to run on a database that already has 0001-0008 applied.

alter table public.messages
  add column if not exists stuck_at timestamptz,
  add column if not exists unstuck_at timestamptz,
  add column if not exists unstuck_by uuid[];

create index if not exists messages_open_stuck on public.messages (stuck_at desc)
  where stuck_at is not null and unstuck_at is null and deleted_at is null;
create index if not exists messages_unstuck_by on public.messages using gin (unstuck_by);

-- flag one of your own messages (chat rooms, plain messages, max 3 open at once)
create or replace function public.flag_stuck(p_message_id uuid) returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
  v_mode text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profiles where id = v_uid and banned_at is not null) then raise exception 'banned'; end if;
  select * into v_msg from public.messages where id = p_message_id for update;
  if v_msg.id is null or v_msg.deleted_at is not null then raise exception 'not_found'; end if;
  if v_msg.user_id <> v_uid then raise exception 'not_yours'; end if;
  if v_msg.kind <> 'text' then raise exception 'bad_kind'; end if;
  if v_msg.unstuck_at is not null then raise exception 'already_solved'; end if;
  select mode into v_mode from public.rooms where id = v_msg.room_id;
  if v_mode <> 'chat' then raise exception 'wrong_room'; end if;
  if v_msg.stuck_at is not null and v_msg.stuck_at > now() - interval '7 days' then return v_msg; end if;
  if (select count(*) from public.messages where user_id = v_uid and stuck_at > now() - interval '7 days'
      and unstuck_at is null and deleted_at is null) >= 3 then
    raise exception 'stuck_limit';
  end if;
  update public.messages set stuck_at = now() where id = p_message_id returning * into v_msg;
  return v_msg;
end $$;

-- take it off the list without crediting anyone
create or replace function public.unflag_stuck(p_message_id uuid) returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  update public.messages set stuck_at = null
   where id = p_message_id and user_id = v_uid and unstuck_at is null
  returning * into v_msg;
  if v_msg.id is null then raise exception 'not_found'; end if;
  return v_msg;
end $$;

-- mark it solved and name who helped (1-10 people, not yourself)
create or replace function public.solve_stuck(p_message_id uuid, p_helpers uuid[]) returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.messages;
  v_helpers uuid[];
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select array_agg(distinct h) into v_helpers from unnest(coalesce(p_helpers, '{}')) h where h <> v_uid;
  if v_helpers is null or array_length(v_helpers, 1) < 1 then raise exception 'need_helper'; end if;
  if array_length(v_helpers, 1) > 10 then raise exception 'too_many_helpers'; end if;
  if (select count(*) from public.profiles where id = any(v_helpers) and handle is not null) <> array_length(v_helpers, 1) then
    raise exception 'bad_helper';
  end if;
  select * into v_msg from public.messages where id = p_message_id for update;
  if v_msg.id is null or v_msg.deleted_at is not null then raise exception 'not_found'; end if;
  if v_msg.user_id <> v_uid then raise exception 'not_yours'; end if;
  if v_msg.stuck_at is null then raise exception 'not_stuck'; end if;
  if v_msg.unstuck_at is not null then raise exception 'already_solved'; end if;
  update public.messages set unstuck_at = now(), unstuck_by = v_helpers where id = p_message_id returning * into v_msg;
  return v_msg;
end $$;

-- how many different builders this person has unstuck (credit sticks even if the post is deleted later)
create or replace function public.unstuck_count(p_user uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(distinct user_id)::int from public.messages where unstuck_by @> array[p_user];
$$;

revoke execute on function public.flag_stuck(uuid) from anon, public;
revoke execute on function public.unflag_stuck(uuid) from anon, public;
revoke execute on function public.solve_stuck(uuid, uuid[]) from anon, public;
grant execute on function public.flag_stuck(uuid) to authenticated;
grant execute on function public.unflag_stuck(uuid) to authenticated;
grant execute on function public.solve_stuck(uuid, uuid[]) to authenticated;
grant execute on function public.unstuck_count(uuid) to anon, authenticated;

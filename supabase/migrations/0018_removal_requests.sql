-- 0018_removal_requests: "I want this removed" on studio cards in chat.
--
-- Anyone signed in can ask an admin to take down a studio image (a character
-- that looks like them, say). It lands in moderation_log as kind
-- 'removal_request', which the admin breaker log already shows; the admin
-- deletes the message with the tools they already have. Capped so it can't be
-- used to flood the log. Safe to run twice.

create or replace function public.request_removal(p_message uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_msg public.messages;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into v_msg from public.messages where id = p_message and deleted_at is null;
  if v_msg.id is null or v_msg.kind <> 'studio' then raise exception 'not_found'; end if;
  if (select count(*) from public.moderation_log
      where user_id = auth.uid() and kind = 'removal_request' and created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limit';
  end if;
  if exists (select 1 from public.moderation_log
      where user_id = auth.uid() and kind = 'removal_request' and detail ->> 'message_id' = p_message::text) then
    return;  -- already asked; once is enough
  end if;
  insert into public.moderation_log (user_id, kind, detail)
  values (auth.uid(), 'removal_request', jsonb_build_object(
    'message_id', p_message,
    'room_id', v_msg.room_id,
    'author_id', v_msg.user_id,
    'image', v_msg.attachment ->> 'url',
    'excerpt', left(coalesce(nullif(btrim(p_reason), ''), 'No reason given'), 300)
  ));
end $$;
revoke execute on function public.request_removal(uuid, text) from public, anon;
grant execute on function public.request_removal(uuid, text) to authenticated;

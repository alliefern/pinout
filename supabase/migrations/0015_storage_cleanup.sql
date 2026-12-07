-- Storage cleanup: deleting a message deletes its file, and nothing lingers in storage.
--
-- Postgres can't delete storage files itself (Supabase only allows that through the
-- Storage API), so the database keeps the list and the server does the deleting:
--   * attachment_purges: files whose message was deleted, waiting to be removed.
--   * storage_cleanup_candidates(): everything the server should remove right now:
--       - files from deleted messages (queued above), unless another live message uses them
--       - uploads that never made it into a message after 24 hours (the grace period means
--         someone who attaches a file and walks away doesn't come back to a dead attachment)
--       - files stuck in the private quarantine bucket for over an hour (an upload that
--         failed partway, before the moderation step could clean up after itself)
-- Only the service role can call it; the server sweeps after uploads and after deletes.

create table if not exists public.attachment_purges (
  attachment_id uuid primary key references public.attachments (id) on delete cascade,
  queued_at timestamptz not null default now()
);
alter table public.attachment_purges enable row level security;
-- no policies: only the service role (which bypasses RLS) reads or writes it

-- Same as before, plus: queue the message's file for removal.
create or replace function public.admin_delete_message(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  -- keep a short excerpt in the breaker log so the dashboard can say what went
  insert into public.moderation_log (user_id, kind, detail)
    select m.user_id, 'removed', jsonb_build_object('by', auth.uid(), 'excerpt', left(m.body, 140), 'room_id', m.room_id)
    from public.messages m where m.id = p_id and m.deleted_at is null;
  insert into public.attachment_purges (attachment_id)
    select a.id from public.messages m join public.attachments a on a.id::text = m.attachment->>'id'
    where m.id = p_id
  on conflict do nothing;
  update public.messages set deleted_at = now(), body = '', attachment = null, data = '{}'::jsonb where id = p_id;
end $$;

create or replace function public.delete_message(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  select user_id into v_owner from public.messages where id = p_id and deleted_at is null;
  if not found then return; end if;
  if v_owner = auth.uid() then
    insert into public.attachment_purges (attachment_id)
      select a.id from public.messages m join public.attachments a on a.id::text = m.attachment->>'id'
      where m.id = p_id
    on conflict do nothing;
    update public.messages
      set deleted_at = now(), body = '', attachment = null, data = jsonb_build_object('self_deleted', true)
      where id = p_id;
  elsif public.is_admin() then
    perform public.admin_delete_message(p_id);
  else
    raise exception 'forbidden';
  end if;
end $$;

-- grants are unchanged from 0001 and 0006, restated so this file stands on its own
revoke execute on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;
revoke execute on function public.admin_delete_message(uuid) from public, anon;
grant execute on function public.admin_delete_message(uuid) to authenticated;

create or replace function public.storage_cleanup_candidates(p_limit integer default 200)
returns table (bucket text, path text, attachment_id uuid, reason text)
language sql stable security definer set search_path = public, storage as $$
  (
    -- files from deleted messages, unless a live message still points at them
    select 'attachments', a.path, a.id, 'deleted_message'
    from public.attachment_purges q
    join public.attachments a on a.id = q.attachment_id
    where not exists (select 1 from public.messages m where m.attachment->>'id' = a.id::text)
    union all
    -- uploads that never went into a message
    select 'attachments', a.path, a.id, 'never_sent'
    from public.attachments a
    where a.created_at < now() - interval '24 hours'
      and not exists (select 1 from public.attachment_purges q where q.attachment_id = a.id)
      and not exists (select 1 from public.messages m where m.attachment->>'id' = a.id::text)
    union all
    -- stuck in quarantine: the moderation step normally removes these within seconds
    select 'quarantine', o.name, null::uuid, 'stale_quarantine'
    from storage.objects o
    where o.bucket_id = 'quarantine' and o.created_at < now() - interval '1 hour'
  )
  limit greatest(1, least(p_limit, 500));
$$;
revoke execute on function public.storage_cleanup_candidates(integer) from public, anon, authenticated;
grant execute on function public.storage_cleanup_candidates(integer) to service_role;

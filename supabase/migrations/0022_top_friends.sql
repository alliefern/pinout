-- Top Friends: up to 8 people you hand-pick to show on your profile, in your order.
-- Safe to run twice.
--
-- Follows stay private (see "follows own read" in 0001). This is a separate,
-- deliberate list: only the people you choose show up, and only because you chose them.

create table if not exists public.profile_top_friends (
  user_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  friend_id uuid not null references public.profiles (id) on delete cascade,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  constraint top_friend_not_self check (user_id <> friend_id)
);
-- for the cascade when a friend's account is deleted
create index if not exists profile_top_friends_friend on public.profile_top_friends (friend_id);
alter table public.profile_top_friends enable row level security;
drop policy if exists "top friends readable" on public.profile_top_friends;
create policy "top friends readable" on public.profile_top_friends for select using (true);
drop policy if exists "top friends own insert" on public.profile_top_friends;
create policy "top friends own insert" on public.profile_top_friends for insert
  with check (auth.uid() = user_id
    and not exists (select 1 from public.profiles where id = auth.uid() and banned_at is not null)
    and (select count(*) from public.profile_top_friends t where t.user_id = auth.uid()) < 8);
drop policy if exists "top friends own update" on public.profile_top_friends;
create policy "top friends own update" on public.profile_top_friends for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and not exists (
    select 1 from public.profiles where id = auth.uid() and banned_at is not null));
drop policy if exists "top friends own delete" on public.profile_top_friends;
create policy "top friends own delete" on public.profile_top_friends for delete using (auth.uid() = user_id);

-- Replace your whole list in one go, in the order given. Runs as the caller, so
-- the policies above still apply. The cap is checked here too: a single multi-row
-- insert can't see its own rows, so the policy count alone wouldn't stop 20.
create or replace function public.set_top_friends(p_ids uuid[])
returns void language plpgsql security invoker set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if (select count(distinct x) from unnest(coalesce(p_ids, '{}')) x) > 8 then
    raise exception 'top_friends_max: 8 top friends at most' using errcode = '23514';
  end if;
  delete from public.profile_top_friends where user_id = auth.uid();
  insert into public.profile_top_friends (user_id, friend_id, position)
  select auth.uid(), x.id, min(x.ord)
  from unnest(coalesce(p_ids, '{}')) with ordinality as x(id, ord)
  where x.id is not null and x.id <> auth.uid()
  group by x.id;
end;
$$;
revoke execute on function public.set_top_friends(uuid[]) from public, anon;
grant execute on function public.set_top_friends(uuid[]) to authenticated;

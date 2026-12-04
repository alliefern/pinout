-- Pinout: prompt library. Every /prompt card is safety-checked on the server
-- (rules + an AI review) and then goes live, or waits for an admin.
-- Safe to run on a database that already has 0001-0009 applied.

create table if not exists public.library_prompts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  category text not null default 'other',
  status text not null default 'review',
  review_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint library_title_len check (char_length(title) between 1 and 80),
  constraint library_body_len check (char_length(body) between 1 and 4000),
  constraint library_category check (category in ('coding','writing','research','design','agents','marketing','data','productivity','other')),
  constraint library_status check (status in ('live','review','removed'))
);
create index if not exists library_prompts_live on public.library_prompts (created_at desc) where status = 'live';
create index if not exists library_prompts_user on public.library_prompts (user_id);

alter table public.library_prompts enable row level security;
drop policy if exists "library readable" on public.library_prompts;
create policy "library readable" on public.library_prompts for select
  using (status = 'live' or auth.uid() = user_id or public.is_admin());
-- no insert/update policies: rows come from the server check, changes go through the functions below

create table if not exists public.prompt_saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  prompt_id uuid not null references public.library_prompts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, prompt_id)
);
alter table public.prompt_saves enable row level security;
drop policy if exists "saves own read" on public.prompt_saves;
create policy "saves own read" on public.prompt_saves for select using (auth.uid() = user_id);
drop policy if exists "saves own insert" on public.prompt_saves;
create policy "saves own insert" on public.prompt_saves for insert with check (auth.uid() = user_id);
drop policy if exists "saves own delete" on public.prompt_saves;
create policy "saves own delete" on public.prompt_saves for delete using (auth.uid() = user_id);

-- the live library with copy counts (all time and last 7 days)
create or replace function public.list_library()
returns table (
  id uuid, message_id uuid, user_id uuid, title text, body text, category text,
  created_at timestamptz, copies integer, copies_week integer
)
language sql stable security definer set search_path = public as $$
  select p.id, p.message_id, p.user_id, p.title, p.body, p.category, p.created_at,
         (select count(*)::int from public.prompt_copies c where c.message_id = p.message_id),
         (select count(*)::int from public.prompt_copies c where c.message_id = p.message_id and c.created_at > now() - interval '7 days')
  from public.library_prompts p
  join public.profiles u on u.id = p.user_id
  where p.status = 'live' and u.banned_at is null
  order by p.created_at desc
  limit 1000;
$$;

-- authors can fix the category or take their prompt down
create or replace function public.update_my_prompt(p_id uuid, p_category text default null, p_remove boolean default false)
returns public.library_prompts
language plpgsql security definer set search_path = public as $$
declare v_row public.library_prompts;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update public.library_prompts
     set category = coalesce(p_category, category),
         status = case when p_remove then 'removed' else status end,
         decided_at = case when p_remove then now() else decided_at end
   where id = p_id and user_id = auth.uid()
  returning * into v_row;
  if v_row.id is null then raise exception 'not_found'; end if;
  return v_row;
end $$;

-- admins approve or remove anything
create or replace function public.admin_review_prompt(p_id uuid, p_status text)
returns public.library_prompts
language plpgsql security definer set search_path = public as $$
declare v_row public.library_prompts;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if p_status not in ('live','removed') then raise exception 'bad_status'; end if;
  update public.library_prompts set status = p_status, decided_at = now() where id = p_id returning * into v_row;
  if v_row.id is null then raise exception 'not_found'; end if;
  return v_row;
end $$;

revoke execute on function public.update_my_prompt(uuid, text, boolean) from anon, public;
revoke execute on function public.admin_review_prompt(uuid, text) from anon, public;
grant execute on function public.update_my_prompt(uuid, text, boolean) to authenticated;
grant execute on function public.admin_review_prompt(uuid, text) to authenticated;
grant execute on function public.list_library() to anon, authenticated;

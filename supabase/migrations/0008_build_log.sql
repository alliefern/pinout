-- Pinout: build log. Keeps a history of daily "currently wiring" check-ins so
-- profiles can show a timeline of ships, feedback cards and check-ins.
-- Safe to run on a database that already has 0001-0007 applied.
-- No backfill: existing notes were posted as 24-hour notes, so the log starts
-- with the next check-in.

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now(),
  constraint checkin_note_len check (char_length(note) between 1 and 80)
);
create index if not exists checkins_user_created on public.checkins (user_id, created_at desc);

alter table public.checkins enable row level security;
drop policy if exists "checkins readable" on public.checkins;
create policy "checkins readable" on public.checkins for select using (true);
drop policy if exists "checkins own delete" on public.checkins;
create policy "checkins own delete" on public.checkins for delete using (auth.uid() = user_id);
-- no insert policy: rows only come from the trigger below

create or replace function public.log_checkin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.wiring_note_at is distinct from old.wiring_note_at
     and new.wiring_note_at is not null
     and btrim(coalesce(new.wiring_note, '')) <> '' then
    insert into public.checkins (user_id, note, created_at)
    values (new.id, left(btrim(new.wiring_note), 80), new.wiring_note_at);
  end if;
  return new;
end $$;
revoke execute on function public.log_checkin() from public, anon, authenticated;

drop trigger if exists profiles_log_checkin on public.profiles;
create trigger profiles_log_checkin after update of wiring_note, wiring_note_at on public.profiles
  for each row execute function public.log_checkin();

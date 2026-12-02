-- Pinout: custom accent colors (a color picker for the profile and for your own chat).
-- Safe to run on a database that already has 0001-0004 applied.
alter table public.profiles add column if not exists accent_color text;
alter table public.profiles add column if not exists chat_accent text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'accent_color_hex') then
    alter table public.profiles add constraint accent_color_hex check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_accent_hex') then
    alter table public.profiles add constraint chat_accent_hex check (chat_accent is null or chat_accent ~ '^#[0-9a-fA-F]{6}$');
  end if;
end $$;

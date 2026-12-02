-- Pinout: personal chat background (a heavily faded photo behind the chat panel).
-- Safe to run on a database that already has 0001-0003 applied.
alter table public.profiles add column if not exists chat_bg_url text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chat_bg_url_safe') then
    alter table public.profiles add constraint chat_bg_url_safe check (
      chat_bg_url is null or (char_length(chat_bg_url) <= 1000 and chat_bg_url ~ '^https://[^[:space:]"''()<>\\]+$')
    );
  end if;
end $$;

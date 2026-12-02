-- Pinout: full-page profile background photo.
-- Safe to run on a database that already has 0001 applied.
alter table public.profiles add column if not exists page_bg_url text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'page_bg_url_safe') then
    -- same rule as header photos: our own https storage URLs, nothing that can break out of CSS
    alter table public.profiles add constraint page_bg_url_safe check (
      page_bg_url is null or (char_length(page_bg_url) <= 1000 and page_bg_url ~ '^https://[^[:space:]"''()<>\\]+$')
    );
  end if;
end $$;

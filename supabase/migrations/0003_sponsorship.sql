-- Pinout: sponsorship packages.
-- Safe to run on a database that already has 0001 and 0002 applied.

-- Mainboard sponsors get named on the homepage
alter table public.sponsors add column if not exists featured boolean not null default false;

-- which package an inquiry is for, plus an optional note
alter table public.sponsor_inquiries add column if not exists package text;
alter table public.sponsor_inquiries add column if not exists notes text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'inquiry_package_valid') then
    alter table public.sponsor_inquiries add constraint inquiry_package_valid
      check (package is null or package in ('launch_week', 'signal', 'mainboard'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'inquiry_notes_len') then
    alter table public.sponsor_inquiries add constraint inquiry_notes_len
      check (notes is null or char_length(notes) <= 500);
  end if;
end $$;

-- Pinout: "house" listings. Our own products can fill the sidebar spot while
-- there are no paying sponsors. They're labeled OURS, never AD, and are never
-- named on the homepage as sponsors. Pause it from /admin when a sponsor signs.
alter table public.sponsors add column if not exists house boolean not null default false;

insert into public.sponsors (name, url, description, icon_url, active, house, featured)
select 'Burble', 'https://useburble.com/?utm_source=pinout&utm_medium=sidebar',
       'Say it messy, post it clean. Rough thoughts in, posts out.',
       'https://useburble.com/apple-touch-icon.png', true, true, false
where not exists (select 1 from public.sponsors where url like 'https://useburble.com%');

-- #music: voted in from the Vote Box ("For AI assisted/generated music sharing").
-- Safe to re-run: the room is keyed on its slug, and the idea only flips from open.

insert into public.rooms (slug, description, position, mode)
values ('music', 'AI-assisted and AI-generated music. Share tracks, prompts and the stems that almost worked.', 6, 'chat')
on conflict (slug) do nothing;

update public.ideas
set status = 'shipped'
where kind = 'room' and lower(title) in ('#music', 'music') and status = 'open';

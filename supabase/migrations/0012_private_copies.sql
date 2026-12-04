-- Pinout: who copied a prompt is private. Counts still come from
-- security-definer functions (list_library, profile_stats); the raw rows
-- are readable only by the person who copied.
drop policy if exists "prompt copies readable" on public.prompt_copies;
drop policy if exists "prompt copies own read" on public.prompt_copies;
create policy "prompt copies own read" on public.prompt_copies for select using (auth.uid() = user_id);

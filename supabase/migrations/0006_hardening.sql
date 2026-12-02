-- Pinout: tighten who can call server functions (from the Supabase security advisor).
-- Every function below already checks permissions itself; this removes the
-- doors that nobody should be knocking on in the first place.

-- signed-out visitors only need: profile stats (public profile pages) and is_admin
-- (used inside read policies). Everything else requires being signed in.
revoke execute on function public.admin_approve_inquiry(uuid) from anon, public;
revoke execute on function public.admin_ban_user(uuid, boolean) from anon, public;
revoke execute on function public.admin_delete_message(uuid) from anon, public;
revoke execute on function public.post_feedback_note(uuid, text) from anon, public;
revoke execute on function public.post_message(uuid, text, text, jsonb, uuid, uuid) from anon, public;
revoke execute on function public.record_prompt_copy(uuid) from anon, public;
revoke execute on function public.start_sprint(uuid, integer) from anon, public;
revoke execute on function public.track_sponsor(uuid, text) from anon, public;
grant execute on function public.admin_approve_inquiry(uuid) to authenticated;
grant execute on function public.admin_ban_user(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_message(uuid) to authenticated;
grant execute on function public.post_feedback_note(uuid, text) to authenticated;
grant execute on function public.post_message(uuid, text, text, jsonb, uuid, uuid) to authenticated;
grant execute on function public.record_prompt_copy(uuid) to authenticated;
grant execute on function public.start_sprint(uuid, integer) to authenticated;
grant execute on function public.track_sponsor(uuid, text) to authenticated;

-- trigger functions are never meant to be called directly
revoke execute on function public.handle_new_user() from anon, authenticated, public;
revoke execute on function public.sync_idea_votes() from anon, authenticated, public;

-- pin the search path on the profile guard trigger
alter function public.guard_profile_columns() set search_path = public;

"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { toPinoutError, PinoutError } from "../errors";
import { normalizeAvatar, normalizeBackground, normalizeHeader } from "../image";
import { normalizeBlogInput } from "../feeds";
import { mentionsHandle } from "../mentions";
import type {
  AdminNote,
  BreakerEvent,
  Attachment,
  FeedbackNote,
  BroadcastEvent,
  Idea,
  LinkPreview,
  Message,
  LibraryPrompt,
  PresenceState,
  Profile,
  ProfileFeed,
  ProfileLink,
  ProfileStats,
  Sprint,
} from "../types";
import type { Backend, RealtimeConnection, RealtimeHandlers } from "./types";
import { ALLOWED_FILES, isVideoMime, maxBytesFor } from "../constants";
import { mergeBuildLog } from "../buildlog";

let client: SupabaseClient | null = null;

export function getSupabase() {
  if (!client) {
    client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  return client;
}

function must<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw toPinoutError(res.error);
  return (res.data ?? []) as NonNullable<T>;
}

async function moderatedUpload(file: File, target: "attachment" | "avatar" | "header" | "background" | "tile" | "page") {
  const video = isVideoMime(file.type);
  // videos only go in chat; avatars, headers and tiles stay images
  if (video && target !== "attachment") throw new PinoutError("bad_type");
  if (file.size > maxBytesFor(file.type)) throw new PinoutError("too_large");
  const ext = ALLOWED_FILES[file.type] || (file.name.toLowerCase().endsWith(".md") ? "md" : null);
  if (!ext) throw new PinoutError("bad_type");
  const sb = getSupabase();
  const { data: auth } = await sb.auth.getSession();
  const uid = auth.session?.user.id;
  if (!uid) throw new PinoutError("not_signed_in");

  // 1. land in the private quarantine bucket
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage
    .from("quarantine")
    .upload(path, file, { contentType: file.type || "text/markdown", upsert: false });
  if (up.error) throw toPinoutError(up.error);

  // 2. server checks magic bytes + NSFW and publishes it if clean
  const res = await fetch("/api/moderate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${auth.session!.access_token}`,
    },
    body: JSON.stringify({ path, name: file.name, target }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PinoutError(json.code || "unknown");
  return json as Attachment;
}

/**
 * Where Supabase sends people back after sign-in. On the live site that's
 * always the canonical domain (the one allow-listed in Supabase), even when
 * the visitor is on www: Vercel forwards it to the right host with the
 * path and code intact. Previews and local dev use their own origin.
 */
function authCallbackUrl() {
  const here = window.location.hostname.replace(/^www\./, "");
  const canonical = process.env.NEXT_PUBLIC_SITE_URL;
  const base = canonical && new URL(canonical).hostname.replace(/^www\./, "") === here ? canonical : window.location.origin;
  return `${base.replace(/\/$/, "")}/auth/callback?next=/chat`;
}

/** POST to one of our own API routes as the signed-in user. */
async function authedPost<T>(url: string, body: unknown = {}): Promise<T> {
  const { data: auth } = await getSupabase().auth.getSession();
  const token = auth.session?.access_token;
  if (!token) throw new PinoutError("not_signed_in");
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PinoutError(json.code || "unknown");
  return json as T;
}

async function fetchSprint(sb: SupabaseClient, where: { roomId?: string; id?: string }) {
  let q = sb.from("sprints").select("*, sprint_participants(user_id)").gt("ends_at", new Date().toISOString());
  if (where.roomId) q = q.eq("room_id", where.roomId);
  if (where.id) q = q.eq("id", where.id);
  const { data } = await q.order("ends_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  const { sprint_participants, ...rest } = data as Sprint & { sprint_participants: { user_id: string }[] };
  return { ...rest, participants: sprint_participants.map((p) => p.user_id) } as Sprint;
}

export const supabaseBackend: Backend = {
  mode: "supabase",

  async getUserId() {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.user.id ?? null;
  },
  async signIn(provider) {
    await getSupabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: authCallbackUrl() },
    });
  },
  async signInWithEmail(email) {
    const { error } = await getSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: authCallbackUrl(), shouldCreateUser: true },
    });
    if (error) throw new PinoutError(error.status === 429 ? "rate_limit" : "unknown", error.status === 429 ? "Too many links sent. Give it a minute." : "Couldn't send the link. Check the address and try again.");
    return "sent" as const;
  },
  async signOut() {
    await getSupabase().auth.signOut();
  },

  async getMyProfile() {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return null;
    const { data } = await sb.from("profiles").select("*").eq("id", s.session.user.id).maybeSingle();
    return (data as Profile) ?? null;
  },
  async updateMyProfile(patch) {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new PinoutError("not_signed_in");
    const { id: _id, pin: _pin, is_admin: _a, banned_at: _b, created_at: _c, ...safe } = patch;
    return must(
      await sb.from("profiles").update(safe).eq("id", s.session.user.id).select("*").single(),
    ) as Profile;
  },
  async listProfiles() {
    const { data } = await getSupabase()
      .from("profiles")
      .select("*")
      .not("handle", "is", null)
      .order("last_seen_at", { ascending: false, nullsFirst: false })
      .limit(500);
    return (data as Profile[]) ?? [];
  },
  async getProfileByHandle(handle) {
    const { data } = await getSupabase().from("profiles").select("*").ilike("handle", handle).maybeSingle();
    return (data as Profile) ?? null;
  },
  async uploadBackground(file) {
    const a = await moderatedUpload(await normalizeBackground(file), "background");
    return a.url;
  },
  async uploadHeader(file) {
    const a = await moderatedUpload(await normalizeHeader(file), "header");
    return a.url;
  },
  async uploadAvatar(file) {
    const a = await moderatedUpload(await normalizeAvatar(file), "avatar");
    return a.url;
  },

  async getAboutHtml(userId) {
    const { data } = await getSupabase().from("profile_pages").select("about_html").eq("user_id", userId).maybeSingle();
    return (data?.about_html as string) ?? "";
  },
  async saveAboutHtml(html) {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new PinoutError("not_signed_in");
    must(await sb.from("profile_pages").upsert({ user_id: s.session.user.id, about_html: html.slice(0, 5000), updated_at: new Date().toISOString() }));
  },
  async uploadPageImage(file) {
    const a = await moderatedUpload(await normalizeBackground(file, 1400), "page");
    return a.url;
  },
  async listTopFriends(userId) {
    const sb = getSupabase();
    const { data } = await sb.from("profile_top_friends").select("friend_id").eq("user_id", userId).order("position");
    const ids = ((data as { friend_id: string }[]) ?? []).map((r) => r.friend_id);
    if (!ids.length) return [];
    const { data: people } = await sb.from("profiles").select("*").in("id", ids);
    const byId = new Map(((people as Profile[]) ?? []).map((p) => [p.id, p]));
    // banned or handle-less accounts quietly drop out of the grid
    return ids.flatMap((id) => {
      const p = byId.get(id);
      return p && p.handle && !p.banned_at ? [p] : [];
    });
  },
  async setTopFriends(ids) {
    must(await getSupabase().rpc("set_top_friends", { p_ids: ids.slice(0, 8) }));
  },
  async listProfileLinks(userId) {
    const { data } = await getSupabase().from("profile_links").select("*").eq("user_id", userId).order("position").order("created_at");
    return (data as ProfileLink[]) ?? [];
  },
  async saveProfileLink(input) {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new PinoutError("not_signed_in");
    const url = normalizeBlogInput(input.url);
    if (!url) throw new PinoutError("bad_url", "That link doesn't look right. Try https://your-thing.com");
    const row = {
      title: input.title.trim().slice(0, 60),
      note: input.note?.trim() ? input.note.trim().slice(0, 100) : null,
      url,
      image_url: input.image_url ?? null,
    };
    if (!row.title) throw new PinoutError("empty", "Give the link a title.");
    if (input.id) return must(await sb.from("profile_links").update(row).eq("id", input.id).select("*").single()) as ProfileLink;
    const { count } = await sb.from("profile_links").select("id", { count: "exact", head: true }).eq("user_id", s.session.user.id);
    if ((count ?? 0) >= 12) throw new PinoutError("rate_limit", "12 links is the max. Make the best ones count.");
    return must(await sb.from("profile_links").insert({ ...row, user_id: s.session.user.id, position: (count ?? 0) + 1 }).select("*").single()) as ProfileLink;
  },
  async deleteProfileLink(id) {
    must(await getSupabase().from("profile_links").delete().eq("id", id));
  },
  async reorderProfileLinks(ids) {
    must(await getSupabase().rpc("reorder_profile_links", { p_ids: ids }));
  },
  async uploadLinkImage(file) {
    const a = await moderatedUpload(await normalizeAvatar(file, 256), "tile");
    return a.url;
  },
  async listProfileFeeds(userId) {
    const { data } = await getSupabase().from("profile_feeds").select("user_id, kind, source, item, fetched_at, refresh_after, updated_at").eq("user_id", userId);
    return (data as ProfileFeed[]) ?? [];
  },
  setProfileFeed: (kind, source) => authedPost<ProfileFeed>("/api/profile-feed", { action: "set", kind, source }),
  async clearProfileFeed(kind) {
    await authedPost("/api/profile-feed", { action: "clear", kind });
  },
  async refreshProfileFeeds(userId) {
    const res = await fetch("/api/profile-feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "refresh", user: userId }) });
    if (!res.ok) return [];
    return ((await res.json().catch(() => [])) as ProfileFeed[]) ?? [];
  },

  async listRooms() {
    return must(await getSupabase().from("rooms").select("*").order("position"));
  },
  async listMessages(roomId, limit = 80) {
    const data = must(
      await getSupabase()
        .from("messages")
        .select("*")
        .eq("room_id", roomId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ) as Message[];
    return data.reverse();
  },
  async postMessage(input) {
    return must(
      await getSupabase()
        .rpc("post_message", {
          p_room_id: input.roomId,
          p_kind: input.kind,
          p_body: input.body,
          p_data: input.data ?? {},
          p_reply_to: input.replyTo ?? null,
          p_attachment_id: input.attachmentId ?? null,
        })
        .single(),
    ) as Message;
  },
  uploadAttachment: (file) => moderatedUpload(file, "attachment"),
  async videoUploadsEnabled() {
    // the server only says yes when every video can be scanned before it posts
    const res = await fetch("/api/moderate", { cache: "no-store" }).catch(() => null);
    const json = res?.ok ? await res.json().catch(() => ({})) : {};
    return json.video === true;
  },
  importShareImage: (image) => authedPost<Attachment>("/api/ship-image", { image }),
  async listBuildLog(userId, limit = 30) {
    const sb = getSupabase();
    const [msgs, checks] = await Promise.all([
      sb
        .from("messages")
        .select("*")
        .eq("user_id", userId)
        .in("kind", ["ship", "feedback"])
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(limit),
      sb.from("checkins").select("id,note,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit),
    ]);
    return mergeBuildLog(must(msgs) as Message[], must(checks) as { id: string; note: string; created_at: string }[], limit);
  },
  async listLibrary() {
    return must(await getSupabase().rpc("list_library")) as LibraryPrompt[];
  },
  async listMyLibrary() {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return [];
    const rows = must(await sb.from("library_prompts").select("*").eq("user_id", uid).order("created_at", { ascending: false })) as LibraryPrompt[];
    return rows.map((r) => ({ ...r, copies: 0, copies_week: 0 }));
  },
  async listSavedPromptIds() {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return [];
    return (must(await sb.from("prompt_saves").select("prompt_id").eq("user_id", s.session.user.id)) as { prompt_id: string }[]).map((r) => r.prompt_id);
  },
  async setPromptSaved(promptId, on) {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) throw new PinoutError("not_signed_in");
    if (on) must(await sb.from("prompt_saves").upsert({ user_id: uid, prompt_id: promptId }, { ignoreDuplicates: true }));
    else must(await sb.from("prompt_saves").delete().match({ user_id: uid, prompt_id: promptId }));
  },
  async submitToLibrary(messageIds) {
    const r = await authedPost<{ results: { message_id: string; status: "live" | "review"; note?: string }[] }>("/api/library", { messageIds });
    return r.results;
  },
  async listMyUnlistedPrompts() {
    const sb = getSupabase();
    const { data: s } = await sb.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return [];
    const [msgs, lib] = await Promise.all([
      sb.from("messages").select("*").eq("user_id", uid).eq("kind", "prompt").is("deleted_at", null).order("created_at", { ascending: false }).limit(200),
      sb.from("library_prompts").select("message_id").eq("user_id", uid),
    ]);
    const listed = new Set(((must(lib) as { message_id: string }[]) ?? []).map((r) => r.message_id));
    return (must(msgs) as Message[]).filter((m) => !listed.has(m.id));
  },
  async updateMyPrompt(promptId, patch) {
    must(await getSupabase().rpc("update_my_prompt", { p_id: promptId, p_category: patch.category ?? null, p_remove: Boolean(patch.remove) }));
  },
  async adminListPromptReview() {
    const rows = must(await getSupabase().from("library_prompts").select("*").eq("status", "review").order("created_at", { ascending: true }).limit(100)) as LibraryPrompt[];
    return rows.map((r) => ({ ...r, copies: 0, copies_week: 0 }));
  },
  async adminReviewPrompt(promptId, status) {
    must(await getSupabase().rpc("admin_review_prompt", { p_id: promptId, p_status: status }));
  },
  async listStuck() {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    return must(
      await getSupabase()
        .from("messages")
        .select("*")
        .not("stuck_at", "is", null)
        .is("unstuck_at", null)
        .is("deleted_at", null)
        .gt("stuck_at", since)
        .order("stuck_at", { ascending: false })
        .limit(30),
    ) as Message[];
  },
  async flagStuck(messageId) {
    return must(await getSupabase().rpc("flag_stuck", { p_message_id: messageId }).single()) as Message;
  },
  async unflagStuck(messageId) {
    return must(await getSupabase().rpc("unflag_stuck", { p_message_id: messageId }).single()) as Message;
  },
  async solveStuck(messageId, helperIds) {
    return must(await getSupabase().rpc("solve_stuck", { p_message_id: messageId, p_helpers: helperIds }).single()) as Message;
  },
  async unstuckCount(userId) {
    const { data, error } = await getSupabase().rpc("unstuck_count", { p_user: userId });
    if (error) return 0;
    return Number(data) || 0;
  },
  async deleteCheckin(id) {
    must(await getSupabase().from("checkins").delete().eq("id", id));
  },
  async listShips(userId, limit = 12) {
    return must(
      await getSupabase()
        .from("messages")
        .select("*")
        .eq("user_id", userId)
        .eq("kind", "ship")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(limit),
    ) as Message[];
  },

  async listReactions(ids) {
    if (!ids.length) return [];
    return must(await getSupabase().from("reactions").select("*").in("message_id", ids));
  },
  async toggleReaction(messageId, stamp, on) {
    const sb = getSupabase();
    const uid = await this.getUserId();
    if (!uid) throw new PinoutError("not_signed_in");
    if (on) must(await sb.from("reactions").upsert({ message_id: messageId, user_id: uid, stamp }));
    else must(await sb.from("reactions").delete().match({ message_id: messageId, user_id: uid, stamp }));
  },
  async listPollVotes(ids) {
    if (!ids.length) return [];
    return must(await getSupabase().from("poll_votes").select("*").in("message_id", ids));
  },
  async votePoll(messageId, optionIndex) {
    const sb = getSupabase();
    const uid = await this.getUserId();
    if (!uid) throw new PinoutError("not_signed_in");
    if (optionIndex === null) must(await sb.from("poll_votes").delete().match({ message_id: messageId, user_id: uid }));
    else
      must(
        await sb
          .from("poll_votes")
          .upsert({ message_id: messageId, user_id: uid, option_index: optionIndex }),
      );
  },
  async recordPromptCopy(messageId) {
    await getSupabase().rpc("record_prompt_copy", { p_message_id: messageId });
  },

  async listFeedbackRatings(ids) {
    if (!ids.length) return [];
    return must(await getSupabase().from("feedback_ratings").select("message_id,user_id,stars").in("message_id", ids));
  },
  async rateFeedback(messageId, stars) {
    const sb = getSupabase();
    const uid = await this.getUserId();
    if (!uid) throw new PinoutError("not_signed_in");
    if (stars === null) must(await sb.from("feedback_ratings").delete().match({ message_id: messageId, user_id: uid }));
    else must(await sb.from("feedback_ratings").upsert({ message_id: messageId, user_id: uid, stars }));
  },
  async listFeedbackNotes(ids) {
    if (!ids.length) return [];
    return must(
      await getSupabase().from("feedback_notes").select("*").in("message_id", ids).order("created_at", { ascending: true }),
    );
  },
  async postFeedbackNote(messageId, body) {
    return must(
      await getSupabase().rpc("post_feedback_note", { p_message_id: messageId, p_body: body }).single(),
    ) as FeedbackNote;
  },

  getActiveSprint: (roomId) => fetchSprint(getSupabase(), { roomId }),
  async startSprint(roomId, minutes) {
    const row = must(
      await getSupabase().rpc("start_sprint", { p_room_id: roomId, p_minutes: minutes }).single(),
    ) as Sprint;
    return (await fetchSprint(getSupabase(), { id: row.id })) ?? { ...row, participants: [row.created_by] };
  },
  async joinSprint(sprintId) {
    const uid = await this.getUserId();
    must(
      await getSupabase()
        .from("sprint_participants")
        .upsert({ sprint_id: sprintId, user_id: uid }, { ignoreDuplicates: true }),
    );
  },

  async listIdeas() {
    return must(await getSupabase().from("ideas").select("*").order("created_at", { ascending: false }).limit(200));
  },
  async myIdeaVotes() {
    const uid = await this.getUserId();
    if (!uid) return [];
    const data = must(await getSupabase().from("idea_votes").select("idea_id").eq("user_id", uid)) as { idea_id: string }[];
    return data.map((d) => d.idea_id);
  },
  async createIdea(kind, title, pitch) {
    const uid = await this.getUserId();
    return must(
      await getSupabase().from("ideas").insert({ kind, title, pitch, user_id: uid }).select("*").single(),
    ) as Idea;
  },
  async toggleIdeaVote(ideaId, on) {
    const sb = getSupabase();
    const uid = await this.getUserId();
    if (on) must(await sb.from("idea_votes").upsert({ idea_id: ideaId, user_id: uid }, { ignoreDuplicates: true }));
    else must(await sb.from("idea_votes").delete().match({ idea_id: ideaId, user_id: uid }));
  },

  async listSponsors() {
    return must(await getSupabase().from("sponsors").select("*").eq("active", true));
  },
  trackSponsor(id, event) {
    void getSupabase().rpc("track_sponsor", { p_id: id, p_event: event });
  },
  async createSponsorInquiry(input) {
    must(await getSupabase().from("sponsor_inquiries").insert(input));
  },

  async deleteMessage(id) {
    must(await getSupabase().rpc("delete_message", { p_id: id }));
    // the message's file was queued for removal; ask the server to sweep it now
    void fetch("/api/cleanup", { method: "POST" }).catch(() => {});
  },
  async adminBanUser(userId, ban) {
    must(await getSupabase().rpc("admin_ban_user", { p_user: userId, p_ban: ban }));
  },
  async adminListInquiries() {
    return must(await getSupabase().from("sponsor_inquiries").select("*").order("created_at", { ascending: false }));
  },
  async adminApproveInquiry(id) {
    must(await getSupabase().rpc("admin_approve_inquiry", { p_id: id }));
  },
  async adminSetIdeaStatus(id, status) {
    must(await getSupabase().from("ideas").update({ status }).eq("id", id));
  },
  async adminListSponsors() {
    return must(await getSupabase().from("sponsors").select("*").order("created_at"));
  },
  async adminSetSponsorFeatured(id, featured) {
    must(await getSupabase().from("sponsors").update({ featured }).eq("id", id));
  },
  async adminSetSponsorActive(id, active) {
    must(await getSupabase().from("sponsors").update({ active }).eq("id", id));
  },

  async getProfileStats(userId, since) {
    return must(
      await getSupabase().rpc("profile_stats", { p_user: userId, p_since: since?.toISOString() ?? null }),
    ) as ProfileStats;
  },
  async getLinkPreview(url) {
    const res = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`);
    if (!res.ok) return null;
    return (await res.json()) as LinkPreview;
  },

  async listFollowing() {
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getSession();
    const uid = auth.session?.user.id;
    if (!uid) return [];
    const rows = must(await sb.from("follows").select("followee_id").eq("follower_id", uid));
    return (rows as { followee_id: string }[]).map((r) => r.followee_id);
  },
  async setFollow(userId, on) {
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getSession();
    const uid = auth.session?.user.id;
    if (!uid) throw new PinoutError("not_signed_in");
    if (on) {
      const { error } = await sb.from("follows").upsert({ follower_id: uid, followee_id: userId }, { ignoreDuplicates: true });
      if (error) throw toPinoutError(error);
    } else {
      must(await sb.from("follows").delete().eq("follower_id", uid).eq("followee_id", userId));
    }
  },
  async followedActivity(ids) {
    if (!ids.length) return { posts: 0, people: 0 };
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const rows = must(
      await getSupabase()
        .from("messages")
        .select("user_id")
        .in("user_id", ids.slice(0, 500))
        .is("deleted_at", null)
        .gte("created_at", since)
        .limit(1000),
    ) as { user_id: string }[];
    return { posts: rows.length, people: new Set(rows.map((r) => r.user_id)).size };
  },
  sumUp: () => authedPost("/api/sumup"),

  async adminAddNote(body, roomId) {
    const text = body.trim().slice(0, 2000);
    if (!text) throw new PinoutError("empty");
    const { data, error } = await getSupabase().from("admin_notes").insert({ body: text, room_id: roomId }).select("*").single();
    if (error) throw error.code === "42501" ? new PinoutError("admin_only") : toPinoutError(error);
    return data as AdminNote;
  },
  async adminListNotes() {
    return must(await getSupabase().from("admin_notes").select("*").order("created_at", { ascending: false }).limit(300)) as AdminNote[];
  },
  async adminSetNoteDone(id, done) {
    must(await getSupabase().from("admin_notes").update({ done }).eq("id", id));
  },
  async adminDeleteNote(id) {
    must(await getSupabase().from("admin_notes").delete().eq("id", id));
  },
  async adminListBreakers() {
    const rows = must(
      await getSupabase().from("moderation_log").select("*").order("created_at", { ascending: false }).limit(200),
    ) as (Omit<BreakerEvent, "id"> & { id: number })[];
    return rows.map((r) => ({ ...r, id: String(r.id) }));
  },
  adminListMentions: (handle) => supabaseBackend.listMentions(handle),
  async listMentions(handle) {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const safe = handle.replace(/[%_\\]/g, "");
    // ilike is a rough cut ("@ren" also finds "@renata"); mentionsHandle makes it exact
    const rows = must(
      await getSupabase()
        .from("messages")
        .select("*")
        .ilike("body", `%@${safe}%`)
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(100),
    ) as Message[];
    return rows.filter((m) => mentionsHandle(m.body, handle));
  },
  adminDigest: () => authedPost("/api/admin/digest"),
  async adminSignupTimes() {
    const rows = must(
      await getSupabase().from("profiles").select("created_at").order("created_at", { ascending: true }).limit(20000),
    ) as { created_at: string }[];
    return rows.map((r) => r.created_at);
  },
  reportBreaker(kind, excerpt, roomId) {
    void getSupabase().rpc("report_breaker", { p_kind: kind, p_excerpt: excerpt, p_room_id: roomId });
  },
  async requestRemoval(messageId, reason) {
    must(await getSupabase().rpc("request_removal", { p_message: messageId, p_reason: reason }));
  },

  connect(userId, h: RealtimeHandlers): RealtimeConnection {
    const sb = getSupabase();
    const channel: RealtimeChannel = sb.channel("pinout:board", {
      config: { presence: { key: userId }, broadcast: { self: false } },
    });

    const emitPresence = () => {
      const state = channel.presenceState<PresenceState>();
      const list = Object.values(state)
        .map((metas) => metas[metas.length - 1])
        .filter(Boolean) as PresenceState[];
      h.onPresence(list);
    };

    channel
      .on("presence", { event: "sync" }, emitPresence)
      .on("broadcast", { event: "evt" }, ({ payload }) => h.onBroadcast(payload as BroadcastEvent))
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (p) => {
        if (p.eventType !== "DELETE") h.onChange({ table: "messages", row: p.new as Message });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "reactions" }, (p) => {
        const deleted = p.eventType === "DELETE";
        h.onChange({ table: "reactions", row: (deleted ? p.old : p.new) as never, deleted });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, (p) => {
        const deleted = p.eventType === "DELETE";
        h.onChange({ table: "poll_votes", row: (deleted ? p.old : p.new) as never, deleted });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sprints" }, async (p) => {
        const s = await fetchSprint(sb, { id: (p.new as Sprint).id });
        if (s) h.onChange({ table: "sprints", row: s });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sprint_participants" }, async (p) => {
        const s = await fetchSprint(sb, { id: (p.new as { sprint_id: string }).sprint_id });
        if (s) h.onChange({ table: "sprints", row: s });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, (p) => {
        h.onChange({ table: "profiles", row: p.new as Profile });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "feedback_ratings" }, (p) => {
        const deleted = p.eventType === "DELETE";
        h.onChange({ table: "feedback_ratings", row: (deleted ? p.old : p.new) as never, deleted });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "feedback_notes" }, (p) => {
        const deleted = p.eventType === "DELETE";
        h.onChange({ table: "feedback_notes", row: (deleted ? p.old : p.new) as never, deleted });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "ideas" }, (p) => {
        if (p.eventType !== "DELETE") h.onChange({ table: "ideas", row: p.new as Idea });
      });

    let pending: PresenceState | null = null;
    let joined = false;
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        joined = true;
        if (pending) void channel.track(pending);
      }
    });

    return {
      track(state) {
        pending = state;
        if (joined) void channel.track(state);
      },
      send(event) {
        void channel.send({ type: "broadcast", event: "evt", payload: event });
      },
      close() {
        void sb.removeChannel(channel);
      },
    };
  },
};

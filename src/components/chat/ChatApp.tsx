"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { backend } from "@/lib/backend";
import type { RealtimeConnection } from "@/lib/backend/types";
import { bus } from "@/lib/bus";
import { parseInput, preflight } from "@/lib/commands";
import { COPY, DEFAULT_ROOM, formatPin, TYPING_LINES } from "@/lib/constants";
import { messageFor, toPinoutError } from "@/lib/errors";
import { playChime, playClick, playCreak } from "@/lib/sound";
import { withinHours } from "@/lib/time";
import type {
  Attachment,
  BroadcastEvent,
  ChangeEvent,
  FeedbackData,
  FeedbackNote,
  FeedbackRating,
  Message,
  PollVote,
  PresenceState,
  Profile,
  Reaction,
  Room,
  Sprint,
  Stamp,
} from "@/lib/types";
import { GoneShippingLogo } from "../GoneShippingLogo";
import { RoomIcon } from "../RoomIcons";
import { SoundToggle, ThemeToggle } from "../HeaderToggles";
import { CloseIcon, GearIcon, LogoutIcon, MenuIcon, UsersIcon } from "../Icons";
import { Avatar, useToast } from "../ui";
import { BoardContext, type BoardCtx } from "./BoardContext";
import { CheckInBar, SprintBar } from "./Bars";
import { Composer } from "./Composer";
import { MessageItem } from "./MessageItem";
import { FollowContext } from "./Follow";
import { SumUpModal, SumUpPill } from "./SumUp";
import { LaunchPassModal, OnboardingModal } from "./Onboarding";
import { headerArt } from "@/lib/image";
import { isHex, readableOn } from "@/lib/color";
import { GuideModal, readOrientation, saveOrientation, WelcomeModal } from "./Orientation";
import { Roster } from "./Roster";
import { PromptLibraryLink, RoomList, SponsorWidget, VoteBoxButton } from "./Sidebar";
import { isOpenStuck, NeedsHand, SolveModal } from "./Stuck";
import { readSeenTags, TaggedYou, writeSeenTags } from "./Tagged";
import { mentionsHandle } from "@/lib/mentions";
import { ReleaseNotesButton } from "./ReleaseNotes";
import { VoteBoxModal } from "./VoteBox";

interface LogItem {
  id: string;
  text: string;
  at: string;
}

const EMPTY_R: Reaction[] = [];
const EMPTY_V: PollVote[] = [];
const EMPTY_FR: FeedbackRating[] = [];
const EMPTY_FN: FeedbackNote[] = [];
const CHECKIN_KEY = "goneshipping-checkin-dismissed";

/** The orientation is for people who joined in the last week, not the regulars. */
const isNewPin = (p: Profile) => Date.now() - new Date(p.created_at).getTime() < 7 * 86_400_000;

function upsertMessage(list: Message[], m: Message) {
  const i = list.findIndex((x) => x.id === m.id);
  if (i >= 0) {
    const next = list.slice();
    next[i] = m;
    return next;
  }
  const next = [...list, m];
  if (list.length && list[list.length - 1].created_at > m.created_at) next.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return next;
}

export function ChatApp() {
  const router = useRouter();
  const toast = useToast();

  const [me, setMe] = useState<Profile | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [profiles, setProfiles] = useState<Map<string, Profile>>(new Map());
  const [roomId, setRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [logs, setLogs] = useState<LogItem[]>([]);
  // enter/leave notes: shown above the composer, fade out on their own
  const [notes, setNotes] = useState<LogItem[]>([]);
  const [reactions, setReactions] = useState<Map<string, Reaction[]>>(new Map());
  const [votes, setVotes] = useState<Map<string, PollVote[]>>(new Map());
  const [fbRatings, setFbRatings] = useState<Map<string, FeedbackRating[]>>(new Map());
  const [fbNotes, setFbNotes] = useState<Map<string, FeedbackNote[]>>(new Map());
  const [presence, setPresence] = useState<Map<string, PresenceState>>(new Map());
  const [typing, setTyping] = useState<Map<string, number>>(new Map());
  const [pulses, setPulses] = useState<Map<string, number>>(new Map());
  const [sprint, setSprint] = useState<Sprint | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [launchPass, setLaunchPass] = useState(false);
  const [voteBox, setVoteBox] = useState(false);
  const [following, setFollowing] = useState<Set<string>>(new Set());
  const [activity, setActivity] = useState({ posts: 0, people: 0 });
  const [sumOpen, setSumOpen] = useState(false);
  const [orient, setOrient] = useState<"none" | "welcome" | "guide">("none");
  const [prefill, setPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [checkinDismissedAt, setCheckinDismissedAt] = useState<number>(Date.now());
  const [typingLine] = useState(() => TYPING_LINES[Math.floor(Math.random() * TYPING_LINES.length)]);
  const [now, setNow] = useState(Date.now());
  const [stuck, setStuck] = useState<Message[]>([]);
  const [solveFor, setSolveFor] = useState<Message | null>(null);
  const pendingJump = useRef<Message | null>(null);
  const [tags, setTags] = useState<Message[]>([]);
  const [seenTags, setSeenTags] = useState<Set<string>>(new Set());
  const tagsRef = useRef<Message[]>([]);
  tagsRef.current = tags;

  const conn = useRef<RealtimeConnection | null>(null);
  const roomRef = useRef<string | null>(null);
  const meRef = useRef<Profile | null>(null);
  const profilesRef = useRef(profiles);
  const followingRef = useRef(following);
  followingRef.current = following;
  const roomsRef = useRef<Room[]>([]);
  const fbRatingsRef = useRef(fbRatings);
  const prevRooms = useRef<Map<string, string | null> | null>(null);
  const pendingLeave = useRef(new Map<string, number>());
  const myRecent = useRef<{ body: string; at: number }[]>([]);
  const lastTypingSent = useRef(0);
  const idle = useRef(false);
  const lastActive = useRef(Date.now());
  const feedRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const fuseClicks = useRef<number[]>([]);
  const refreshTimer = useRef<number | null>(null);
  const tabs = useRef<BroadcastChannel | null>(null);

  roomRef.current = roomId;
  meRef.current = me;
  profilesRef.current = profiles;
  roomsRef.current = rooms;
  fbRatingsRef.current = fbRatings;

  const addNote = useCallback((text: string) => {
    const id = crypto.randomUUID();
    setNotes((n) => [...n.slice(-2), { id, text, at: new Date().toISOString() }]);
    window.setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), 5200);
  }, []);

  const addLog = useCallback((text: string) => {
    setLogs((l) => [...l.slice(-40), { id: crypto.randomUUID(), text, at: new Date().toISOString() }]);
  }, []);

  const refreshProfiles = useCallback(() => {
    if (refreshTimer.current) return;
    refreshTimer.current = window.setTimeout(async () => {
      refreshTimer.current = null;
      const list = await backend.listProfiles();
      setProfiles((prev) => {
        const next = new Map(prev);
        list.forEach((p) => next.set(p.id, p));
        return next;
      });
    }, 400);
  }, []);

  /* ---------- boot ---------- */
  useEffect(() => {
    (async () => {
      const uid = await backend.getUserId();
      if (!uid) return router.replace("/");
      const [p, rs, ps] = await Promise.all([backend.getMyProfile(), backend.listRooms(), backend.listProfiles()]);
      if (!p) return router.replace("/");
      const map = new Map(ps.map((x) => [x.id, x]));
      map.set(p.id, p);
      setMe(p);
      setRooms(rs);
      setProfiles(map);
      let saved: string | null = null;
      try {
        saved = localStorage.getItem("goneshipping-room");
        setCheckinDismissedAt(Number(localStorage.getItem(CHECKIN_KEY) || 0));
      } catch {}
      setRoomId(rs.find((r) => r.id === saved)?.id ?? rs.find((r) => r.slug === DEFAULT_ROOM)?.id ?? rs[0]?.id ?? null);
      backend.listFollowing().then((ids) => setFollowing(new Set(ids))).catch(() => {});
    })();
  }, [router]);

  /* ---------- follows + Sum up ---------- */
  const activityTimer = useRef<number | null>(null);
  const refreshActivity = useCallback(() => {
    if (activityTimer.current) window.clearTimeout(activityTimer.current);
    activityTimer.current = window.setTimeout(() => {
      const ids = [...followingRef.current];
      if (!ids.length) return setActivity({ posts: 0, people: 0 });
      backend.followedActivity(ids).then(setActivity).catch(() => {});
    }, 400);
  }, []);
  useEffect(() => {
    refreshActivity();
    const t = window.setInterval(refreshActivity, 120_000);
    return () => window.clearInterval(t);
  }, [following, refreshActivity]);

  const toggleFollow = useCallback(
    async (userId: string) => {
      const on = !followingRef.current.has(userId);
      setFollowing((s) => {
        const n = new Set(s);
        if (on) n.add(userId);
        else n.delete(userId);
        return n;
      });
      try {
        await backend.setFollow(userId, on);
        if (on) playClick();
      } catch (e) {
        setFollowing((s) => {
          const n = new Set(s);
          if (on) n.delete(userId);
          else n.add(userId);
          return n;
        });
        toast(toPinoutError(e).message);
      }
    },
    [toast],
  );
  const followCtx = useMemo(() => (me ? { meId: me.id, following, toggle: toggleFollow } : null), [me, following, toggleFollow]);

  /* ---------- realtime ---------- */
  const onPresence = useCallback(
    (list: PresenceState[]) => {
      const meId = meRef.current?.id;
      const next = new Map(list.map((s) => [s.user_id, s]));
      setPresence(next);
      if (list.some((s) => !profilesRef.current.has(s.user_id))) refreshProfiles();

      const nextRooms = new Map(list.map((s) => [s.user_id, s.room_id]));
      const prev = prevRooms.current;
      prevRooms.current = nextRooms;
      if (!prev) return; // first snapshot is the baseline: nobody "enters"
      const mine = roomRef.current;
      const name = (id: string) => profilesRef.current.get(id)?.handle ?? "someone";

      for (const [uid, room] of nextRooms) {
        if (uid === meId) continue;
        const before = prev.get(uid);
        if (before === room) continue;
        if (room === mine) {
          const t = pendingLeave.current.get(uid);
          if (t) {
            // reconnect/reload: swallow the leave + enter pair
            window.clearTimeout(t);
            pendingLeave.current.delete(uid);
            continue;
          }
          addNote(`* ${name(uid)} has entered the room.`);
          playCreak();
        } else if (before !== undefined && before === mine) {
          addNote(`* ${name(uid)} has left the room.`);
          playCreak();
        }
      }
      for (const [uid, room] of prev) {
        if (uid === meId || nextRooms.has(uid) || room !== mine) continue;
        if (pendingLeave.current.has(uid)) continue;
        pendingLeave.current.set(
          uid,
          window.setTimeout(() => {
            pendingLeave.current.delete(uid);
            if (roomRef.current === room) {
              addNote(`* ${name(uid)} has left the room.`);
              playCreak();
            }
          }, 5000),
        );
      }
    },
    [addNote, refreshProfiles],
  );

  const onBroadcast = useCallback((e: BroadcastEvent) => {
    if (e.type !== "typing" || e.user_id === meRef.current?.id) return;
    const t = Date.now();
    setPulses((m) => new Map(m).set(e.room_id, t));
    window.setTimeout(() => setPulses((m) => (m.get(e.room_id) === t ? (((m = new Map(m)), m.delete(e.room_id)), m) : m)), 950);
    if (e.room_id === roomRef.current) setTyping((m) => new Map(m).set(e.user_id, t));
  }, []);

  const onChange = useCallback(
    (e: ChangeEvent) => {
      switch (e.table) {
        case "messages": {
          const mine = meRef.current;
          if (mine?.handle && e.row.user_id !== mine.id) {
            const was = tagsRef.current.some((x) => x.id === e.row.id);
            const isTag = !e.row.deleted_at && mentionsHandle(e.row.body, mine.handle);
            if (isTag || was) {
              const next = tagsRef.current.filter((x) => x.id !== e.row.id);
              tagsRef.current = isTag ? [e.row, ...next] : next;
              setTags(tagsRef.current);
            }
            if (isTag && !was) {
              playChime();
              const who = profilesRef.current.get(e.row.user_id)?.handle ?? "Someone";
              const room = roomsRef.current.find((r) => r.id === e.row.room_id)?.slug ?? "a room";
              toast(`@${who} tagged you in #${room}. It's waiting in Tagged you.`);
            }
          }
          setStuck((list) => {
            const rest = list.filter((x) => x.id !== e.row.id);
            if (!isOpenStuck(e.row)) return rest.length === list.length ? list : rest;
            return [e.row, ...rest].sort((a, b) => (b.stuck_at ?? "").localeCompare(a.stuck_at ?? ""));
          });
          if (!profilesRef.current.has(e.row.user_id)) refreshProfiles();
          if (followingRef.current.has(e.row.user_id)) refreshActivity();
          if (e.row.room_id === roomRef.current) {
            setMessages((list) => (list ? upsertMessage(list, e.row) : list));
            setTyping((m) => {
              if (!m.has(e.row.user_id)) return m;
              const n = new Map(m);
              n.delete(e.row.user_id);
              return n;
            });
          }
          break;
        }
        case "reactions":
          setReactions((prev) => {
            const r = e.row;
            const list = prev.get(r.message_id) ?? EMPTY_R;
            const exists = list.some((x) => x.user_id === r.user_id && x.stamp === r.stamp);
            if (e.deleted ? !exists : exists) return prev;
            const nextList = e.deleted ? list.filter((x) => !(x.user_id === r.user_id && x.stamp === r.stamp)) : [...list, r];
            return new Map(prev).set(r.message_id, nextList);
          });
          break;
        case "poll_votes":
          setVotes((prev) => {
            const v = e.row;
            const list = (prev.get(v.message_id) ?? EMPTY_V).filter((x) => x.user_id !== v.user_id);
            return new Map(prev).set(v.message_id, e.deleted ? list : [...list, v]);
          });
          break;
        case "sprints":
          if (e.row.room_id === roomRef.current) setSprint(e.row);
          break;
        case "profiles":
          setProfiles((prev) => new Map(prev).set(e.row.id, e.row));
          if (e.row.id === meRef.current?.id) setMe(e.row);
          bus.emit("profile", e.row);
          break;
        case "feedback_ratings":
          setFbRatings((prev) => {
            const r = e.row;
            const list = (prev.get(r.message_id) ?? EMPTY_FR).filter((x) => x.user_id !== r.user_id);
            return new Map(prev).set(r.message_id, e.deleted ? list : [...list, r]);
          });
          break;
        case "feedback_notes":
          setFbNotes((prev) => {
            const n = e.row;
            const list = prev.get(n.message_id) ?? EMPTY_FN;
            if (e.deleted) return new Map(prev).set(n.message_id, list.filter((x) => x.id !== n.id));
            if (list.some((x) => x.id === n.id)) return prev;
            return new Map(prev).set(n.message_id, [...list, n]);
          });
          break;
        case "ideas":
          bus.emit("ideas", e.row);
          break;
      }
    },
    [refreshProfiles, refreshActivity, toast],
  );

  const onboarded = Boolean(me?.handle);
  const chatBg = headerArt(me?.chat_bg_url);
  const chatAccent = isHex(me?.chat_accent) ? me!.chat_accent! : null;
  useEffect(() => {
    if (!me || !onboarded || launchPass) return;
    if (isNewPin(me) && !readOrientation(me.id).welcomed) setOrient((o) => (o === "none" ? "welcome" : o));
  }, [me, onboarded, launchPass]);
  useEffect(() => {
    if (!onboarded || !meRef.current) return;
    const c = backend.connect(meRef.current.id, { onPresence, onBroadcast, onChange });
    conn.current = c;
    if (roomRef.current) c.track({ user_id: meRef.current.id, room_id: roomRef.current, idle: false });
    return () => {
      c.close();
      conn.current = null;
      prevRooms.current = null;
    };
  }, [onboarded, onPresence, onBroadcast, onChange]);

  /* ---------- "Tagged you": load the last 7 days, then realtime keeps it fresh ---------- */
  useEffect(() => {
    const uid = me?.id;
    const handle = me?.handle;
    if (!uid || !handle) return;
    setSeenTags(readSeenTags(uid));
    let alive = true;
    backend
      .listMentions(handle)
      .then((list) => {
        if (!alive) return;
        const fresh = list.filter((m) => m.user_id !== uid);
        // keep anything realtime already caught while this was loading
        const extra = tagsRef.current.filter((x) => !fresh.some((m) => m.id === x.id));
        tagsRef.current = [...extra, ...fresh];
        setTags(tagsRef.current);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [me?.id, me?.handle]);

  const unreadTags = useMemo(() => tags.filter((m) => !seenTags.has(m.id)).length, [tags, seenTags]);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = unreadTags ? `(${unreadTags}) ${base}` : base;
  }, [unreadTags]);

  const markTagsSeen = useCallback((ids: string[]) => {
    const uid = meRef.current?.id;
    if (!uid) return;
    setSeenTags((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      writeSeenTags(uid, next);
      return next;
    });
  }, []);

  /* ---------- single-room lock across this user's tabs ---------- */
  useEffect(() => {
    if (!me?.id || typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(`goneshipping-tabs-${me.id}`);
    ch.onmessage = (e) => {
      const target = (e.data as { room?: string }).room;
      if (target && target !== roomRef.current) setRoomId(target);
    };
    tabs.current = ch;
    return () => ch.close();
  }, [me?.id]);

  const switchRoom = useCallback((id: string) => {
    if (id === roomRef.current) return;
    setRoomId(id);
    setDrawer(null);
    try {
      localStorage.setItem("goneshipping-room", id);
    } catch {}
    tabs.current?.postMessage({ room: id });
  }, []);

  /* ---------- room load ---------- */
  useEffect(() => {
    if (!roomId || !me) return;
    let alive = true;
    setMessages(null);
    setReplyTo(null);
    setTyping(new Map());
    setSprint(null);
    stick.current = true;
    if (me.handle) {
      setLogs([]);
      setNotes([]);
      addNote(`* ${me.handle} has entered the room.`);
      conn.current?.track({ user_id: me.id, room_id: roomId, idle: idle.current });
    }
    (async () => {
      const [msgs, sp] = await Promise.all([backend.listMessages(roomId), backend.getActiveSprint(roomId)]);
      if (!alive) return;
      const ids = msgs.map((m) => m.id);
      const pollIds = msgs.filter((m) => m.kind === "poll").map((m) => m.id);
      const fbIds = msgs.filter((m) => m.kind === "feedback").map((m) => m.id);
      const [rs, vs, frs, fns] = await Promise.all([
        backend.listReactions(ids),
        backend.listPollVotes(pollIds),
        backend.listFeedbackRatings(fbIds),
        backend.listFeedbackNotes(fbIds),
      ]);
      if (!alive) return;
      const rmap = new Map<string, Reaction[]>();
      rs.forEach((r) => rmap.set(r.message_id, [...(rmap.get(r.message_id) ?? []), r]));
      const vmap = new Map<string, PollVote[]>();
      vs.forEach((v) => vmap.set(v.message_id, [...(vmap.get(v.message_id) ?? []), v]));
      const frmap = new Map<string, FeedbackRating[]>();
      frs.forEach((r) => frmap.set(r.message_id, [...(frmap.get(r.message_id) ?? []), r]));
      const fnmap = new Map<string, FeedbackNote[]>();
      [...fns]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .forEach((n) => fnmap.set(n.message_id, [...(fnmap.get(n.message_id) ?? []), n]));
      setReactions(rmap);
      setVotes(vmap);
      setFbRatings(frmap);
      setFbNotes(fnmap);
      setSprint(sp);
      // arriving from "Needs a hand": make sure the post is on screen, then jump to it
      const target = pendingJump.current;
      pendingJump.current = null;
      setMessages(target && target.room_id === roomId ? upsertMessage(msgs, target) : msgs);
      if (target && target.room_id === roomId) window.setTimeout(() => jumpRef.current(target.id), 250);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, me?.id, me?.handle]);

  /* ---------- idle detection (15 min) ---------- */
  useEffect(() => {
    const bump = () => {
      lastActive.current = Date.now();
      if (idle.current) {
        idle.current = false;
        if (meRef.current && roomRef.current) conn.current?.track({ user_id: meRef.current.id, room_id: roomRef.current, idle: false });
      }
    };
    const evs = ["pointermove", "keydown", "pointerdown", "focus"] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = window.setInterval(() => {
      const isIdle = Date.now() - lastActive.current > 15 * 60_000;
      if (isIdle !== idle.current) {
        idle.current = isIdle;
        if (meRef.current && roomRef.current) conn.current?.track({ user_id: meRef.current.id, room_id: roomRef.current, idle: isIdle });
      }
    }, 30_000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(t);
    };
  }, []);

  /* ---------- typing expiry tick ---------- */
  useEffect(() => {
    if (!typing.size) return;
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      setTyping((m) => {
        const next = new Map([...m].filter(([, ts]) => n - ts < 4000));
        return next.size === m.size ? m : next;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [typing.size]);

  /* ---------- scroll ---------- */
  const feedItems = useMemo(() => {
    type Item = { type: "msg"; m: Message } | { type: "log"; l: LogItem };
    const items: Item[] = [
      ...(messages ?? []).map((m) => ({ type: "msg" as const, m })),
      ...logs.map((l) => ({ type: "log" as const, l })),
    ];
    return items.sort((a, b) => (a.type === "msg" ? a.m.created_at : a.l.at).localeCompare(b.type === "msg" ? b.m.created_at : b.l.at));
  }, [messages, logs]);

  useLayoutEffect(() => {
    const el = feedRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [feedItems, typing.size]);

  const onScroll = () => {
    const el = feedRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  /* ---------- actions ---------- */
  const blowFuse = useCallback(() => {
    document.body.classList.remove("crt");
    void document.body.offsetWidth;
    document.body.classList.add("crt");
    window.setTimeout(() => document.body.classList.remove("crt"), 1050);
    addLog(COPY.fuse);
  }, [addLog]);

  const onLogoClick = () => {
    const t = Date.now();
    fuseClicks.current = [...fuseClicks.current.filter((x) => t - x < 2500), t];
    if (fuseClicks.current.length >= 5) {
      fuseClicks.current = [];
      blowFuse();
    }
  };

  const sendTyping = useCallback(() => {
    const t = Date.now();
    if (t - lastTypingSent.current < 2500 || !meRef.current || !roomRef.current) return;
    lastTypingSent.current = t;
    conn.current?.send({ type: "typing", user_id: meRef.current.id, room_id: roomRef.current });
    setPulses((m) => new Map(m).set(roomRef.current!, t));
  }, []);

  const send = useCallback(
    async (text: string, att: Attachment | null): Promise<boolean> => {
      const room = roomRef.current;
      if (!room) return false;
      const parsed = parseInput(text);
      if (parsed.type === "error") {
        toast(parsed.error);
        return false;
      }
      if (parsed.type === "zap") {
        blowFuse();
        return true;
      }
      if (parsed.type === "note") {
        // admin notebook: never posted, lands on the dashboard
        if (!meRef.current?.is_admin) {
          toast(messageFor("admin_only"));
          return false;
        }
        try {
          await backend.adminAddNote(parsed.body, room);
          toast("Noted. It's on your dashboard.");
          playClick();
          return true;
        } catch (e) {
          toast(toPinoutError(e).message);
          return false;
        }
      }
      if (parsed.type === "sprint") {
        try {
          setSprint(await backend.startSprint(room, parsed.minutes));
          playClick();
          return true;
        } catch (e) {
          toast(toPinoutError(e).message);
          return false;
        }
      }
      const roomMode = roomsRef.current.find((r) => r.id === room)?.mode ?? "chat";
      if (roomMode === "announce" && !meRef.current?.is_admin) {
        toast("Only admins post in #announcements.");
        return false;
      }
      if (roomMode === "feedback" && parsed.kind !== "feedback") {
        toast(messageFor("cards_only"));
        return false;
      }
      if (parsed.kind === "feedback" && roomMode !== "feedback") {
        toast(messageFor("wrong_room"));
        return false;
      }
      if (parsed.kind !== "feedback") {
        const blocked = preflight(parsed.body, myRecent.current);
        if (blocked) {
          backend.reportBreaker(blocked, parsed.body, room);
          toast(messageFor(blocked));
          return false;
        }
      }
      let data = parsed.data;
      if (parsed.kind === "feedback" && data && "url" in data) {
        // pull the link's title, summary and social share image into the card
        const url = data.url;
        const pv = await Promise.race([
          backend.getLinkPreview(url).catch(() => null),
          new Promise<null>((r) => window.setTimeout(() => r(null), 6000)),
        ]);
        const fd: FeedbackData = { url };
        if (pv?.domain) fd.domain = pv.domain;
        if (pv?.title) fd.title = pv.title;
        if (pv?.description) fd.description = pv.description;
        if (pv?.image) fd.image = pv.image;
        data = fd;
      }
      try {
        const msg = await backend.postMessage({
          roomId: room,
          kind: parsed.kind,
          body: parsed.body,
          data,
          replyTo: replyTo?.id ?? null,
          attachmentId: att?.id ?? null,
        });
        myRecent.current = [...myRecent.current.slice(-19), { body: msg.body, at: Date.now() }];
        stick.current = true;
        setMessages((list) => (list ? upsertMessage(list, msg) : list));
        setReplyTo(null);
        playClick();
        // /prompt cards go to the library after the server-side safety check
        if (msg.kind === "prompt") {
          backend
            .submitToLibrary([msg.id])
            .then((r) => toast(r[0]?.status === "live" ? "Added to the prompt library." : "Held for a quick review before it hits the library."))
            .catch(() => {});
        }
        // first message from a new pin: show the room guide + crew code
        const meNow = meRef.current;
        if (meNow && isNewPin(meNow) && !readOrientation(meNow.id).guided) window.setTimeout(() => setOrient("guide"), 1200);
        return true;
      } catch (e) {
        toast(toPinoutError(e).message);
        return false;
      }
    },
    [replyTo, toast, blowFuse],
  );

  const rateFeedback = useCallback(
    async (m: Message, stars: number) => {
      const uid = meRef.current?.id;
      if (!uid || m.user_id === uid) return;
      const prevStars = fbRatingsRef.current.get(m.id)?.find((r) => r.user_id === uid)?.stars ?? null;
      onChange({ table: "feedback_ratings", row: { message_id: m.id, user_id: uid, stars } });
      playClick();
      try {
        await backend.rateFeedback(m.id, stars);
      } catch (e) {
        onChange({
          table: "feedback_ratings",
          row: { message_id: m.id, user_id: uid, stars: prevStars ?? stars },
          deleted: prevStars === null,
        });
        toast(toPinoutError(e).message);
      }
    },
    [onChange, toast],
  );

  const noteFeedback = useCallback(
    async (m: Message, body: string) => {
      try {
        const note = await backend.postFeedbackNote(m.id, body);
        onChange({ table: "feedback_notes", row: note });
        playClick();
        return true;
      } catch (e) {
        toast(toPinoutError(e).message);
        return false;
      }
    },
    [onChange, toast],
  );

  const upload = useCallback(
    async (f: File) => {
      try {
        return await backend.uploadAttachment(f);
      } catch (e) {
        toast(toPinoutError(e).message);
        return null;
      }
    },
    [toast],
  );

  const react = useCallback(
    async (m: Message, s: Stamp, on: boolean) => {
      const uid = meRef.current?.id;
      if (!uid) return;
      onChange({ table: "reactions", row: { message_id: m.id, user_id: uid, stamp: s }, deleted: !on });
      playClick();
      try {
        await backend.toggleReaction(m.id, s, on);
      } catch (e) {
        onChange({ table: "reactions", row: { message_id: m.id, user_id: uid, stamp: s }, deleted: on });
        toast(toPinoutError(e).message);
      }
    },
    [onChange, toast],
  );

  const jump = useCallback((id: string) => {
    const el = document.getElementById(`m-${id}`);
    if (!el) return;
    stick.current = false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlashId(id);
    window.setTimeout(() => setFlashId((x) => (x === id ? null : x)), 1200);
  }, []);
  const jumpRef = useRef(jump);
  jumpRef.current = jump;

  /* ---------- I'm stuck ---------- */
  useEffect(() => {
    if (!me?.id) return;
    backend
      .listStuck()
      .then((list) => {
        setStuck(list);
        // gentle nudge, once a day: your own flag has been open 3+ days
        const old = list.find((m) => m.user_id === me.id && Date.now() - new Date(m.stuck_at!).getTime() > 3 * 86_400_000);
        const key = "goneshipping-stuck-nudge";
        let last = 0;
        try {
          last = Number(localStorage.getItem(key) || 0);
        } catch {}
        if (old && Date.now() - last > 86_400_000) {
          toast("Still stuck? If it's sorted, tap Solved? on your post and thank whoever helped.");
          try {
            localStorage.setItem(key, String(Date.now()));
          } catch {}
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  const flagStuck = useCallback(
    async (m: Message) => {
      try {
        onChange({ table: "messages", row: await backend.flagStuck(m.id) });
        toast("Flagged. It's in Needs a hand until you mark it solved.");
      } catch (e) {
        toast(toPinoutError(e).message);
      }
    },
    [onChange, toast],
  );

  const openStuck = useCallback(
    (m: Message) => {
      setDrawer(null);
      if (m.room_id === roomRef.current) {
        setMessages((list) => (list ? upsertMessage(list, m) : list));
        window.setTimeout(() => jumpRef.current(m.id), 60);
      } else {
        pendingJump.current = m;
        switchRoom(m.room_id);
      }
    },
    [switchRoom],
  );

  const solveStuck = useCallback(
    async (ids: string[]) => {
      if (!solveFor) return;
      try {
        onChange({ table: "messages", row: await backend.solveStuck(solveFor.id, ids) });
        setSolveFor(null);
        playChime();
        toast("Unstuck. The thanks are on their profiles.");
      } catch (e) {
        toast(toPinoutError(e).message);
      }
    },
    [solveFor, onChange, toast],
  );

  const withdrawStuck = useCallback(async () => {
    if (!solveFor) return;
    try {
      onChange({ table: "messages", row: await backend.unflagStuck(solveFor.id) });
      setSolveFor(null);
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  }, [solveFor, onChange, toast]);

  const del = useCallback(
    async (m: Message) => {
      const own = m.user_id === meRef.current?.id;
      if (!window.confirm(own ? "Delete your message?" : "Delete this message for everyone?")) return;
      try {
        await backend.deleteMessage(m.id);
        const data = (own ? { self_deleted: true } : {}) as Message["data"];
        setMessages((list) => list?.map((x) => (x.id === m.id ? { ...x, deleted_at: new Date().toISOString(), body: "", attachment: null, data } : x)) ?? null);
      } catch (e) {
        toast(toPinoutError(e).message);
      }
    },
    [toast],
  );

  const ban = useCallback(
    async (userId: string) => {
      const who = profilesRef.current.get(userId)?.handle ?? "this user";
      if (!window.confirm(`Ban ${who}? They won't be able to post.`)) return;
      try {
        await backend.adminBanUser(userId, true);
        toast(`${who} is unplugged.`);
      } catch (e) {
        toast(toPinoutError(e).message);
      }
    },
    [toast],
  );

  const onSprintDone = useCallback(() => {
    addLog(COPY.sprintDone);
    playChime();
    window.setTimeout(() => setSprint(null), 50);
  }, [addLog]);

  const joinSprint = useCallback(async () => {
    if (!sprint || !me) return;
    setSprint({ ...sprint, participants: [...new Set([...sprint.participants, me.id])] });
    playClick();
    try {
      await backend.joinSprint(sprint.id);
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  }, [sprint, me, toast]);

  const submitCheckin = async (note: string) => {
    try {
      const p = await backend.updateMyProfile({ wiring_note: note, wiring_note_at: new Date().toISOString() });
      setMe(p);
      setProfiles((prev) => new Map(prev).set(p.id, p));
    } catch (e) {
      toast(toPinoutError(e).message);
    }
  };
  const dismissCheckin = () => {
    const t = Date.now();
    setCheckinDismissedAt(t);
    try {
      localStorage.setItem(CHECKIN_KEY, String(t));
    } catch {}
  };

  /* ---------- derived ---------- */
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    presence.forEach((p) => p.room_id && c.set(p.room_id, (c.get(p.room_id) ?? 0) + 1));
    return c;
  }, [presence]);

  const room = rooms.find((r) => r.id === roomId);
  const msgById = useMemo(() => new Map((messages ?? []).map((m) => [m.id, m])), [messages]);

  const ctx: BoardCtx | null = useMemo(
    () => (me && roomId ? { me, profiles, presence, rooms, roomId } : null),
    [me, profiles, presence, rooms, roomId],
  );

  /* ---------- render ---------- */
  if (!me || !ctx || !room) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <span className="mono text-[11px] text-ink-3">powering up the board...</span>
      </div>
    );
  }

  if (me.banned_at) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
        <GoneShippingLogo variant="navbar" size={28} />
        <p className="mono text-[12px] text-ink-2">{COPY.banned}</p>
      </div>
    );
  }

  const showCheckin =
    room.slug === DEFAULT_ROOM && onboarded && !withinHours(me.wiring_note_at, 24) && Date.now() - checkinDismissedAt > 24 * 3600_000;
  const typers = [...typing.keys()].map((id) => profiles.get(id)?.handle).filter(Boolean) as string[];

  const left = (
    <div className="flex flex-col gap-3.5 p-3">
      <RoomList rooms={rooms} roomId={room.id} counts={counts} pulses={pulses} onJoin={switchRoom} />
      <TaggedYou
        items={tags}
        seen={seenTags}
        profiles={profiles}
        rooms={rooms}
        onOpen={(m) => {
          markTagsSeen([m.id]);
          openStuck(m);
        }}
        onMarkAll={() => markTagsSeen(tags.map((m) => m.id))}
      />
      <NeedsHand items={stuck} profiles={profiles} rooms={rooms} meId={me.id} onOpen={openStuck} />
      <VoteBoxButton
        refreshKey={voteBox}
        onOpen={() => {
          setDrawer(null);
          setVoteBox(true);
        }}
      />
      <PromptLibraryLink />
    </div>
  );

  // members first; Recommended sits at the bottom of the right column
  const right = (fill: boolean) => (
    <div className={`flex flex-col gap-5 ${fill ? "min-h-full" : ""}`}>
      <Roster />
      <div className="mt-auto pt-2">
        <SponsorWidget />
      </div>
    </div>
  );

  return (
    <BoardContext.Provider value={ctx}>
     <FollowContext.Provider value={followCtx}>
      <div
        className={`flex h-dvh flex-col ${chatAccent ? "has-chat-accent" : ""}`}
        style={{
          background: "var(--shell)",
          ...(chatAccent
            ? { ["--signal" as string]: chatAccent, ["--chat-accent" as string]: chatAccent, ["--on-accent" as string]: readableOn(chatAccent) }
            : {}),
        }}
      >
        {/* header */}
        <header className="flex h-[52px] flex-none items-center gap-2 px-3 sm:px-4">
          <button className="icon-btn relative lg:hidden" onClick={() => setDrawer("left")} aria-label={unreadTags ? `Rooms, ${unreadTags} unread tags` : "Rooms"}>
            <MenuIcon />
            {unreadTags > 0 && <span className="release-dot absolute right-1 top-1" aria-hidden="true" />}
          </button>
          <button type="button" onClick={onLogoClick} aria-label="Gone Shipping" className="select-none">
            {/* phones get just the mark, so Log out and your avatar fit on one line */}
            <span className="hidden sm:inline">
              <GoneShippingLogo variant="navbar" size={26} />
            </span>
            <span className="sm:hidden">
              <GoneShippingLogo variant="favicon" size={30} />
            </span>
          </button>
          {backend.mode === "demo" && (
            <span className="mono ml-1 hidden rounded border px-1.5 text-[9.5px] leading-[16px] text-ink-3 sm:inline" style={{ borderColor: "var(--line)" }} title="Running on a local demo board until the database is connected">
              DEMO
            </span>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <SoundToggle />
            <span className="mx-1">
              <ThemeToggle />
            </span>
            <button className="icon-btn lg:hidden" onClick={() => setDrawer("right")} aria-label="Who's here">
              <UsersIcon />
            </button>
            {me.is_admin && (
              <Link href="/admin" className="text-link mono hidden px-1.5 text-[10.5px] sm:inline">
                admin
              </Link>
            )}
            <ReleaseNotesButton />
            <Link href="/settings" className="icon-btn" aria-label="Profile settings" data-tip="Settings">
              <GearIcon />
            </Link>
            <button
              type="button"
              className="logout-btn"
              aria-label="Log out"
              onClick={async () => {
                await backend.signOut();
                router.replace("/");
              }}
            >
              <LogoutIcon size={15} />
              <span className="hidden sm:inline">Log out</span>
            </button>
            <Link href={`/u/${me.handle ?? ""}`} className="ml-1 flex items-center gap-2 rounded-full" aria-label="Your profile">
              <Avatar profile={me} size={26} />
              <span className="mono hidden text-[10.5px] text-ink-3 md:inline">{formatPin(me.pin)}</span>
            </Link>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="scroll-quiet hidden w-[248px] flex-none overflow-y-auto lg:block">
            {left}
          </aside>

          {/* chat */}
          <main
            className={`relative flex min-w-0 flex-1 flex-col overflow-hidden border-t lg:rounded-t-[14px] lg:border-x ${chatBg ? "has-chatbg" : ""}`}
            style={{ background: "var(--chat-bg)", borderColor: "var(--line-strong)", boxShadow: "var(--panel-shadow)" }}
          >
            {chatBg && <div className="chat-bgimg" style={{ ["--cbg" as string]: chatBg }} aria-hidden="true" />}
            <div className="flex h-[48px] flex-none items-center gap-3 border-b px-4 sm:px-5" style={{ borderColor: "var(--line)", background: "var(--chat-head)" }}>
              <span className="text-[var(--gold)]">
                <RoomIcon slug={room.slug} size={18} />
              </span>
              <h1 className="-ml-1 text-[15px]">
                {room.slug}
              </h1>
              <span className="hidden truncate text-[12.5px] text-ink-3 md:inline">{room.description}</span>
              <span className="ml-auto" />
              {following.size > 0 && <SumUpPill posts={activity.posts} people={activity.people} onClick={() => setSumOpen(true)} />}
              <span className="mono flex items-center gap-1.5 text-[10.5px] text-ink-3">
                <span className="led" data-on={(counts.get(room.id) ?? 0) > 0} />
                {counts.get(room.id) ?? 0}
              </span>
            </div>

            {sprint && <SprintBar sprint={sprint} meId={me.id} profiles={profiles} onJoin={joinSprint} onComplete={onSprintDone} />}
            {showCheckin && <CheckInBar onSubmit={submitCheckin} onDismiss={dismissCheckin} />}

            <div ref={feedRef} onScroll={onScroll} className="feed-glass scroll-quiet min-h-0 flex-1 overflow-y-auto pb-8 pt-4">
              {messages === null ? (
                <div className="space-y-4 px-5">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex gap-3">
                      <div className="skeleton h-[30px] w-[30px] rounded-full" />
                      <div className="flex-1 space-y-1.5">
                        <div className="skeleton h-3 w-24" />
                        <div className="skeleton h-3" style={{ width: `${60 - i * 12}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {messages.length === 0 && (
                    <div className="mx-auto max-w-[360px] px-6 py-16 text-center">
                      <div className="mx-auto mb-4 w-fit opacity-60">
                        <GoneShippingLogo variant="favicon" size={28} />
                      </div>
                      <p className="text-[13.5px] text-ink-3">
                        {room.mode === "feedback" ? "No cards yet. Type /feedback and your link to put the first one up." : COPY.emptyRoom}
                      </p>
                    </div>
                  )}
                  {feedItems.map((it, i) => {
                    if (it.type === "log")
                      return (
                        <div key={it.l.id} className="syslog">
                          {it.l.text}
                        </div>
                      );
                    const m = it.m;
                    const prev = feedItems[i - 1];
                    const compact =
                      prev?.type === "msg" &&
                      prev.m.user_id === m.user_id &&
                      !prev.m.deleted_at &&
                      new Date(m.created_at).getTime() - new Date(prev.m.created_at).getTime() < 5 * 60_000;
                    const target = m.reply_to ? msgById.get(m.reply_to) ?? null : null;
                    // send bump: a quick double-send lands harder against the one above
                    const bump: "soft" | "hard" =
                      compact && prev?.type === "msg" &&
                      new Date(m.created_at).getTime() - new Date(prev.m.created_at).getTime() < 2500
                        ? "hard"
                        : "soft";
                    const next = feedItems[i + 1];
                    const hitBy = next?.type === "msg" ? next.m : undefined;
                    return (
                      <Fragment key={m.id}>
                        <div className={compact ? "mt-0.5" : "mt-3"}>
                          <MessageItem
                            message={m}
                            author={profiles.get(m.user_id)}
                            replyTarget={target}
                            replyAuthor={target ? profiles.get(target.user_id) : undefined}
                            reactions={reactions.get(m.id) ?? EMPTY_R}
                            votes={votes.get(m.id) ?? EMPTY_V}
                            fbRatings={fbRatings.get(m.id) ?? EMPTY_FR}
                            fbNotes={fbNotes.get(m.id) ?? EMPTY_FN}
                            onRate={rateFeedback}
                            onNote={noteFeedback}
                            meId={me.id}
                            isAdmin={me.is_admin}
                            compact={compact}
                            bump={bump}
                            hitById={hitBy?.id}
                            hitByAt={hitBy?.created_at}
                            hitHard={
                              hitBy
                                ? hitBy.user_id === m.user_id &&
                                  new Date(hitBy.created_at).getTime() - new Date(m.created_at).getTime() < 2500
                                : false
                            }
                            flash={flashId === m.id}
                            tagged={m.user_id !== me.id && mentionsHandle(m.body, me.handle)}
                            onReply={(target: Message) => {
                              setReplyTo(target);
                              if (tagsRef.current.some((x) => x.id === target.id)) markTagsSeen([target.id]);
                            }}
                            canReply={room.mode !== "announce" || me.is_admin}
                            onReact={react}
                            onJump={jump}
                            onDelete={del}
                            onBan={ban}
                            canStuck={room.mode === "chat"}
                            unstuckBy={m.unstuck_by?.map((id) => profiles.get(id)?.handle ?? "someone").join(", ")}
                            onStuck={flagStuck}
                            onSolve={setSolveFor}
                          />
                        </div>
                      </Fragment>
                    );
                  })}
                </>
              )}
            </div>

            <div className="relative flex-none">
              <div className="pointer-events-none absolute bottom-full left-0 right-0 flex flex-col items-start gap-1 px-4 pb-1.5 sm:px-5" aria-live="polite">
                {notes.map((n) => (
                  <span key={n.id} className="presence-note">
                    {n.text}
                  </span>
                ))}
              </div>
            <div className="typing-line mono h-5 px-5 text-[11px]" aria-live="polite">
              {typers.length > 0 && (
                <span className="inline-flex items-center gap-1.5" data-now={now}>
                  <span className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span>
                    <span className="font-bold">{typers.length > 1 ? `${typers[0]} +${typers.length - 1}` : typers[0]}</span>
                    {typingLine.split("{name}")[1]}
                  </span>
                </span>
              )}
            </div>
            </div>

            <Composer
              disabled={!onboarded}
              replyTo={replyTo}
              replyAuthor={replyTo ? profiles.get(replyTo.user_id) : undefined}
              onCancelReply={() => setReplyTo(null)}
              onSend={send}
              onUpload={upload}
              onTyping={sendTyping}
              mode={room.mode ?? "chat"}
              isAdmin={me.is_admin}
              prefill={prefill}
              readOnlyNote={room.mode === "announce" && !me.is_admin ? "Only the Gone Shipping crew posts here. Stamp away, and chat about it in #lounge." : null}
            />
          </main>

          <aside className="scroll-quiet hidden w-[236px] flex-none overflow-y-auto p-3 lg:block">
            {right(true)}
          </aside>
        </div>

        {/* mobile drawers */}
        {drawer && (
          <>
            <div className="scrim lg:hidden" onClick={() => setDrawer(null)} />
            <div
              className={`fixed inset-y-0 z-[61] w-[280px] max-w-[85vw] overflow-y-auto border-line bg-[var(--shell)] lg:hidden ${drawer === "left" ? "left-0 border-r" : "right-0 border-l p-3"}`}
              style={{ borderColor: "var(--line)", animation: "fade-in .15s ease" }}
            >
              <div className="flex justify-end p-2">
                <button className="icon-btn" onClick={() => setDrawer(null)} aria-label="Close">
                  <CloseIcon />
                </button>
              </div>
              {drawer === "left" ? left : right(false)}
            </div>
          </>
        )}

        {!onboarded && (
          <OnboardingModal
            me={me}
            onDone={(p) => {
              setMe(p);
              setProfiles((prev) => new Map(prev).set(p.id, p));
              setLaunchPass(true);
            }}
          />
        )}
        {launchPass && <LaunchPassModal me={me} onClose={() => setLaunchPass(false)} />}
        {orient === "welcome" && !launchPass && (
          <WelcomeModal
            handle={me.handle}
            onSkip={() => {
              saveOrientation(me.id, { welcomed: true });
              setOrient("none");
            }}
            onIntroduce={() => {
              saveOrientation(me.id, { welcomed: true });
              setOrient("none");
              const lounge = rooms.find((r) => r.slug === DEFAULT_ROOM);
              if (lounge) switchRoom(lounge.id);
              setPrefill({ text: `Hey all! I'm ${me.handle ?? "new here"} and I'm building `, nonce: Date.now() });
            }}
          />
        )}
        {orient === "guide" && (
          <GuideModal
            rooms={rooms}
            onDone={() => {
              saveOrientation(me.id, { welcomed: true, guided: true });
              setOrient("none");
            }}
          />
        )}
        <SumUpModal open={sumOpen} onClose={() => setSumOpen(false)} profiles={profiles} />
        {solveFor && (
          <SolveModal
            message={solveFor}
            messages={messages ?? []}
            profiles={profiles}
            meId={me.id}
            onSolve={solveStuck}
            onWithdraw={withdrawStuck}
            onClose={() => setSolveFor(null)}
          />
        )}
        {voteBox && <VoteBoxModal meId={me.id} isAdmin={me.is_admin} onClose={() => setVoteBox(false)} />}
      </div>
     </FollowContext.Provider>
    </BoardContext.Provider>
  );
}

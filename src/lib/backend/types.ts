import type {
  Attachment,
  FeedbackNote,
  FeedbackRating,
  BroadcastEvent,
  ChangeEvent,
  Idea,
  LinkPreview,
  Message,
  MessageKind,
  PollData,
  FeedbackData,
  StudioData,
  PollVote,
  PresenceState,
  Profile,
  ProfileStats,
  Reaction,
  Room,
  Sponsor,
  SponsorInquiry,
  Sprint,
  Stamp,
  AdminDigest,
  AdminNote,
  BreakerEvent,
  SumUpResult,
  BuildLogEntry,
  LibraryPrompt,
  PromptCategory,
  FeedKind,
  ProfileFeed,
  ProfileLink,
} from "../types";

export interface LinkInput {
  id?: string;
  title: string;
  note?: string | null;
  url: string;
  image_url?: string | null;
}

export interface PostInput {
  roomId: string;
  kind: MessageKind;
  body: string;
  data?: PollData | FeedbackData | StudioData;
  replyTo?: string | null;
  attachmentId?: string | null;
}

export interface RealtimeHandlers {
  onPresence: (states: PresenceState[]) => void;
  onBroadcast: (event: BroadcastEvent) => void;
  onChange: (event: ChangeEvent) => void;
}

export interface RealtimeConnection {
  track: (state: PresenceState) => void;
  send: (event: BroadcastEvent) => void;
  close: () => void;
}

export interface Backend {
  mode: "supabase" | "demo";

  // auth
  getUserId(): Promise<string | null>;
  signIn(provider: "google" | "github"): Promise<void>;
  /** magic link: "sent" when an email went out, "signed_in" when it signed in right away (demo) */
  signInWithEmail(email: string): Promise<"sent" | "signed_in">;
  signOut(): Promise<void>;

  // profiles
  getMyProfile(): Promise<Profile | null>;
  updateMyProfile(patch: Partial<Profile>): Promise<Profile>;
  listProfiles(): Promise<Profile[]>;
  getProfileByHandle(handle: string): Promise<Profile | null>;
  uploadAvatar(file: File): Promise<string>;
  /** header photo for the card + profile; returns its URL */
  uploadHeader(file: File): Promise<string>;
  /** full-page background for the profile page; returns its URL */
  uploadBackground(file: File): Promise<string>;

  // profile page: About box, link rows, featured video/blog
  /** the About box's light HTML ("" when there isn't one) */
  getAboutHtml(userId: string): Promise<string>;
  saveAboutHtml(html: string): Promise<void>;
  /** a picture for the About box (scanned, stored with your profile pictures); returns its URL */
  uploadPageImage(file: File): Promise<string>;
  listProfileLinks(userId: string): Promise<ProfileLink[]>;
  saveProfileLink(input: LinkInput): Promise<ProfileLink>;
  deleteProfileLink(id: string): Promise<void>;
  /** your link ids, top to bottom */
  reorderProfileLinks(ids: string[]): Promise<void>;
  /** the square picture on a link row; returns its URL */
  uploadLinkImage(file: File): Promise<string>;
  listProfileFeeds(userId: string): Promise<ProfileFeed[]>;
  /** point your featured box at a channel, video, blog or feed; the server reads it right away */
  setProfileFeed(kind: FeedKind, source: string): Promise<ProfileFeed>;
  clearProfileFeed(kind: FeedKind): Promise<void>;
  /** visitors ask for a re-read; only stale entries are fetched again */
  refreshProfileFeeds(userId: string): Promise<ProfileFeed[]>;
  /** the up-to-8 people someone picked to show on their profile, in their order */
  listTopFriends(userId: string): Promise<Profile[]>;
  /** replace your top friends with these ids, in this order (max 8) */
  setTopFriends(ids: string[]): Promise<void>;

  // rooms + messages
  listRooms(): Promise<Room[]>;
  listMessages(roomId: string, limit?: number): Promise<Message[]>;
  postMessage(input: PostInput): Promise<Message>;
  uploadAttachment(file: File): Promise<Attachment>;
  /** true once the server can scan videos; until then the composer doesn't offer them */
  videoUploadsEnabled(): Promise<boolean>;
  /** /ship's featured image from the page's social share image: copied and scanned server-side, never hotlinked */
  importShareImage(imageUrl: string): Promise<Attachment>;
  listShips(userId: string, limit?: number): Promise<Message[]>;
  /** ships, feedback cards and check-ins, newest first */
  listBuildLog(userId: string, limit?: number): Promise<BuildLogEntry[]>;
  // prompt library
  /** live prompts with copy counts */
  listLibrary(): Promise<LibraryPrompt[]>;
  /** your own library entries, whatever their status */
  listMyLibrary(): Promise<LibraryPrompt[]>;
  listSavedPromptIds(): Promise<string[]>;
  setPromptSaved(promptId: string, on: boolean): Promise<void>;
  /** run your /prompt messages through the safety check into the library */
  submitToLibrary(messageIds: string[]): Promise<{ message_id: string; status: "live" | "review"; note?: string }[]>;
  /** your /prompt messages that never went into the library */
  listMyUnlistedPrompts(): Promise<Message[]>;
  updateMyPrompt(promptId: string, patch: { category?: PromptCategory; remove?: boolean }): Promise<void>;
  adminListPromptReview(): Promise<LibraryPrompt[]>;
  adminReviewPrompt(promptId: string, status: "live" | "removed"): Promise<void>;

  /** open "I'm stuck" posts from the last week, newest first */
  listStuck(): Promise<Message[]>;
  flagStuck(messageId: string): Promise<Message>;
  /** take it off the list, no credit */
  unflagStuck(messageId: string): Promise<Message>;
  solveStuck(messageId: string, helperIds: string[]): Promise<Message>;
  /** how many different builders this person has unstuck */
  unstuckCount(userId: string): Promise<number>;
  /** remove one of your own check-ins from your build log */
  deleteCheckin(id: string): Promise<void>;

  // reactions, polls, prompt copies
  listReactions(messageIds: string[]): Promise<Reaction[]>;
  toggleReaction(messageId: string, stamp: Stamp, on: boolean): Promise<void>;
  listPollVotes(messageIds: string[]): Promise<PollVote[]>;
  votePoll(messageId: string, optionIndex: number | null): Promise<void>;
  recordPromptCopy(messageId: string): Promise<void>;

  // feedback cards
  listFeedbackRatings(messageIds: string[]): Promise<FeedbackRating[]>;
  rateFeedback(messageId: string, stars: number | null): Promise<void>;
  listFeedbackNotes(messageIds: string[]): Promise<FeedbackNote[]>;
  postFeedbackNote(messageId: string, body: string): Promise<FeedbackNote>;

  // sprints
  getActiveSprint(roomId: string): Promise<Sprint | null>;
  startSprint(roomId: string, minutes: number): Promise<Sprint>;
  joinSprint(sprintId: string): Promise<void>;

  // vote box
  listIdeas(): Promise<Idea[]>;
  myIdeaVotes(): Promise<string[]>;
  createIdea(kind: Idea["kind"], title: string, pitch: string): Promise<Idea>;
  toggleIdeaVote(ideaId: string, on: boolean): Promise<void>;

  // sponsors
  listSponsors(): Promise<Sponsor[]>;
  trackSponsor(id: string, event: "impression" | "click"): void;
  createSponsorInquiry(input: Omit<SponsorInquiry, "id" | "status" | "created_at">): Promise<void>;

  // admin
  /** your own message, or anyone's if you're an admin */
  deleteMessage(id: string): Promise<void>;
  adminBanUser(userId: string, ban: boolean): Promise<void>;
  adminListInquiries(): Promise<SponsorInquiry[]>;
  adminApproveInquiry(id: string): Promise<void>;
  adminSetIdeaStatus(id: string, status: Idea["status"]): Promise<void>;
  adminListSponsors(): Promise<Sponsor[]>;
  adminSetSponsorActive(id: string, active: boolean): Promise<void>;
  /** Mainboard: name this sponsor on the homepage */
  adminSetSponsorFeatured(id: string, featured: boolean): Promise<void>;

  // stats + previews
  getProfileStats(userId: string, since: Date | null): Promise<ProfileStats>;
  getLinkPreview(url: string): Promise<LinkPreview | null>;

  // follows + Sum up
  listFollowing(): Promise<string[]>;
  setFollow(userId: string, on: boolean): Promise<void>;
  /** posts in the last 24h by people you follow, across every room */
  followedActivity(ids: string[]): Promise<{ posts: number; people: number }>;
  sumUp(): Promise<SumUpResult>;

  // admin notebook + dashboard
  adminAddNote(body: string, roomId: string | null): Promise<AdminNote>;
  adminListNotes(): Promise<AdminNote[]>;
  adminSetNoteDone(id: string, done: boolean): Promise<void>;
  adminDeleteNote(id: string): Promise<void>;
  adminListBreakers(): Promise<BreakerEvent[]>;
  adminListMentions(handle: string): Promise<Message[]>;
  /** Last 7 days of messages that tag @handle, newest first. Anyone can ask for their own. */
  listMentions(handle: string): Promise<Message[]>;
  adminDigest(): Promise<AdminDigest>;
  /** when every pin was created (ISO strings, oldest first), for the signups chart */
  adminSignupTimes(): Promise<string[]>;
  /** the composer blocked a spammy send; record it in the breaker log */
  reportBreaker(kind: string, excerpt: string, roomId: string): void;
  /** "I want this removed" on a studio card: lands in the admin breaker log */
  requestRemoval(messageId: string, reason: string): Promise<void>;

  // realtime
  connect(userId: string, handlers: RealtimeHandlers): RealtimeConnection;
}

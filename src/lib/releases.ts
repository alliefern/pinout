/* ---------------------------------------------------------------------------
   Release notes, newest first. Add one with every change people can see.
   `data` is required on purpose: every release says what it means for
   people's data, even when the answer is "nothing changes".
   ------------------------------------------------------------------------- */

export interface Release {
  /** unique and sortable, e.g. "2026-12-03-unstuck" */
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  notes: string[];
  data: string;
}

export const RELEASES: Release[] = [
  {
    id: "2026-12-08-chat-videos",
    date: "2026-12-08",
    title: "Roll the tape",
    notes: [
      "Videos in chat: MP4, MOV or WebM, up to 60 seconds and 50 MB. Attach, drop or pick one like any other file, and it plays right in the message. No autoplay, no surprise audio at 2am.",
      "Every video gets scanned for nudity before it posts. No scanner, no videos: until that's switched on, the picker just won't offer them.",
      "Up to 5 videos an hour each. Scanning costs real money per frame, and we'd like to keep the lights on.",
    ],
    data: "New: when you post a video, the whole file is sent to our moderation provider (Sightengine) to be checked before anyone sees it. We keep the video in our storage like any other attachment, and delete it when you delete the message or your account. Blocked videos are deleted; we keep a short log with the scores, not the video.",
  },
  {
    id: "2026-12-07-friend-space",
    date: "2026-12-07",
    title: "Thanks for the add",
    notes: [
      "Profiles got the full MySpace treatment: your photo and details on the left, your latest post, About box, friends, stats and build log on the right, each in its own box tinted with your accent color.",
      "Top Friends: pick up to 8 people for your Friend Space and drag them into order. Settings → Page. Choose wisely; we all remember who was #1.",
      "Follow and copy your profile link straight from the Contacting box on anyone's page.",
    ],
    data: "One new thing we keep: the people you pick as Top Friends, which are public on your profile. Who you follow is still private and isn't shown anywhere. Remove a Top Friend and they're gone from your page; delete your account and you're removed from everyone's Top Friends.",
  },
  {
    id: "2026-12-07-profile-glowup",
    date: "2026-12-07",
    title: "Your profile, but make it yours",
    notes: [
      "New Page tab in settings. Your profile now has a Featured box: point it at your YouTube channel and it shows your latest video, or at your blog and it shows your latest post with its picture. It keeps itself up to date.",
      "Link rows, linktree style: a square picture on the left, words on the right, up to 12. Drag them into whatever order you want.",
      "An About box that takes a little HTML: bold, colors, headings, lists, quotes, dividers, links, your own uploaded pictures, and yes, a marquee. We are bringing it back and we are not sorry.",
      "Pick your own cursor under Style. Rocket, sparkle, heart, plane and friends. Only you see it, so go wild.",
      "The careful part: no scripts, embeds, forms or outside pictures in the About box. Every link shows where it actually goes. Pictures are scanned and copied to our storage first, and videos only load from YouTube once someone presses play.",
    ],
    data: "New things we keep: your About box text, your link rows and their pictures, and a copy of your latest video or post (title, link, date and a scanned copy of its picture). We check your YouTube or blog every few hours to stay current. Your cursor choice lives in your browser and your profile. Removing a link, the About box or a featured video or post removes it. One honest gap: swap out a link picture and the old one stays in storage until your account is deleted, same as old avatars today. The privacy page has the details.",
  },
  {
    id: "2026-12-07-cleanup",
    date: "2026-12-07",
    title: "Deleted means deleted",
    notes: [
      "Delete a message with a file on it and the file is gone from our storage too, not just hidden from chat.",
      "Files you attach but never send get cleared out after a day.",
      "Uploads that broke partway (hi, December 4) no longer leave stray copies behind. Those leftovers have been cleared.",
      "The Makeover in Progress bar is gone. The makeover isn't, it's just done enough to stop apologizing for it.",
    ],
    data: "Less of it. We now keep fewer files: deleted, unsent and failed uploads get removed automatically. The privacy page has the details.",
  },
  {
    id: "2026-12-07-tidy-sidebar",
    date: "2026-12-07",
    title: "Less scrolling, more rooms",
    notes: [
      "Release notes moved to the lightbulb up top, next to settings. The dot still tells you when there's something new.",
      "Recommended moved to the bottom of the members list on the right, so the rooms list has space to grow.",
      "On phones, the header shows just the logo so Log out and your avatar fit again.",
    ],
    data: "Nothing changes. Stuff moved around; nothing new is stored.",
  },
  {
    id: "2026-12-07-formatting",
    date: "2026-12-07",
    title: "Bold moves (and italics, and lists)",
    notes: [
      "Hit Aa next to Attach for a formatting bar: bold, italics, strikethrough, links, bullet and numbered lists, quotes and inline code.",
      "Shortcuts work even with the bar closed: Ctrl/⌘+B, I and K. Shift+Enter keeps a list going.",
      "If you already type **this** or - lists by hand, they show up formatted now too.",
      "Links show where they really go. If someone writes [free money](...), you'll see the actual site right next to it.",
    ],
    data: "Nothing changes. Formatting is just the characters in your message, stored the same way as before.",
  },
  {
    id: "2026-12-07-music",
    date: "2026-12-07",
    title: "#music is open",
    notes: [
      "You voted, we built it. #music is for AI-assisted and AI-generated tracks: share a link, say how you made it, swap prompts.",
      "Audio files can't be uploaded yet, so link to wherever your track lives.",
    ],
    data: "Nothing changes. It's a new room; messages there work like every other room.",
  },
  {
    id: "2026-12-04-ship-cards",
    date: "2026-12-04",
    title: "Ship cards with actual pictures on them",
    notes: [
      "Type /ship plus your link and hit Enter. We'll ask for a featured image before it posts.",
      "We grab the site's own share image for you. Keep it, swap in your own (drop, paste or pick a file), or ship without one.",
      "Ship cards now lead with that image, plus the page title and a link. The Share Card PNG gets the image too.",
    ],
    data: "If you keep a site's share image, our server copies it, runs the same nudity check as any upload, and stores it with your post. Link previews were already cached for 7 days; that hasn't changed. Your browser never loads images straight from the linked site.",
  },
  {
    id: "2026-12-04-tags",
    date: "2026-12-04",
    title: "Tags that don't get buried",
    notes: [
      "Type @ in the message box and pick someone. Whoever's in your room right now shows up first.",
      "Got tagged? It lands in Tagged you in the sidebar and stays there until you open it, however chatty the room gets. You'll hear a ping and see the count on your browser tab.",
      "Opening one takes you to the exact message, in whatever room it's in. Replying to it counts as read too.",
      "Paste images straight into the message box. Screenshots and right-click > Copy image both work. No more digging through your Downloads folder.",
      "Uploads that broke with \"Something shorted out\" after the move to goneshipping.io work again.",
    ],
    data: "Nothing new is stored on our side. Tags are just the messages they're in. Which tags you've already opened is remembered in this browser only, so a new device starts fresh.",
  },
  {
    id: "2026-12-04-gone-shipping",
    date: "2026-12-04",
    title: "Pinout is now Gone Shipping",
    notes: [
      "New name, same room. We live at goneshipping.io now.",
      "Why? Gone Shipping was too good not to take. Also, we'd rather be shipping than explaining what a pinout is.",
      "Your pin number, profile, messages and stamps all came with you. There's nothing to redo.",
      "Old pinoutchat.com links and badges still work. They forward here.",
      "You'll need to sign in once more on the new address, and your theme and sound settings will reset. Browsers won't carry those between websites, so it's not personal.",
      "The logo's getting a glow-up soon. Until then it's wearing the old outfit.",
    ],
    data: "Nothing was moved, sold or handed to anyone. Same database, same people running it. Only the address changed.",
  },
  {
    id: "2026-12-03-prompt-library",
    date: "2026-12-03",
    title: "Prompt library",
    notes: [
      "Every /prompt card you share now lands in the Prompt library, filterable by what it's for and sorted by most copied.",
      "Each one gets a safety check first: hidden characters, sketchy install commands and anything that looks like malware get held for a human to review. Nothing gets deleted without a look.",
      "Shared prompts before today? They stay out unless you add them yourself with Add my old prompts.",
      "Save prompts you like, and fix the category or pull your own out any time from Yours.",
    ],
    data: "The safety check sends the prompt text (not your name or email) to Anthropic's Claude. Your saves are private. Copy counts are public; who copied is not.",
  },
  {
    id: "2026-12-03-burble",
    date: "2026-12-03",
    title: "Burble in the sidebar",
    notes: [
      "While we line up sponsors, the Recommended spot shows Burble, an app made by Gone Shipping's founder.",
      "It's labeled OURS, not AD, because nobody paid for it.",
    ],
    data: "Nothing is shared with Burble. If you click it, the link tells Burble you came from Gone Shipping (a utm tag in the address). We count views and clicks of the spot, same as any sponsor.",
  },
  {
    id: "2026-12-03-unstuck",
    date: "2026-12-03",
    title: "Stuck? Get unstuck.",
    notes: [
      "Hit the lifebuoy on your own message to flag it. It shows in Needs a hand until you close it.",
      "Closing it means tagging who helped. Everyone you tag gets an Unstuck credit on their profile.",
      "Flags clear themselves after a week if nobody's around.",
    ],
    data: "Flagging adds three things to that message: when you flagged it, when it was solved, and who you thanked. They're public, like the message itself.",
  },
  {
    id: "2026-12-03-build-log",
    date: "2026-12-03",
    title: "Build logs",
    notes: [
      "Profiles now have a timeline of your ships, feedback cards and daily check-ins.",
      "Embed it anywhere from Settings, Badges & Embeds.",
    ],
    data: "Check-ins used to disappear after 24 hours. Now they're saved to your public build log. Check-ins from before this change were never saved. You can remove any check-in from your profile with the ×.",
  },
  {
    id: "2026-12-03-release-notes",
    date: "2026-12-03",
    title: "Release notes",
    notes: ["This panel. Every change we make lands here, along with what it means for your data."],
    data: "Nothing new is collected. Which notes you've read is remembered in your browser only.",
  },
  {
    id: "2026-12-03-signups",
    date: "2026-12-03",
    title: "Signups chart for admins",
    notes: ["Admins can see how many people joined each day."],
    data: "Built from the date each account was created. Nothing new is tracked.",
  },
  {
    id: "2026-12-02-announcements",
    date: "2026-12-02",
    title: "#announcements",
    notes: ["A room for news from the crew. Only admins post; everyone can read and stamp."],
    data: "No change.",
  },
];

export const LATEST_RELEASE = RELEASES[0]?.id ?? "";

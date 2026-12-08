import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = { title: "Privacy" };

const CONTACT = CONTACT_EMAIL;

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="December 8, 2026">
      <p>
        Gone Shipping is a public chat room. Anything you post in a room can be read by anyone, signed in or not. Please post like it&apos;s
        on a billboard, because it basically is.
      </p>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li>From Google or GitHub when you sign in: your email address, name and profile picture. We use the email to identify your account. It never shows up on the board.</li>
          <li>What you give us: your public name, country, status, avatar, stack tags, social links and daily note.</li>
          <li>
            Your profile page, if you fill it in: your About box, your link rows and their pictures, the YouTube channel or blog you
            feature, and the up-to-8 Top Friends you pick. Who you follow stays private; only the people you pick as Top Friends show
            on your profile, and you can remove them anytime. If someone deletes their account, they drop off everyone&apos;s Top Friends. All of it is public on your profile, because that&apos;s the point. Your cursor choice is saved with your account so
            it follows you between devices. Only you see it. One gap we haven&apos;t closed yet: when you replace a link picture or take a
            picture out of your About box, the old copy stays in our storage until your account is deleted, same as old avatars.
          </li>
          <li>What you post: messages, files, stamps, poll votes, sprint joins and Vote Box ideas.</li>
          <li>Presence: which room you&apos;re in and whether you&apos;re idle. This is live only and isn&apos;t stored.</li>
          <li>Sponsor slot counts: how many times each sponsor card was shown and clicked, in total. We don&apos;t track who clicked.</li>
        </ul>
      </section>

      <section>
        <h2>How we use it</h2>
        <p>
          To run the board: show your profile and messages, keep you signed in, and work out your local time and the stats on your
          profile page. We don&apos;t sell your data and we don&apos;t run ad trackers.
        </p>
      </section>

      <section>
        <h2>Moderation</h2>
        <p>
          Every uploaded image is checked for nudity before anyone sees it. That check may send the image to a moderation provider
          (currently Sightengine when enabled). Blocked files are deleted. We keep a short log of blocked uploads and rate-limit hits so
          we can stop spam.
        </p>
        <p>
          Videos in chat (MP4, MOV or WebM, up to 50 MB and 60 seconds) are only accepted while a real scanner is switched on. The
          whole video goes to Sightengine, which checks frames from it for nudity before anyone sees it. If the check can&apos;t run, the
          video is refused, never posted unchecked. Blocked videos are deleted, and the log keeps the scores and how many frames were
          checked, not the video. Up to 5 videos an hour per person, because every check costs money.
        </p>
        <p>
          When you post a link, our server fetches that page once to build the preview (title, description, share image) and keeps it
          for 7 days so it isn&apos;t fetched again for everyone. Your browser never contacts the linked site. When you{" "}
          <code>/ship</code> a link and keep its share image, our server copies that image, runs the same nudity check, and stores it
          with your post like any other upload.
        </p>
      </section>

      <section>
        <h2>Deleting files and messages</h2>
        <p>
          Delete a message and its attached file is deleted from our storage too, usually within seconds. Files you attach but never
          send are deleted after a day. If an upload breaks partway, before its nudity check finishes, the unchecked copy is deleted
          within an hour, or at the latest by our daily cleanup.
        </p>
      </section>

      <section>
        <h2>Credits and payments</h2>
        <p>
          If you use the mini apps, we keep your credit balance and a history of every credit in and out: what it was for, which app,
          and when. You can see all of it on your wallet page. If you buy a plan or a top-up, Stripe takes the payment on its own
          page. We never see your card. We keep the Stripe customer and subscription IDs, your plan and whether it&apos;s paid up, so we
          know what you&apos;re entitled to.
        </p>
        <p>
          Deleting your account deletes your wallet, credit history and those billing records here. Stripe keeps its own record of
          past payments, because tax law says someone has to.
        </p>
      </section>

      <section>
        <h2>Character Builder</h2>
        <p>If you use Character Builder, we keep what you make in it, and only you can see it:</p>
        <ul>
          <li>Your characters: name and the look you set with the controls.</li>
          <li>
            A reference portrait: when you create a character, and each time you save its look, the studio makes one picture of them
            in plain white pajamas on a white background, from the look you set. It costs a credit, goes into your References and your
            Gallery, and you can remove it from References any time.
          </li>
          <li>
            Reference photos you upload, plus a record that you ticked &ldquo;this is me, or I have permission&rdquo; and when. Each photo
            goes through the same nudity check as chat uploads before it&apos;s kept.
          </li>
          <li>
            Story pitches, your answers to the story questions (vibe, setting, time span, must-have moments, what to keep out), timelines,
            milestones you add yourself, and the scene prompts for each shot, including any you edit.
          </li>
          <li>
            The prompt chat: what you type there isn&apos;t stored by us. It lives in your browser tab until you leave, and each message is
            sent to Anthropic to write prompts. We keep only how many messages you sent that day and what we estimate they cost us, and
            clear those counts after a week.
          </li>
          <li>The images it makes, and for each one: the prompt, which model tier made it, and what we estimate it cost us.</li>
        </ul>
        <p>
          All of that sits in private storage. Nothing from the studio is public until you press Drop to chat. A drop copies that one
          image into #artwork, runs the nudity check again, and posts it as you. The prompt goes with it only if you leave &ldquo;Share
          the prompt&rdquo; on. From then on it&apos;s a chat message like any other: delete it there to take it down.
        </p>
        <p>
          Anyone signed in can ask for a dropped image to be removed. We keep who asked, which message and their reason, so we can
          review it.
        </p>
        <p>
          Deleting a character deletes its reference photos, images and timelines straight away. Deleting your account deletes all of
          your characters too.
        </p>
      </section>

      <section>
        <h2>Your featured video and blog post</h2>
        <p>
          When you feature a YouTube channel or a blog, our server reads its public feed (and, for a channel name, its public YouTube
          page) to find your newest video or post. It checks again every few hours when someone visits your profile. We keep the title,
          link, date, a short summary and a copy of the picture. That picture gets the same nudity scan as any upload, and the old copy
          is deleted when a newer post replaces it. Pictures on profiles only ever load from our storage, never from someone else&apos;s
          server, so no outside site learns who looked at your page.
        </p>
        <p>
          A featured video doesn&apos;t load anything from YouTube until a visitor presses play. Then it plays in YouTube&apos;s
          privacy-enhanced player (youtube-nocookie.com), and from that point YouTube sees that visitor like any other viewer.
        </p>
        <p>Remove the feature, or delete your account, and the copy goes with it.</p>
      </section>

      <section>
        <h2>Who else touches your data</h2>
        <ul>
          <li>Supabase hosts the database, file storage and sign-in.</li>
          <li>Vercel hosts the website.</li>
          <li>Google and GitHub handle sign-in.</li>
          <li>YouTube and your blog&apos;s host serve the public feeds we read for a featured box. YouTube plays a featured video once a visitor presses play.</li>
          <li>Our moderation provider (Sightengine, when switched on) scans uploaded images and every chat video.</li>
          <li>Stripe takes payments, only if you buy something.</li>
          <li>
            Anthropic (Claude) reads the text it&apos;s asked to check, summarize or write: prompts shared to the library, the chat behind a
            Sum up you request, the day&apos;s notes and mentions for the admin digest, and in Character Builder your scene prompts, your
            character&apos;s name, story pitch and story answers (to write timelines), and your prompt chat messages.
          </li>
          <li>
            fal.ai makes Character Builder&apos;s images. For each shot it gets the scene prompt, the look you set as text, and your locked
            reference photos, through short-lived private links. Standard shots use FLUX, a model from Black Forest Labs that fal runs.
            Premium shots use Nano Banana 2, which is Google&apos;s model, run through fal, so Google processes those prompts and photos too.
            fal and Google handle that data under their own policies; we keep the finished image in our private storage, not theirs.
          </li>
        </ul>
      </section>

      <section>
        <h2>Cookies and local storage</h2>
        <p>
          We use a sign-in cookie, plus local storage for your theme, cursor, sound setting, last room and which tags you&apos;ve already opened. That&apos;s it.
        </p>
      </section>

      <section>
        <h2>Deleting your account</h2>
        <p>
          Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a> from the address you signed in with and we&apos;ll delete your account,
          profile, messages and files within 30 days. Your pin number is retired, not reassigned.
        </p>
      </section>

      <section>
        <h2>Age</h2>
        <p>You need to be at least 16 to use Gone Shipping.</p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If we change this policy in a way that matters, we&apos;ll post it in #lounge and update the date above.</p>
      </section>
    </LegalPage>
  );
}

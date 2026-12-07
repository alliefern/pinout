import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = { title: "Privacy" };

const CONTACT = CONTACT_EMAIL;

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="December 1, 2026">
      <p>
        Gone Shipping is a public chat room. Anything you post in a room can be read by anyone, signed in or not. Please post like it&apos;s
        on a billboard, because it basically is.
      </p>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li>From Google or GitHub when you sign in: your email address, name and profile picture. We use the email to identify your account. It never shows up on the board.</li>
          <li>What you give us: your public name, country, status, avatar, stack tags, social links and daily note.</li>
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
          When you post a link, our server fetches that page once to build the preview (title, description, share image) and keeps it
          for 7 days so it isn&apos;t fetched again for everyone. Your browser never contacts the linked site. When you{" "}
          <code>/ship</code> a link and keep its share image, our server copies that image, runs the same nudity check, and stores it
          with your post like any other upload, so it goes when your account does.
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
        <h2>Who else touches your data</h2>
        <ul>
          <li>Supabase hosts the database, file storage and sign-in.</li>
          <li>Vercel hosts the website.</li>
          <li>Google and GitHub handle sign-in.</li>
          <li>Our moderation provider scans uploaded images.</li>
          <li>Stripe takes payments, only if you buy something.</li>
        </ul>
      </section>

      <section>
        <h2>Cookies and local storage</h2>
        <p>
          We use a sign-in cookie, plus local storage for your theme, sound setting, last room and which tags you&apos;ve already opened. That&apos;s it.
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

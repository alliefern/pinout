import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/lib/constants";

export const metadata: Metadata = { title: "Terms" };

const CONTACT = CONTACT_EMAIL;

export default function Terms() {
  return (
    <LegalPage title="Terms" updated="December 7, 2026">
      <p>By signing in to Gone Shipping you agree to these terms. They&apos;re short on purpose.</p>

      <section>
        <h2>Keep the board clean</h2>
        <ul>
          <li>No nudity, sexual content, gore or hate.</li>
          <li>No harassment, doxxing or pile-ons.</li>
          <li>No spam, link farms, scams or malware.</li>
          <li>No impersonating other people or companies.</li>
          <li>#ship-it is hype only. Save the critique unless someone asks for it.</li>
        </ul>
      </section>

      <section>
        <h2>Your stuff</h2>
        <p>
          You own what you post. You give Gone Shipping permission to store it and show it on the board, on your profile page and in cards you
          export. Rooms are public, so other people can read and quote what you post there.
        </p>
      </section>

      <section>
        <h2>Moderation</h2>
        <p>
          Automated filters block NSFW images, spam and message floods. Admins can delete messages and ban accounts that break these
          rules, with or without warning.
        </p>
      </section>

      <section>
        <h2>Character Builder</h2>
        <ul>
          <li>Only upload reference photos of yourself, or of someone who said yes. No photos of anyone under 18.</li>
          <li>Characters are adults. No kids or teens in any scene, and nothing sexual or revealing. The studio checks every prompt and refuses ones that break this.</li>
          <li>
            The images are AI-made. Don&apos;t pass one off as a real photo of a real person, and don&apos;t use one to embarrass, deceive
            or impersonate anyone.
          </li>
          <li>
            Each image costs credits, shown on the button before you press it. If an image fails or gets blocked by the safety check,
            those credits go straight back to your wallet.
          </li>
        </ul>
        <p>
          What you make stays private to you until you drop it into chat. Once it&apos;s dropped, it&apos;s a public post and the rest
          of these terms apply to it. Delete a character, and its photos, images and timelines go with it. The{" "}
          <a href="/privacy">privacy page</a> has the details.
        </p>
      </section>

      <section>
        <h2>Sponsors</h2>
        <p>
          The &quot;Recommended&quot; card in the sidebar is a paid placement and is marked AD. A sponsor slot isn&apos;t an endorsement
          of the tool by Gone Shipping or anyone in the chat.
        </p>
      </section>

      <section>
        <h2>No guarantees</h2>
        <p>
          Gone Shipping is provided as is. We&apos;ll try to keep it up and your data safe, but we can&apos;t promise it will never go down or
          lose a message. Don&apos;t use it as the only copy of anything important.
        </p>
      </section>

      <section>
        <h2>Leaving</h2>
        <p>
          You can stop using Gone Shipping any time. To delete your account, email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>We may update these terms. If the change matters, we&apos;ll post it in #lounge and update the date above.</p>
      </section>
    </LegalPage>
  );
}

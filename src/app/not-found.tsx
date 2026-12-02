import Link from "next/link";
import { BalrogArt } from "@/components/notfound/BalrogArt";

export const metadata = { title: "You shall not pass" };

export default function NotFound() {
  return (
    <main className="balrog-page">
      <div className="balrog-art">
        <BalrogArt />
      </div>
      <h1 className="balrog-title">You shall not pass.</h1>
      <p className="balrog-copy">Whatever lived at this address went down into the dark. Probably a typo.</p>
      <Link href="/chat" className="balrog-btn">
        Fly, you fools
      </Link>
      <span className="balrog-code">404</span>
    </main>
  );
}

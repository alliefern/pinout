import { SignInLanding } from "@/components/SignInLanding";
import { WaitlistPage } from "@/components/waitlist/WaitlistPage";

// Set NEXT_PUBLIC_WAITLIST_MODE=true to make the waitlist the homepage
// (the board itself stays reachable at /chat).
export default function Home() {
  if (process.env.NEXT_PUBLIC_WAITLIST_MODE === "true") return <WaitlistPage />;
  return <SignInLanding />;
}

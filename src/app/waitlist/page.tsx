import type { Metadata } from "next";
import { WaitlistPage } from "@/components/waitlist/WaitlistPage";

export const metadata: Metadata = {
  title: "Waitlist",
  description: "A fast, quiet chat room wiring AI builders together. The first 50 signups wear the founders crown.",
  openGraph: {
    title: "Gone Shipping · Claim a pin",
    description: "Plug in. Build on the same board. The first 50 signups wear the founders crown.",
    images: ["/og.png?v=gs2"],
  },
};

export default function Page() {
  return <WaitlistPage />;
}

import type { Metadata } from "next";
import { WaitlistPage } from "@/components/waitlist/WaitlistPage";

export const metadata: Metadata = {
  title: "Waitlist",
  description: "A fast, quiet chat room wiring AI builders together. First 500 builders lock in permanent low Pin numbers.",
  openGraph: {
    title: "Pinout · Claim a pin",
    description: "Plug in. Build on the same board. First 500 builders lock in PIN #0001 - #0500.",
    images: ["/og.png"],
  },
};

export default function Page() {
  return <WaitlistPage />;
}

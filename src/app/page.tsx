import { DM_Sans } from "next/font/google";
import { HomePage } from "@/components/home/HomePage";

// Brand type for the homepage only; the chat keeps its own fonts for now.
const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "700"], display: "swap" });

export default function Home() {
  return <HomePage fontClass={dmSans.className} />;
}

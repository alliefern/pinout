import type { Metadata } from "next";
import { Arcade } from "@/components/apps/Arcade";

export const metadata: Metadata = { title: "Arcade" };

export default function ArcadePage() {
  return <Arcade />;
}

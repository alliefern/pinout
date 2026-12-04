import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";

const PAGES = ["", "/chat", "/prompts", "/sponsor", "/waitlist", "/terms", "/privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: p === "" || p === "/chat" ? "daily" : "monthly" }));
}

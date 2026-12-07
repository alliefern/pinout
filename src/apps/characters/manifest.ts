import { FigureIcon } from "@/components/Icons";
import type { AppManifest } from "../types";

export const charactersApp: AppManifest = {
  id: "characters",
  name: "Character Builder",
  tagline: "Build a character once, then shoot their whole story.",
  shelf: "people",
  icon: FigureIcon,
  // private: admins only, everywhere, at /apps/characters. Listed nowhere, and
  // no drop to chat, until it's approved for members.
  status: "private",
  badge: "new",
  access: "credits",
  costs: { standard_image: 1, premium_image: 3, timeline: 1 },
  routes: [
    { path: "", label: "Timeline" },
    { path: "references", label: "References" },
    { path: "gallery", label: "Gallery" },
  ],
  Sidebar: () => import("./Sidebar"),
  Workspace: () => import("./Workspace"),
};

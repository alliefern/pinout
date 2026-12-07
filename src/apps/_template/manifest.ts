import { WaveHandIcon } from "@/components/Icons";
import type { AppManifest } from "../types";

/**
 * The scaffold. Copy this folder to start a new app (see docs/adding-an-app.md).
 * It's also a working app: `hello` charges 1 credit and returns a mock image,
 * which proves a new app needs nothing outside its own folder, one registry
 * line and its API route. status "dev" keeps it out of production.
 */
export const helloApp: AppManifest = {
  id: "hello",
  name: "Hello",
  tagline: "The smallest possible app. Type a name, get a card.",
  shelf: "play",
  icon: WaveHandIcon,
  status: "dev",
  access: "credits",
  costs: { card: 1 },
  routes: [],
  Workspace: () => import("./Workspace"),
};

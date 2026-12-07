import { BoxIcon, DeviceIcon, FilmIcon, FrameIcon, PortraitIcon, ShipIcon, StickerIcon, SwatchIcon, TrophyIcon, WaveformIcon } from "@/components/Icons";
import type { AppManifest } from "./types";

/**
 * The roadmap, registered as `soon` so the arcade shows what's coming. No code
 * behind any of these yet. Costs are placeholders for the tile chip and get
 * real rows in credit_costs when an app is built.
 */
const soon = () => import("@/components/apps/SoonWorkspace");

const base = { status: "soon" as const, access: "credits" as const, routes: [], Workspace: soon };

export const roadmapApps: AppManifest[] = [
  { ...base, id: "headshots", name: "Headshot Booth", tagline: "Studio headshots from a few selfies.", shelf: "people", icon: PortraitIcon, costs: { standard_image: 1 } },
  { ...base, id: "stickers", name: "Sticker + Emoji Maker", tagline: "Turn a character into a sticker pack.", shelf: "people", icon: StickerIcon, costs: { standard_image: 1 } },
  { ...base, id: "brand-kit", name: "Brand Kit Builder", tagline: "Palette, type and a logo direction in one pass.", shelf: "make", icon: SwatchIcon, costs: { kit: 2 } },
  { ...base, id: "thumbnails", name: "Thumbnail + Cover Studio", tagline: "Covers and thumbnails with your face on them.", shelf: "make", icon: FrameIcon, costs: { standard_image: 1 } },
  { ...base, id: "product-shots", name: "Product Shot Studio", tagline: "Clean product photos without the studio.", shelf: "make", icon: BoxIcon, costs: { standard_image: 1 } },
  { ...base, id: "mockups", name: "Mockup Machine", tagline: "Your screenshot, on a real device.", shelf: "make", icon: DeviceIcon, costs: { standard_image: 1 } },
  { ...base, id: "motion", name: "Motion Studio", tagline: "Short clips from a still.", shelf: "make", icon: FilmIcon, costs: { clip: 10 } },
  { ...base, id: "sound", name: "Sound + Voice Booth", tagline: "Voiceovers and stingers for your launch.", shelf: "make", icon: WaveformIcon, costs: { clip: 2 } },
  { ...base, id: "launch-kit", name: "Ship It Launch Kit", tagline: "Launch copy and images, then post it to #ship-it.", shelf: "launch", icon: ShipIcon, costs: { kit: 3 } },
  { ...base, id: "arena", name: "Weekly Challenge Arena", tagline: "One brief a week. The room votes. Winners get credits.", shelf: "play", icon: TrophyIcon, costs: { entry: 1 } },
];

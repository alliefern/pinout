/**
 * Plans, packs and what each one unlocks. Prices are whole cents (USD).
 * Display-safe: the browser imports this for the wallet page. Stripe price IDs
 * come from server env vars and are only ever read on the server.
 *
 * Credits are what the wallet counts; the price of each action lives in the
 * credit_costs table, not here.
 */
import type { PlanId } from "../wallet/types";

export type Entitlements = {
  /** null means no cap */
  maxCharacters: number | null;
  maxTimelinesPerCharacter: number | null;
  maxNodes: number;
  maxReferencePhotos: number;
  /** references sent with every generation; the rest are just stored */
  maxLockedRefs: number;
  concurrentJobs: number;
  /** generations per person per day, a safety cap rather than a selling point */
  dailyGenerations: number;
  /**
   * "Priority queue" on the pricing table. Until fal's queue offers real priority
   * (unconfirmed, see the PR), it ships as the higher concurrentJobs number.
   */
  priority: boolean;
};

export type Plan = {
  id: PlanId;
  name: string;
  /** per month, cents */
  priceCents: number;
  /** credits granted at the start of each paid period (no rollover) */
  monthlyCredits: number;
  blurb: string;
  entitlements: Entitlements;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    priceCents: 0,
    monthlyCredits: 0,
    blurb: "Chat, the Prompt Library, one character and 5 starter credits.",
    entitlements: { maxCharacters: 1, maxTimelinesPerCharacter: 1, maxNodes: 6, maxReferencePhotos: 4, maxLockedRefs: 2, concurrentJobs: 1, dailyGenerations: 20, priority: false },
  },
  studio: {
    id: "studio",
    name: "Studio Pass",
    priceCents: 1500,
    monthlyCredits: 150,
    blurb: "Unlimited characters, full story timelines, 150 credits a month.",
    entitlements: { maxCharacters: null, maxTimelinesPerCharacter: null, maxNodes: 24, maxReferencePhotos: 8, maxLockedRefs: 3, concurrentJobs: 2, dailyGenerations: 150, priority: false },
  },
  power: {
    id: "power",
    name: "Power Creator",
    priceCents: 3500,
    monthlyCredits: 450,
    blurb: "Everything in Studio Pass, 450 credits a month, more jobs at once, early access to new apps.",
    entitlements: { maxCharacters: null, maxTimelinesPerCharacter: null, maxNodes: 24, maxReferencePhotos: 12, maxLockedRefs: 4, concurrentJobs: 4, dailyGenerations: 400, priority: true },
  },
};

export const PACK = { id: "pack" as const, name: "Top-up pack", priceCents: 1000, credits: 100, blurb: "100 extra credits. They never expire." };

export type Purchasable = "studio" | "power" | "pack";
export const isPurchasable = (x: unknown): x is Purchasable => x === "studio" || x === "power" || x === "pack";

export const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** Server only in practice: these env vars aren't NEXT_PUBLIC_, so the browser sees undefined. */
export function priceIdFor(kind: Purchasable): string | undefined {
  const id = { studio: process.env.STRIPE_PRICE_STUDIO, power: process.env.STRIPE_PRICE_POWER, pack: process.env.STRIPE_PRICE_PACK }[kind];
  return id?.trim() || undefined;
}

/** Which plan a Stripe price belongs to (subscriptions only). */
export function planForPrice(priceId: string | null | undefined): Exclude<PlanId, "free"> | null {
  if (!priceId) return null;
  if (priceId === priceIdFor("studio")) return "studio";
  if (priceId === priceIdFor("power")) return "power";
  return null;
}

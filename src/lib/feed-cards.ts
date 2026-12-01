// Which in-feed cards a free reader sees, and in what order. Pure, so the rotation is tested apart from the page.
import type { UpgradePlacement } from "@/lib/upgrade-copy";

export type FeedCardKind = "sale" | "depth" | "new_papers" | "teaser" | "pdf" | "timeline" | "notes" | "pepper";

/** Each card reports views and clicks under its own placement. */
export const FEED_CARD_PLACEMENT: Record<FeedCardKind, UpgradePlacement> = {
  sale: "feed_sale", depth: "feed_depth", new_papers: "feed_new_papers", teaser: "feed_teaser",
  pdf: "feed_pdf", timeline: "feed_timeline", notes: "feed_notes", pepper: "feed_pepper",
};

// Upgrade cards, strongest first; the sale leads while one is live. Value cards help without a paywall.
const CONVERSION: readonly FeedCardKind[] = ["sale", "depth", "new_papers", "teaser", "pdf", "timeline"];
const VALUE: readonly FeedCardKind[] = ["notes", "pepper"];

/**
 * The page's card order: two upgrade cards, then a value card, repeating, each kind once.
 * When one list runs out the other carries on. Empty when nothing is available.
 */
export function feedCardOrder(available: Partial<Record<FeedCardKind, boolean>>): FeedCardKind[] {
  const conversion = CONVERSION.filter((kind) => available[kind]);
  const value = VALUE.filter((kind) => available[kind]);
  const order: FeedCardKind[] = [];
  while (conversion.length || value.length) {
    for (let i = 0; i < 2 && conversion.length; i += 1) order.push(conversion.shift()!);
    if (value.length) order.push(value.shift()!);
    else if (!conversion.length) break;
  }
  return order;
}

/** The card for feed slot `slot` (0, 1, 2 …) and which round of the order it is in, cycling when a long list outlasts it. */
export function feedCardAt(order: readonly FeedCardKind[], slot: number): { kind: FeedCardKind; round: number } | null {
  if (!order.length || slot < 0) return null;
  return { kind: order[slot % order.length], round: Math.floor(slot / order.length) };
}

/**
 * "2× as many questions" once a plan gives at least 1.5× the free questions (owner, 2026-11-30: round to the nearest
 * whole multiple, never below 2×); otherwise "N more questions". Null when there is nothing paid to show.
 */
export function depthHeadline(free: number, paid: number): string | null {
  if (paid <= 0) return null;
  if (free > 0) {
    const ratio = (free + paid) / free;
    if (ratio >= 1.5) return `${Math.max(2, Math.round(ratio))}× as many questions`;
  }
  return `${paid.toLocaleString("en-US")} more ${paid === 1 ? "question" : "questions"}`;
}

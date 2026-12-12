// Which in-feed cards a free reader sees, and in what order. Pure, so the rotation is tested apart from the page.
import type { UpgradePlacement } from "@/lib/upgrade-copy";

export type FeedCardKind = "sale" | "depth" | "new_papers" | "teaser" | "pdf" | "timeline" | "notes" | "pepper" | "signup";

/** Each upgrade or value card reports views and clicks under its own placement (the signup card reports signup_prompt_*). */
export const FEED_CARD_PLACEMENT: Record<Exclude<FeedCardKind, "signup">, UpgradePlacement> = {
  sale: "feed_sale", depth: "feed_depth", new_papers: "feed_new_papers", teaser: "feed_teaser",
  pdf: "feed_pdf", timeline: "feed_timeline", notes: "feed_notes", pepper: "feed_pepper",
};

// Upgrade cards, strongest first; the sale leads while one is live. Value cards help without a paywall.
const CONVERSION: readonly FeedCardKind[] = ["sale", "depth", "new_papers", "teaser", "pdf", "timeline"];
const VALUE: readonly FeedCardKind[] = ["notes", "pepper"];

/**
 * The page's card order: two upgrade cards, then a value card, repeating, each kind once. When one list runs out the
 * other carries on. `first` (the page's first-paint teaser) leads and counts toward the cadence. Empty when nothing fits.
 */
export function feedCardOrder(available: Partial<Record<FeedCardKind, boolean>>, first?: FeedCardKind): FeedCardKind[] {
  const lead = first && available[first] ? first : undefined;
  const conversion = CONVERSION.filter((kind) => available[kind] && kind !== lead);
  const value = VALUE.filter((kind) => available[kind] && kind !== lead);
  const order: FeedCardKind[] = [];
  let run = 0; // upgrade cards since the last value card
  if (lead) { order.push(lead); run = VALUE.includes(lead) ? 0 : 1; }
  while (conversion.length || value.length) {
    if ((run < 2 || !value.length) && conversion.length) { order.push(conversion.shift()!); run += 1; }
    else { order.push(value.shift()!); run = 0; }
  }
  return order;
}

/**
 * Guests (no account) also get the free-account card: second in the order, then after every two other cards, so a
 * guest sees it before the 20-question gate without it crowding out the plan cards. Never for signed-in readers.
 */
export function withSignupCards(order: readonly FeedCardKind[]): FeedCardKind[] {
  if (!order.length) return ["signup"];
  const withSignup: FeedCardKind[] = [order[0]];
  order.slice(1).forEach((kind, index) => {
    if (index % 2 === 0) withSignup.push("signup");
    withSignup.push(kind);
  });
  if (order.length === 1) withSignup.push("signup");
  return withSignup;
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

// Browser-safe settings for the site-wide helper (the one students open from any page). It shares the per-question
// helper's name, face, daily allowance and turn limits (src/lib/helper/config.ts).
import type { HelperBoard } from "@/lib/helper/config";

/**
 * Boards whose banks, topics and papers the site helper can find and open. All on, like the question helper's
 * HELPER_BOARDS. Separate so navigation can stay on for a board even if its question content is ever switched off:
 * the site helper only handles names and links already public in the site search.
 */
export const HELPER_SITE_BOARDS: Readonly<Record<HelperBoard, boolean>> = { igcse: true, "a-level": true, ib: true, cbse: true };

/**
 * Model calls per student message: a loose backstop, not a target (OpenAI's agents default to 10, Vercel's AI SDK to 20,
 * Cursor stops at 25). Real work rarely needs more than a few; loops are caught earlier by loop detection in site-agent.
 */
export const HELPER_SITE_MAX_ROUNDS = 20;
/** From this call on, Pepper is told it is running low on steps and should finish with what it has. */
export const HELPER_SITE_WIND_DOWN_ROUND = 15;
/** After this long working on one message, the next call is the last: it answers with what it has (the route allows 300 s). */
export const HELPER_SITE_WIND_DOWN_MS = 180_000;
/**
 * Hard limits on one message's model calls, inside the route's 300 s: a tool round's call is stopped at
 * DEADLINE - FINAL_ANSWER, which leaves the last call room to answer; the last call is stopped at DEADLINE.
 */
export const HELPER_SITE_DEADLINE_MS = 285_000;
export const HELPER_SITE_FINAL_ANSWER_MS = 60_000;
/** What the Continue button sends after a reply that was wound down before the job was done. */
export const HELPER_CONTINUE_TEXT = "Continue where you left off.";
/** Pages Pepper may open for one message. */
export const HELPER_SITE_MAX_NAVIGATIONS = 1;

/** Rows under the greeting. They fill the box rather than send, because each needs the student's subject; "Check my working" opens the file picker. */
export const HELPER_SITE_STARTERS = [
  { id: "set", label: "Make a practice set", hint: "Pick topics, years and length", fill: "Make me a 10-question set on " },
  { id: "explain", label: "Explain a topic", hint: "With a diagram if it helps", fill: "Explain " },
  { id: "find", label: "Find questions or a paper", hint: "By topic, year or paper", fill: "Find me " },
  { id: "check", label: "Check my working", hint: "Send a photo or PDF", attach: true },
] as const;

/** Signed-out visitors: questions about the site send straight away; the rest fill the box. */
export const HELPER_GUEST_STARTERS = [
  { id: "free", label: "What's free?", hint: "No card needed", send: "What can I use for free?" },
  { id: "price", label: "How much is it?", hint: "Plans and prices", send: "How much does a plan cost?" },
  { id: "paper", label: "Find a past paper", hint: "Free, with mark schemes", fill: "Open the past paper for " },
  { id: "explain", label: "Explain a topic", hint: "Any subject we cover", fill: "Explain " },
] as const;

/** Paths where the site helper's button never shows. */
export function siteHelperHidden(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/auth") || pathname.startsWith("/helper/");
}

/** The question Pepper was opened from: attached to the conversation, with its mark scheme. */
export type PepperQuestion = { bank: string; questionId: string; label: string; freePreview: boolean };

/** Opens the one Pepper (mounted in the root layout): with a question from its Ask Pepper button, or the site chat. */
export const PEPPER_OPEN_EVENT = "pastpaperprep:pepper-open";
/** ask: a message to send straight away in the site chat (the ambassador hub's "Draft with Pepper"). */
export type PepperOpenDetail = { question: PepperQuestion | null; opener?: HTMLElement | null; ask?: string };
/** A message the panel sends once on arrival; a new id sends again. */
export type PepperAsk = { id: number; text: string };

/**
 * Pepper opening another view of the bank page the student is on (a link to the page we're on doesn't remount it). The
 * bank's explorer applies `search` (filters, and `focus` to scroll to one question) and sets `handled`.
 */
export const BANK_OPEN_EVENT = "pastpaperprep:bank-open";
export type BankOpenDetail = { bank: string; search: string; handled?: boolean };

/** Sent after a reply that was only a visual, with no words: those replies are free, since a visual can fail to draw. */
export const VISUAL_ONLY_TEXT = "Here's the visual. Ask me anything about it, or if it didn't draw, ask me to explain it in words.";

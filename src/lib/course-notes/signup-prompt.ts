/**
 * When the course notes ask a signed-out reader to create a free account. Pure rules plus small storage helpers, so the
 * component stays thin and every rule is unit-tested.
 *
 * - 1st lesson in a visit: the card. It floats in the empty margin beside the notes after 45 s of visible reading or
 *   half-way down the page, but only when the margin is wide enough; otherwise (phones, most laptops) it sits inline
 *   just above "Practise this", where it never covers the notes.
 * - 2nd lesson: the centred pop-up, once per visit, after 15 s (or half-way).
 * - Later lessons: the card again (margin after 15 s, or inline).
 * - Timed prompts wait while another dialog (Pepper, a report form) is open or a text field has focus.
 * - At most 3 prompts a visit, never twice on one page, none after the reader clicks through.
 * - 3 dismissals in a row (across visits) rest the prompt for 3 days.
 */

export type PromptVariant = "card" | "dialog";
export type PromptTrigger = "time" | "scroll" | "reached";
/** Where the card or pop-up appeared: the margin beside the notes, inline above practice, or the centred pop-up. */
export type PromptPlacement = "margin" | "inline" | "modal";

/** sessionStorage: this visit's lesson pages and prompts. */
export const VISIT_KEY = "notes-signup-prompt:visit";
/** localStorage: dismissals in a row and the rest window. */
export const REST_KEY = "notes-signup-prompt:rest";
/** localStorage: the prompt click waiting to be matched to a sign-in when the reader comes back signed in. */
export const CLICK_KEY = "notes-signup-prompt:click";

export const MAX_PROMPTS_PER_VISIT = 3;
export const DISMISSALS_BEFORE_REST = 3;
export const REST_MS = 3 * 24 * 60 * 60 * 1000;
export const FIRST_PAGE_DELAY_MS = 45_000;
export const LATER_PAGE_DELAY_MS = 15_000;
/** Half-way down the page counts as reading, but not in the first few seconds (a deep link can land half-way). */
export const SCROLL_SHARE = 0.5;
export const SCROLL_MIN_MS = 8_000;
/** A click older than this is not matched to a later sign-in. */
export const CLICK_TTL_MS = 24 * 60 * 60 * 1000;

export type VisitState = { pages: string[]; shown: string[]; dialogShown: boolean; clicked: boolean };
export type RestState = { dismissals: number; restUntil: number };
export type PendingClick = { variant: PromptVariant; action: "signup" | "signin"; course: string; at: number };
export type PromptPlan = { variant: PromptVariant; delayMs: number; page: number };

export const emptyVisit = (): VisitState => ({ pages: [], shown: [], dialogShown: false, clicked: false });
export const emptyRest = (): RestState => ({ dismissals: 0, restUntil: 0 });

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string").slice(-50) : []);
const parse = (raw: string | null): Record<string, unknown> | null => {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export function parseVisit(raw: string | null): VisitState {
  const value = parse(raw);
  if (!value) return emptyVisit();
  return { pages: strings(value.pages), shown: strings(value.shown), dialogShown: value.dialogShown === true, clicked: value.clicked === true };
}

export function parseRest(raw: string | null): RestState {
  const value = parse(raw);
  if (!value) return emptyRest();
  const dismissals = typeof value.dismissals === "number" && Number.isFinite(value.dismissals) ? Math.max(0, Math.floor(value.dismissals)) : 0;
  const restUntil = typeof value.restUntil === "number" && Number.isFinite(value.restUntil) ? value.restUntil : 0;
  return { dismissals, restUntil };
}

export function parseClick(raw: string | null, now: number): PendingClick | null {
  const value = parse(raw);
  if (!value) return null;
  const { variant, action, course, at } = value;
  if ((variant !== "card" && variant !== "dialog") || (action !== "signup" && action !== "signin")) return null;
  if (typeof course !== "string" || !/^[a-z0-9-]{1,64}$/.test(course) || typeof at !== "number" || now - at > CLICK_TTL_MS || at > now) return null;
  return { variant, action, course, at };
}

/** Adds this page to the visit (once). */
export function recordPage(visit: VisitState, path: string): VisitState {
  return visit.pages.includes(path) ? visit : { ...visit, pages: [...visit.pages, path] };
}

/** What to show on this page, or null. Call after `recordPage`. */
export function planPrompt(visit: VisitState, rest: RestState, path: string, now: number): PromptPlan | null {
  if (rest.restUntil > now || visit.clicked) return null;
  if (visit.shown.includes(path) || visit.shown.length >= MAX_PROMPTS_PER_VISIT) return null;
  const index = visit.pages.indexOf(path);
  const page = index === -1 ? visit.pages.length + 1 : index + 1;
  if (page === 1) return { variant: "card", delayMs: FIRST_PAGE_DELAY_MS, page };
  if (!visit.dialogShown) return { variant: "dialog", delayMs: LATER_PAGE_DELAY_MS, page };
  return { variant: "card", delayMs: LATER_PAGE_DELAY_MS, page };
}

export function recordShown(visit: VisitState, path: string, variant: PromptVariant): VisitState {
  return { ...visit, shown: visit.shown.includes(path) ? visit.shown : [...visit.shown, path], dialogShown: visit.dialogShown || variant === "dialog" };
}

/** One more dismissal in a row; the third starts the rest and the count again. */
export function recordDismiss(rest: RestState, now: number): RestState {
  const dismissals = rest.dismissals + 1;
  return dismissals >= DISMISSALS_BEFORE_REST ? { dismissals: 0, restUntil: now + REST_MS } : { dismissals, restUntil: rest.restUntil };
}

/** Whether the reader has scrolled at least `SCROLL_SHARE` of the way down. A page that does not scroll never counts. */
export function scrolledFarEnough(scrollY: number, viewport: number, height: number): boolean {
  const room = height - viewport;
  return room > 0 && scrollY / room >= SCROLL_SHARE;
}

/** The card's width in the margin, and the space it keeps from the notes and the window edge. */
export const MARGIN_CARD_WIDTH = 300;
export const MARGIN_GAP = 24;

/** Whether the card fits in the empty margin right of the notes column without covering it. */
export function fitsMargin(viewportWidth: number, columnRight: number): boolean {
  return viewportWidth - columnRight >= MARGIN_CARD_WIDTH + 2 * MARGIN_GAP;
}

/** Storage that never throws (private mode, full quota, blocked storage). */
export function readStorage(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(storage: () => Storage, key: string, value: unknown) {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, JSON.stringify(value));
  } catch {
    /* Prompts just fall back to their defaults. */
  }
}

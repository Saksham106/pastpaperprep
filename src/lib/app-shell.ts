/**
 * Which pages get the signed-in app shell (sidebar, icon rail, phone tab bar) and which item is current.
 * Guests never see the shell: CSS shows it only under `html[data-session="1"]` (set before first paint by
 * SESSION_HINT_SCRIPT). Everything not listed here keeps the public top bar for everyone, signed in or not.
 */

export type ShellPlace = "home" | "practice" | "papers" | "notes" | "progress" | "worksheets" | "ambassador" | "account";

const APP_PREFIXES = [
  "/dashboard",
  "/practice",
  "/banks",
  "/past-papers",
  "/predicted-papers",
  "/revision-notes",
  "/worksheets",
  "/progress",
  "/ambassador/hub",
  "/account",
  "/subscription",
] as const;

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** True on pages that get the sidebar when the visitor is signed in. */
export function isAppPage(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return APP_PREFIXES.some((prefix) => under(pathname, prefix));
}

/** A paper page: `/past-papers/<subject>/<year>-<session>-<variant>` (not the subject, component or year lists). */
const PAPER_PAGE = /^\/past-papers\/[^/]+\/\d{4}-[^/]+$/;

/**
 * Workspace pages need their width (a bank's question list, a paper with its marking panel, the paper builder): the
 * sidebar starts as the icon rail there unless the student chose otherwise.
 */
export function isWorkspacePage(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return under(pathname, "/banks") || under(pathname, "/worksheets/build") || PAPER_PAGE.test(pathname);
}

/** The sidebar item for a path, or null when none matches (no item is marked current). */
export function currentPlace(pathname: string | null | undefined): ShellPlace | null {
  if (!pathname) return null;
  if (under(pathname, "/dashboard")) return "home";
  if (under(pathname, "/practice") || under(pathname, "/banks")) return "practice";
  if (under(pathname, "/past-papers") || under(pathname, "/predicted-papers")) return "papers";
  if (under(pathname, "/revision-notes")) return "notes";
  if (under(pathname, "/progress")) return "progress";
  if (under(pathname, "/worksheets")) return "worksheets";
  if (under(pathname, "/ambassador/hub")) return "ambassador";
  if (under(pathname, "/account") || under(pathname, "/subscription")) return "account";
  return null;
}

/** The bank a path is showing (`/banks/<slug>…`), so its subject reads as current in the sidebar. */
export function currentBank(pathname: string | null | undefined): string | null {
  const match = pathname?.match(/^\/banks\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/** localStorage key for the student's own collapse choice ("rail" or "full"); absent = the page's default. */
export const RAIL_PREFERENCE_KEY = "ppp-sidebar";

/**
 * Runs in <head> before first paint, after SESSION_HINT_SCRIPT: applies a saved collapse choice so the
 * sidebar never jumps between widths on load. Static pages can't read it on the server.
 */
export const RAIL_HINT_SCRIPT = `try{var r=localStorage.getItem("${RAIL_PREFERENCE_KEY}");if(r==="rail"||r==="full")document.documentElement.dataset.sidebar=r}catch(e){}`;

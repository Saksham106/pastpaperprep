/**
 * How a new account's browser first reached us in that tab: the referring site's host, an allowlisted utm source and
 * medium, and a coarse landing route. PostHog only links this to an account with analytics consent (~27% of
 * accounts), so we keep our own copy for accounts whose browser allows it, the same split as account activity
 * (first-party, aggregate use only). It is a hint, not proof: it lives in client-editable auth user metadata, it is
 * the first touch of the tab session (not necessarily the visit that signed up), and tabs with storage or JavaScript
 * off record nothing.
 *
 * The browser keeps it in sessionStorage. The sign-up forms post it as a hidden field, and it is stored once, as auth
 * user metadata, when the account is created. Never a full referrer URL, query string, search terms, campaign names or
 * identifier-like path segments: landing is reduced to a known public route, everything else to its section.
 */

export const SIGNUP_SOURCE_FIELD = "signup_source";
/** Short-lived cookie that carries the source across the Google OAuth round trip to /auth/callback. */
export const SIGNUP_SOURCE_COOKIE = "ppp_signup_source";
const STORAGE_KEY = "ppp_first_touch";
const CHANGE_EVENT = "ppp:first-touch";
const SITE_HOSTS = /(^|\.)pastpaperprep\.com$|^localhost$|^127\.0\.0\.1$/;

/** utm_source values we report on; anything else is stored as "other". */
const SOURCES = new Set([
  "chatgpt", "chatgpt.com", "openai", "claude", "claude.ai", "perplexity", "copilot", "gemini",
  "google", "bing", "duckduckgo", "yahoo", "ecosia", "brave",
  "reddit", "youtube", "x", "twitter", "facebook", "instagram", "tiktok", "linkedin", "discord", "whatsapp",
  "newsletter", "email", "contentofinterest",
]);
/** utm_medium values we report on; anything else is stored as "other". */
const MEDIUMS = new Set(["mcp", "organic", "cpc", "paid", "social", "email", "referral", "text", "affiliate", "partner", "newsletter"]);
/**
 * Public sections whose sub-paths are catalogue slugs (banks, papers, guides, notes), kept up to three segments.
 * Any other first segment (login, account, invite, r, auth, ...) is kept as its section only, so referral codes,
 * tokens or other identifiers in a path are never stored.
 */
const CATALOGUE = new Set(["banks", "past-papers", "articles", "revision-notes", "syllabus", "grade-thresholds"]);
const SECTIONS = new Set([...CATALOGUE, "ib", "cambridge-igcse", "cambridge-a-level", "cbse", "pricing", "teachers", "about", "faq", "updates", "login", "signup", "account", "dashboard", "worksheets", "invite", "r", "auth", "privacy", "terms"]);
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

export type SignupSource = {
  /** Referring host without "www." (google.com, chatgpt.com, bing.com); absent for direct visits. */
  referrer?: string;
  /** Allowlisted utm_source, or "other". */
  utm_source?: string;
  /** Allowlisted utm_medium, or "other". */
  utm_medium?: string;
  /** Coarse landing route: "/banks/ib-hl", "/articles/<slug>", or a bare section such as "/invite". */
  landing: string;
  /** When the first page of the tab session was seen (ISO 8601). */
  at: string;
};

const label = (value: unknown, allowed: ReadonlySet<string>): string | undefined => {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const cleaned = value.trim().toLowerCase();
  return allowed.has(cleaned) ? cleaned : "other";
};

const host = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !value) return undefined;
  try {
    const name = (value.includes("://") ? new URL(value).hostname : value).toLowerCase().replace(/^www\./, "");
    return /^[a-z0-9.-]{1,253}$/.test(name) && name.includes(".") ? name : undefined;
  } catch {
    return undefined;
  }
};

/** Reduce a path to a known public route: catalogue slugs up to three segments, any other section to its name. */
export function coarseLanding(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined;
  const segments = value.split(/[?#]/)[0].split("/").filter(Boolean);
  if (segments.length === 0) return "/";
  const [section, ...rest] = segments;
  if (!SECTIONS.has(section)) return "/other";
  if (!CATALOGUE.has(section)) return `/${section}`;
  const kept = [section];
  for (const segment of rest.slice(0, 2)) {
    if (!SLUG.test(segment)) break;
    kept.push(segment);
  }
  return `/${kept.join("/")}`;
}

/** The source of a first page view. Internal referrers (our own site) count as no referrer. */
export function firstTouchFrom(href: string, referrer: string, now: Date = new Date()): SignupSource {
  const url = new URL(href);
  const from = host(referrer);
  const source: SignupSource = { landing: coarseLanding(url.pathname) ?? "/", at: now.toISOString() };
  if (from && !SITE_HOSTS.test(from)) source.referrer = from;
  const utmSource = label(url.searchParams.get("utm_source"), SOURCES);
  const utmMedium = label(url.searchParams.get("utm_medium"), MEDIUMS);
  if (utmSource) source.utm_source = utmSource;
  if (utmMedium) source.utm_medium = utmMedium;
  return source;
}

/** Browser: remember the first page of this tab's session; later pages keep the original. Idempotent. */
export function rememberFirstTouch(): void {
  try {
    if (window.sessionStorage.getItem(STORAGE_KEY)) return;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(firstTouchFrom(window.location.href, document.referrer)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage blocked (private mode, sandboxed frames): sign-up just goes without a source.
  }
}

/** Browser: listen for the first capture, so a form rendered before it still posts the source. */
export function subscribeFirstTouch(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** Browser: the remembered source as the string the sign-up forms post, or "" when there is none. */
export function readFirstTouch(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Server: validate a posted source. Anything malformed or oversized is dropped; labels and paths are re-coarsened. */
export function parseSignupSource(raw: unknown): SignupSource | null {
  if (typeof raw !== "string" || !raw || raw.length > 1000) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const landing = coarseLanding(input.landing);
  const at = typeof input.at === "string" && Number.isFinite(Date.parse(input.at)) ? new Date(input.at).toISOString() : undefined;
  if (!landing || !at) return null;
  const source: SignupSource = { landing, at };
  const referrer = host(input.referrer);
  if (referrer && !SITE_HOSTS.test(referrer)) source.referrer = referrer;
  const utmSource = label(input.utm_source, SOURCES);
  const utmMedium = label(input.utm_medium, MEDIUMS);
  if (utmSource) source.utm_source = utmSource;
  if (utmMedium) source.utm_medium = utmMedium;
  return source;
}

/**
 * Where a new account came from: the referring site's host, any utm_* campaign tags and the landing path of the
 * visit that led to sign-up. PostHog only links this to an account with analytics consent (~27% of accounts), so we
 * keep our own copy for every new account, the same split as account activity (first-party, aggregate use only).
 *
 * The browser keeps the first page of the tab's session in sessionStorage (never sent anywhere on its own). The
 * sign-up forms post it as a hidden field and it is stored once, as auth user metadata, when the account is created.
 * Only hosts and paths: never a full referrer URL, query string or search terms.
 */

export const SIGNUP_SOURCE_FIELD = "signup_source";
/** Short-lived cookie that carries the source across the Google OAuth round trip to /auth/callback. */
export const SIGNUP_SOURCE_COOKIE = "ppp_signup_source";
const STORAGE_KEY = "ppp_first_touch";
const SITE_HOSTS = /(^|\.)pastpaperprep\.com$|^localhost$|^127\.0\.0\.1$/;

export type SignupSource = {
  /** Referring host without "www." (google.com, chatgpt.com, bing.com); absent for direct visits. */
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  /** Path of the first page in the session, no query string. */
  landing: string;
  /** When that first page was seen (ISO 8601). */
  at: string;
};

const tag = (value: unknown, max = 64): string | undefined => {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim().toLowerCase().replace(/[^a-z0-9._+\-/ ]/g, "").slice(0, max).trim();
  return cleaned || undefined;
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

const path = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined;
  const cleaned = value.split(/[?#]/)[0].slice(0, 200);
  return /^\/[A-Za-z0-9._~\-/%]*$/.test(cleaned) ? cleaned : undefined;
};

/** The source of a first page view. Internal referrers (our own site) count as no referrer. */
export function firstTouchFrom(href: string, referrer: string, now: Date = new Date()): SignupSource {
  const url = new URL(href);
  const from = host(referrer);
  const params = url.searchParams;
  const source: SignupSource = { landing: path(url.pathname) ?? "/", at: now.toISOString() };
  if (from && !SITE_HOSTS.test(from)) source.referrer = from;
  const utmSource = tag(params.get("utm_source"));
  const utmMedium = tag(params.get("utm_medium"));
  const utmCampaign = tag(params.get("utm_campaign"));
  if (utmSource) source.utm_source = utmSource;
  if (utmMedium) source.utm_medium = utmMedium;
  if (utmCampaign) source.utm_campaign = utmCampaign;
  return source;
}

/** Browser: remember the first page of this tab's session; later pages keep the original. */
export function rememberFirstTouch(): void {
  try {
    if (window.sessionStorage.getItem(STORAGE_KEY)) return;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(firstTouchFrom(window.location.href, document.referrer)));
  } catch {
    // Storage blocked (private mode, sandboxed frames): sign-up just goes without a source.
  }
}

/** Browser: the remembered source as the string the sign-up forms post, or "" when there is none. */
export function readFirstTouch(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Server: validate a posted source. Anything malformed or oversized is dropped, never stored as-is. */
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
  const landing = path(input.landing);
  const at = typeof input.at === "string" && Number.isFinite(Date.parse(input.at)) ? new Date(input.at).toISOString() : undefined;
  if (!landing || !at) return null;
  const source: SignupSource = { landing, at };
  const referrer = host(input.referrer);
  if (referrer && !SITE_HOSTS.test(referrer)) source.referrer = referrer;
  for (const key of ["utm_source", "utm_medium", "utm_campaign"] as const) {
    const cleaned = tag(input[key]);
    if (cleaned) source[key] = cleaned;
  }
  return source;
}

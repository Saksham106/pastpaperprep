import { assetHost } from "@/lib/asset-host";
import { trackProductEvent } from "@/lib/product-analytics";

/**
 * Same-site route for private images when the browser can't reach the storage host. On LaLiga match
 * days Spanish ISPs block Cloudflare IPs, including the R2 endpoint that signed links point at
 * (seen 2026-12-12 and 12-20; hayahora.futbol tracks the blocked IPs); pastpaperprep.com stays
 * reachable, so the image comes through it instead. The signed link is still the credential.
 *
 * The order is: a valid link that fails is retried through the relay for that one load only. Only a
 * relayed load that succeeds makes this browser prefer the relay (for every later load, 10 hours,
 * across reloads). A relayed load that fails clears the preference and pauses relay retries briefly,
 * so a healthy direct connection takes over again. Expired links are never relayed: the page signs
 * them again as before.
 */
export const ASSET_RELAY_PATH = "/api/assets/relay";

const RELAY_PREFERENCE_KEY = "ppp:asset-relay-until";
/** Long enough to cover a whole match-day block (the longest seen was ~10 h), short enough to retry direct the next day. */
export const RELAY_PREFERENCE_MS = 10 * 60 * 60 * 1000;
/** After the relay itself fails, failed direct loads go straight to the page's usual handling for this long. */
export const RELAY_PAUSE_MS = 5 * 60 * 1000;

/** A signed private link the relay can fetch: R2 presigned or Supabase Storage signed. */
export function isRelayableAssetUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname.endsWith(".r2.cloudflarestorage.com")) return parsed.searchParams.has("X-Amz-Signature");
    return parsed.hostname.endsWith(".supabase.co") && parsed.pathname.startsWith("/storage/v1/object/sign/");
  } catch {
    return false;
  }
}

/** When a signed link stops working, read from the link itself (R2 X-Amz-Date + X-Amz-Expires, Supabase token `exp`); null if it doesn't say. */
export function signedLinkExpiry(url: string): number | null {
  try {
    const parsed = new URL(url);
    const date = parsed.searchParams.get("X-Amz-Date");
    const expires = Number(parsed.searchParams.get("X-Amz-Expires"));
    const stamp = date?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if (stamp && Number.isFinite(expires) && expires > 0) {
      const [, y, mo, d, h, mi, s] = stamp.map(Number);
      return Date.UTC(y, mo - 1, d, h, mi, s) + expires * 1000;
    }
    const token = parsed.searchParams.get("token");
    const payload = token?.split(".")[1];
    if (payload) {
      const exp = (JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown }).exp;
      if (typeof exp === "number") return exp * 1000;
    }
  } catch { /* unreadable: unknown */ }
  return null;
}

/** True when the link is known to have lapsed (from `signedUntil` or the link itself). */
export function signedLinkLapsed(url: string, signedUntil?: number, now = Date.now()): boolean {
  if (signedUntil !== undefined && signedUntil <= now) return true;
  const expiry = signedLinkExpiry(url);
  return expiry !== null && expiry <= now;
}

export function relayedAssetUrl(url: string): string {
  return isRelayableAssetUrl(url) ? `${ASSET_RELAY_PATH}?u=${encodeURIComponent(url)}` : url;
}

let relayUntil: number | null = null;
let relayPausedUntil = 0;
const listeners = new Set<() => void>();

function readStoredUntil(): number {
  try {
    const value = Number(window.localStorage.getItem(RELAY_PREFERENCE_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

/** True once a relayed load has worked in this browser, until the preference lapses or the relay fails. */
export function assetRelayPreferred(now = Date.now()): boolean {
  if (typeof window === "undefined") return false;
  if (relayUntil === null) relayUntil = readStoredUntil();
  return relayUntil > now;
}

/** Whether a failed direct load of this link should be retried through the relay. */
export function shouldTryAssetRelay(url: string, signedUntil?: number, now = Date.now()): boolean {
  return typeof window !== "undefined" && isRelayableAssetUrl(url) && relayPausedUntil <= now && !signedLinkLapsed(url, signedUntil, now);
}

/** The link to load first: through the relay while this browser prefers it, otherwise as signed. */
export function deliverableAssetUrl(url: string): string {
  return assetRelayPreferred() ? relayedAssetUrl(url) : url;
}

/** A relayed load worked: prefer the relay for later loads. Counted once per switch. */
export function confirmAssetRelay(reason: "image" | "fetch" | "pdf", failedUrl: string) {
  if (typeof window === "undefined") return;
  const wasPreferred = assetRelayPreferred();
  relayUntil = Date.now() + RELAY_PREFERENCE_MS;
  relayPausedUntil = 0;
  try { window.localStorage.setItem(RELAY_PREFERENCE_KEY, String(relayUntil)); } catch { /* private mode: memory only */ }
  if (wasPreferred) return;
  trackProductEvent("asset_relay_enabled", { reason, host: assetHost(failedUrl) });
  notify();
}

/** A relayed load failed: stop preferring the relay and pause relay retries, so direct loads take over. */
export function abandonAssetRelay() {
  if (typeof window === "undefined") return;
  const wasPreferred = assetRelayPreferred();
  relayUntil = 0;
  relayPausedUntil = Date.now() + RELAY_PAUSE_MS;
  try { window.localStorage.removeItem(RELAY_PREFERENCE_KEY); } catch { /* memory only */ }
  if (wasPreferred) notify();
}

export function subscribeAssetRelay(listener: () => void) {
  listeners.add(listener);
  // Another tab switching over (or back) applies here too.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== RELAY_PREFERENCE_KEY) return;
    relayUntil = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/**
 * Fetches a signed asset the same way images load (see the module comment). An HTTP error from storage
 * (expired or missing object) is returned as is; only a request that can't connect moves to the other path.
 */
export async function fetchWithAssetRelay(url: string, init: RequestInit, fetcher: Fetcher = fetch): Promise<Response> {
  if (!isRelayableAssetUrl(url)) return fetcher(url, init);
  if (assetRelayPreferred()) {
    try {
      const relayed = await fetcher(relayedAssetUrl(url), init);
      // 403/404 is storage's answer about this link (expired, missing): the relay itself worked.
      if (relayed.ok || relayed.status === 403 || relayed.status === 404) return relayed;
    } catch (error) {
      if (isAbort(error)) throw error;
    }
    abandonAssetRelay();
    return fetcher(url, init);
  }
  try {
    return await fetcher(url, init);
  } catch (error) {
    if (isAbort(error) || !shouldTryAssetRelay(url)) throw error;
    let relayed: Response;
    try {
      relayed = await fetcher(relayedAssetUrl(url), init);
    } catch (relayError) {
      if (!isAbort(relayError)) abandonAssetRelay();
      throw error;
    }
    if (relayed.ok) confirmAssetRelay("fetch", url);
    else if (relayed.status !== 403 && relayed.status !== 404) abandonAssetRelay();
    return relayed;
  }
}

/** Loads a signed image with the same direct-then-relay order (PDF export). */
export async function loadWithAssetRelay<T>(url: string, load: (src: string) => Promise<T>): Promise<T> {
  if (!isRelayableAssetUrl(url)) return load(url);
  if (assetRelayPreferred()) {
    try {
      return await load(relayedAssetUrl(url));
    } catch (error) {
      if (isAbort(error)) throw error;
      // An image can't tell an expired link from a failed relay; an expired one fails direct too.
      if (!signedLinkLapsed(url)) abandonAssetRelay();
      return load(url);
    }
  }
  try {
    return await load(url);
  } catch (error) {
    if (isAbort(error) || !shouldTryAssetRelay(url)) throw error;
    try {
      const loaded = await load(relayedAssetUrl(url));
      confirmAssetRelay("pdf", url);
      return loaded;
    } catch (relayError) {
      if (isAbort(relayError)) throw relayError;
      abandonAssetRelay();
      throw error;
    }
  }
}

/** Test hook: forget the cached preference and pause. */
export function resetAssetRelayForTests() {
  relayUntil = null;
  relayPausedUntil = 0;
  listeners.clear();
}

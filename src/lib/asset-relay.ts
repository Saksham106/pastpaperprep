import { assetHost } from "@/lib/asset-host";
import { trackProductEvent } from "@/lib/product-analytics";

/**
 * Same-site route for private images when the browser can't reach the storage host. On LaLiga match
 * days Spanish ISPs block Cloudflare IPs, including the R2 endpoint that signed links point at
 * (seen 2026-12-12 and 12-20; hayahora.futbol tracks the blocked IPs); pastpaperprep.com stays reachable, so the image
 * comes through it instead. The signed link is still the credential: the route only fetches it.
 */
export const ASSET_RELAY_PATH = "/api/assets/relay";

const RELAY_PREFERENCE_KEY = "ppp:asset-relay-until";
/** Long enough to cover a whole match-day block (the longest seen was ~10 h), short enough to retry direct the next day. */
export const RELAY_PREFERENCE_MS = 10 * 60 * 60 * 1000;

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

export function relayedAssetUrl(url: string): string {
  return isRelayableAssetUrl(url) ? `${ASSET_RELAY_PATH}?u=${encodeURIComponent(url)}` : url;
}

let relayUntil: number | null = null;
const listeners = new Set<() => void>();

function readStoredUntil(): number {
  try {
    const value = Number(window.localStorage.getItem(RELAY_PREFERENCE_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

/** True once a direct link failed and the relay worked around it, for this browser, until it lapses. */
export function assetRelayPreferred(now = Date.now()): boolean {
  if (typeof window === "undefined") return false;
  if (relayUntil === null) relayUntil = readStoredUntil();
  return relayUntil > now;
}

/** The link to load: through the relay while this browser prefers it, otherwise as signed. */
export function deliverableAssetUrl(url: string): string {
  return assetRelayPreferred() ? relayedAssetUrl(url) : url;
}

/** Switches every relayable image in this browser to the relay; the first switch is counted once. */
export function preferAssetRelay(reason: "image" | "fetch" | "pdf", failedUrl: string) {
  if (typeof window === "undefined") return;
  const wasPreferred = assetRelayPreferred();
  relayUntil = Date.now() + RELAY_PREFERENCE_MS;
  try { window.localStorage.setItem(RELAY_PREFERENCE_KEY, String(relayUntil)); } catch { /* private mode: memory only */ }
  if (wasPreferred) return;
  trackProductEvent("asset_relay_enabled", { reason, host: assetHost(failedUrl) });
  for (const listener of listeners) listener();
}

export function subscribeAssetRelay(listener: () => void) {
  listeners.add(listener);
  // Another tab switching over applies here too.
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

/**
 * Fetches a signed asset, retrying once through the relay when the direct request can't connect.
 * An HTTP error (an expired or missing object) is returned as is: the relay would get the same answer.
 */
export async function fetchWithAssetRelay(url: string, init: RequestInit, fetcher: Fetcher = fetch): Promise<Response> {
  const first = deliverableAssetUrl(url);
  try {
    return await fetcher(first, init);
  } catch (error) {
    if (first !== url || !isRelayableAssetUrl(url) || (error instanceof DOMException && error.name === "AbortError")) throw error;
    preferAssetRelay("fetch", url);
    return fetcher(relayedAssetUrl(url), init);
  }
}

/** Test hook: forget the cached preference. */
export function resetAssetRelayForTests() {
  relayUntil = null;
  listeners.clear();
}

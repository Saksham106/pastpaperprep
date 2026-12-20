import "server-only";

import { QUESTION_ASSET_BUCKET } from "@/lib/assets";

type RelayEnv = Record<string, string | undefined>;

export type RelayUpstream = { url: URL; contentType: "image/webp" | "application/json" };

/**
 * The upstream a relay request may fetch: only a signed link into our own private bucket, on our own
 * R2 account or Supabase project. Anything else (another host, bucket or object type) is refused, so
 * the route can't be used to fetch arbitrary URLs. The served type comes from the object name.
 */
export function relayUpstream(raw: string | null, env: RelayEnv = process.env): RelayUpstream | null {
  if (!raw || raw.length > 4096) return null;
  // Checked before parsing too: the URL parser resolves "%2e%2e" segments away silently.
  const rawPath = raw.split(/[?#]/, 1)[0];
  if (rawPath.includes("..") || /%2e|%2f|%5c/i.test(rawPath)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return null;
  const path = url.pathname;
  if (path.includes("..") || /%2e|%2f|%5c/i.test(path)) return null;
  const contentType = path.endsWith(".webp") ? "image/webp" : path.endsWith(".json") ? "application/json" : null;
  if (!contentType) return null;

  const account = env.R2_ACCOUNT_ID?.trim().toLowerCase();
  const bucket = env.R2_BUCKET_NAME?.trim();
  if (account && /^[a-f0-9]{32}$/.test(account) && bucket && url.hostname === `${account}.r2.cloudflarestorage.com`) {
    if (!path.startsWith(`/${bucket}/`) || !url.searchParams.has("X-Amz-Signature")) return null;
    return { url, contentType };
  }

  let supabaseHost: string | null = null;
  try {
    const supabase = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (supabase.protocol === "https:") supabaseHost = supabase.hostname;
  } catch { /* not configured */ }
  if (supabaseHost && url.hostname === supabaseHost) {
    if (!path.startsWith(`/storage/v1/object/sign/${QUESTION_ASSET_BUCKET}/`) || !url.searchParams.has("token")) return null;
    return { url, contentType };
  }
  return null;
}

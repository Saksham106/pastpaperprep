import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { HELPER_GUEST_NETWORK_WEEKLY_MESSAGES, HELPER_GUEST_WEEKLY_MESSAGES } from "@/lib/helper/credits";
import { createAdminClient } from "@/lib/supabase/admin";

// Pepper for signed-out visitors. A guest is a random id in an httpOnly cookie; the allowance is counted per id and per
// network. Both reach the database only as HMAC hashes (server secret, fixed prefix), never as the id or the address.

export const HELPER_GUEST_COOKIE = "ppp_pepper_guest";
const GUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const YEAR_SECONDS = 365 * 24 * 60 * 60;

export type HelperGuestKeys = { guestKey: string; networkKey: string };
export type HelperGuestCharge = { weekStart: string; usageDate: string };
export type HelperGuestAllowanceResult =
  | { status: "ok"; left: number; charge: HelperGuestCharge }
  | { status: "limit"; reason: "guest" | "network" }
  | { status: "busy" } | { status: "disabled" } | { status: "error" };

/** The guest id from the request's cookie, or a new one (then `isNew`, and the reply sets the cookie). */
export function guestIdFrom(cookieValue: string | undefined): { id: string; isNew: boolean } {
  const value = cookieValue?.trim().toLowerCase();
  return value && GUEST_ID.test(value) ? { id: value, isNew: false } : { id: randomUUID(), isNew: true };
}

export function guestCookieHeader(id: string): string {
  return `${HELPER_GUEST_COOKIE}=${id}; Path=/api/helper; Max-Age=${YEAR_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

/** The caller's address as Vercel reports it (its own header first, which a client can't set). */
export function requestNetwork(headers: Headers): string {
  const first = (value: string | null) => value?.split(",")[0]?.trim() || null;
  return (first(headers.get("x-vercel-forwarded-for")) ?? first(headers.get("x-real-ip")) ?? first(headers.get("x-forwarded-for")) ?? "unknown").slice(0, 64);
}

/** Null without the server secret: then guests can't use Pepper (the panel falls back to sign-in). */
export function helperGuestKeys(guestId: string, network: string, secret = process.env.SUPABASE_SECRET_KEY): HelperGuestKeys | null {
  if (!secret) return null;
  const hash = (kind: string, value: string) => createHmac("sha256", secret).update(`ppp-pepper-guest-v1:${kind}:${value}`).digest("hex");
  return { guestKey: hash("guest", guestId), networkKey: hash("network", network) };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Counts one message for the guest; nothing is counted unless the status is "ok". */
export async function consumeHelperGuest(keys: HelperGuestKeys): Promise<HelperGuestAllowanceResult> {
  try {
    const { data, error } = await createAdminClient().rpc("consume_helper_guest", {
      p_guest_key: keys.guestKey,
      p_network_key: keys.networkKey,
      p_guest_limit: HELPER_GUEST_WEEKLY_MESSAGES,
      p_network_limit: HELPER_GUEST_NETWORK_WEEKLY_MESSAGES,
    });
    if (error) return { status: "error" };
    const result = data as Record<string, unknown> | null;
    if (result?.status === "ok" && typeof result.left === "number" && Number.isSafeInteger(result.left) && result.left >= 0
      && typeof result.week_start === "string" && DATE.test(result.week_start) && typeof result.usage_date === "string" && DATE.test(result.usage_date)) {
      return { status: "ok", left: Math.min(result.left, HELPER_GUEST_WEEKLY_MESSAGES), charge: { weekStart: result.week_start, usageDate: result.usage_date } };
    }
    if (result?.status === "limit" && (result.reason === "guest" || result.reason === "network")) return { status: "limit", reason: result.reason };
    if (result?.status === "busy" || result?.status === "disabled") return { status: result.status };
    return { status: "error" };
  } catch {
    return { status: "error" };
  }
}

/** Gives back a message whose reply never reached the guest. */
export async function releaseHelperGuest(keys: HelperGuestKeys, charge: HelperGuestCharge): Promise<void> {
  try {
    await createAdminClient().rpc("release_helper_guest", {
      p_guest_key: keys.guestKey, p_network_key: keys.networkKey, p_week_start: charge.weekStart, p_usage_date: charge.usageDate,
    });
  } catch {
    // A lost refund costs the guest one message at worst.
  }
}

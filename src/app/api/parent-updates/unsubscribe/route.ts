import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const TOKEN = /^[A-Za-z0-9_-]{32,64}$/;

/**
 * Unsubscribe. Mail apps send the RFC 8058 one-click POST here (token in the query); the stop page
 * posts JSON. Works even when the feature is switched off, and always answers the same way, so it
 * reveals nothing about which tokens exist.
 */
async function handlePOST(request: Request) {
  let token = new URL(request.url).searchParams.get("t");
  if (!token && request.headers.get("content-type")?.includes("application/json")) {
    const body = await request.json().catch(() => null) as { token?: unknown } | null;
    token = body && typeof body.token === "string" ? body.token : null;
  }
  if (!token || !TOKEN.test(token)) return NextResponse.json({ error: "This link is not valid" }, { status: 400, headers: NO_STORE });
  const { error } = await createAdminClient().from("parent_updates")
    .update({ status: "stopped", stopped_by: "parent", stopped_at: new Date().toISOString(), confirm_token_hash: null, updated_at: new Date().toISOString() })
    .eq("unsubscribe_token", token).neq("status", "stopped");
  if (error) throw error;
  return NextResponse.json({ unsubscribed: true }, { headers: NO_STORE });
}

export const POST = withFailureReporting("/api/parent-updates/unsubscribe", handlePOST);

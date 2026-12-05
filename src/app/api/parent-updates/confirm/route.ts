import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { hashParentToken, PARENT_TOKEN } from "@/lib/parent-pay";
import { parentUpdatesMode } from "@/lib/parent-updates";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

/** The parent's Confirm button (a POST, so mail scanners that open links can't confirm). */
async function handlePOST(request: Request) {
  if (parentUpdatesMode() === "off") return NextResponse.json({ error: "Not available" }, { status: 404, headers: NO_STORE });
  const body = await request.json().catch(() => null) as { token?: unknown } | null;
  const token = body && typeof body === "object" && !Array.isArray(body) ? body.token : null;
  if (typeof token !== "string" || !PARENT_TOKEN.test(token)) return NextResponse.json({ error: "This link is not valid" }, { status: 400, headers: NO_STORE });
  const { data, error } = await createAdminClient().rpc("confirm_parent_updates", { p_confirm_token_hash: hashParentToken(token) });
  if (error) throw error;
  return data === true
    ? NextResponse.json({ confirmed: true }, { headers: NO_STORE })
    : NextResponse.json({ error: "This link has expired or was already used." }, { status: 410, headers: NO_STORE });
}

export const POST = withFailureReporting("/api/parent-updates/confirm", handlePOST);

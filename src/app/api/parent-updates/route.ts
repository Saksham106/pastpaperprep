import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { cleanDisplayName, cleanParentEmail, hashParentToken, maskParentEmail, newParentToken, sameAddress } from "@/lib/parent-pay";
import { buildConfirmEmail, parentUpdatesMode } from "@/lib/parent-updates";
import { parentSiteUrl } from "@/lib/parent-updates-server";
import { validTimeZone } from "@/lib/practice-progress";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendTransactionalEmail, transactionalEmailConfig } from "@/lib/transactional-email";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

async function signedInStudent() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.email ? user : null;
}

type Row = { parent_email: string; display_name: string; status: "pending" | "active" | "paused" | "stopped"; requested_at: string };

const view = (row: Row | null) => row && row.status !== "stopped"
  ? { status: row.status === "pending" && Date.parse(row.requested_at) < Date.now() - 7 * 86_400_000 ? "expired" : row.status, parentEmail: maskParentEmail(row.parent_email), name: row.display_name }
  : null;

/** The student's own setting, for the card on /progress. */
async function handleGET() {
  if (parentUpdatesMode() === "off") return json({ enabled: false });
  const user = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  const { data, error } = await createAdminClient().from("parent_updates").select("parent_email, display_name, status, requested_at").eq("user_id", user.id).maybeSingle();
  if (error) return json({ error: "Status unavailable" }, 503);
  return json({ enabled: true, update: view(data as Row | null) });
}

/** Ask a parent to confirm weekly updates. Nothing is sent to them weekly until they press Confirm. */
async function handlePOST(request: Request) {
  if (parentUpdatesMode() === "off") return json({ error: "Not available" }, 404);
  const user = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  if (!user.email_confirmed_at) return json({ error: "Confirm your own email first", code: "UNCONFIRMED" }, 403);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request" }, 400);
  const input = body as Record<string, unknown>;
  const parentEmail = cleanParentEmail(input.parentEmail);
  if (!parentEmail) return json({ error: "Check the parent's email", code: "BAD_EMAIL" }, 400);
  if (sameAddress(parentEmail, user.email!)) return json({ error: "Use your parent's email, not your own", code: "OWN_EMAIL" }, 400);
  const name = cleanDisplayName(input.studentName);
  if (!name) return json({ error: "Add your first name, letters only", code: "BAD_NAME" }, 400);
  const timeZone = validTimeZone(typeof input.timeZone === "string" ? input.timeZone : null);
  const emailConfig = transactionalEmailConfig();
  if (!emailConfig) return json({ error: "Email isn't available right now" }, 503);

  const confirmToken = newParentToken();
  const confirmHash = hashParentToken(confirmToken);
  const admin = createAdminClient();
  const { data: outcome, error } = await admin.rpc("request_parent_updates", {
    p_user_id: user.id, p_parent_email: parentEmail, p_display_name: name, p_time_zone: timeZone,
    p_confirm_token_hash: confirmHash, p_unsubscribe_token: newParentToken(),
  });
  if (error) throw error;
  if (outcome === "limit") return json({ error: "You've sent 3 confirmation emails this week. Try again later.", code: "LIMIT" }, 429);
  if (outcome === "parent_stopped") return json({ error: "That parent turned these emails off, so we won't ask them again.", code: "PARENT_STOPPED" }, 409);
  if (outcome === "already_active") return json({ update: { status: "active", parentEmail: maskParentEmail(parentEmail), name } });
  if (outcome !== "ok") throw new Error("Unexpected parent update outcome");

  const message = buildConfirmEmail({ to: parentEmail, name, confirmUrl: `${parentSiteUrl()}/parent-updates/confirm/${confirmToken}` });
  const sent = await sendTransactionalEmail({ ...message, idempotencyKey: `parent-updates-confirm-${confirmHash.slice(0, 40)}` }, emailConfig);
  if (!sent.ok && sent.outcome === "rejected") {
    // Definitely not sent: end the request, give the attempt back, and let the student fix the address.
    await admin.rpc("fail_parent_update_confirm", { p_user_id: user.id, p_confirm_token_hash: confirmHash });
    return json({ error: "We couldn't send the email. Check the address and try again.", code: "EMAIL_FAILED" }, 502);
  }
  // "unknown" (a timeout): it may well have gone, so wait, with a way to try again.
  return json({ update: { status: "pending", parentEmail: maskParentEmail(parentEmail), name }, emailed: sent.ok ? "sent" : "unknown" });
}

/** Stop sending (the student). */
async function handleDELETE() {
  if (parentUpdatesMode() === "off") return json({ error: "Not available" }, 404);
  const user = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  const { error } = await createAdminClient().from("parent_updates")
    .update({ status: "stopped", stopped_by: "student", stopped_at: new Date().toISOString(), confirm_token_hash: null, updated_at: new Date().toISOString() })
    .eq("user_id", user.id).neq("status", "stopped");
  if (error) throw error;
  return json({ update: null });
}

/** Turn a paused update (3 quiet weeks) back on. The parent already confirmed this address. */
async function handlePATCH() {
  if (parentUpdatesMode() === "off") return json({ error: "Not available" }, 404);
  const user = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  const { data, error } = await createAdminClient().from("parent_updates")
    .update({ status: "active", empty_weeks: 0, stopped_by: null, stopped_at: null, updated_at: new Date().toISOString() })
    .eq("user_id", user.id).eq("status", "paused").not("confirmed_at", "is", null)
    .select("parent_email, display_name, status, requested_at");
  if (error) throw error;
  return json({ update: view((data?.[0] ?? null) as Row | null) });
}

export const GET = withFailureReporting("/api/parent-updates", handleGET);
export const POST = withFailureReporting("/api/parent-updates", handlePOST);
export const DELETE = withFailureReporting("/api/parent-updates", handleDELETE);
export const PATCH = withFailureReporting("/api/parent-updates", handlePATCH);

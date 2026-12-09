import { NextResponse } from "next/server";
import { ExamPassInputError } from "@/lib/exam-pass";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import {
  buildParentPayEmail, cleanDisplayName, cleanParentEmail, describeParentPlan, hashParentToken, maskParentEmail, newParentToken,
  isPassSnapshot, PARENT_PASS_DAILY_CAP, parentPayLinkEnabled, parentPlanBankSlugs, resolveParentPlan, sameAddress,
} from "@/lib/parent-pay";
import { snapshotOf } from "@/lib/parent-pay-checkout";
import { hasPaidAccess, LINK_COLUMNS, settleLinkFromStripe, sweepParentSessions, type ParentLinkView, type SettledStatus } from "@/lib/parent-pay-server";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { parentTestimonials } from "@/lib/testimonials";
import { sendTransactionalEmail, transactionalEmailConfig } from "@/lib/transactional-email";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

const PLAN_ERRORS = new Set([
  "Unknown billing interval", "Unknown billing product", "Bank selection must be an array", "Unknown bank", "Duplicate bank",
  "Select at least one bank", "Select at least two banks", "Select no more than five banks", "Bank is not available for checkout",
]);

async function signedInStudent() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user: user?.email ? user : null };
}

function linkView(link: ParentLinkView, status: SettledStatus) {
  const snapshot = snapshotOf(link);
  return {
    status,
    plan: snapshot ? describeParentPlan(snapshot) : null,
    parentEmail: link.parent_email_masked,
    expiresAt: link.expires_at,
  };
}

/** The student's open (or just-paid) link and their pass, for the sheet and the account row. */
async function handleGET() {
  if (!parentPayLinkEnabled()) return json({ enabled: false });
  const { user } = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  const admin = createAdminClient();
  const [links, pass] = await Promise.all([
    admin.from("parent_pay_links").select(LINK_COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(1),
    admin.from("parent_access_passes").select("expires_at, revoked_at").eq("user_id", user.id).maybeSingle(),
  ]);
  if (links.error || pass.error) return json({ error: "Status unavailable" }, 503);
  const latest = (links.data?.[0] ?? null) as ParentLinkView | null;
  let link = null;
  if (latest) {
    let status: SettledStatus = latest.status;
    if (isStripeBillingEnabled()) {
      const stripe = createStripeClient(getStripeConfig().secretKey);
      // A cancelled or replaced link can still have been paid by a parent who was already at checkout.
      if (status !== "paid" && (status === "open" || latest.checkout_session_id)) {
        try { status = await settleLinkFromStripe(admin, stripe, latest); } catch { /* show it as it is */ }
      }
      await sweepParentSessions(admin, stripe, user.id);
    }
    if (status === "open" || status === "paid" || status === "settling") link = linkView(latest, status);
  }
  const passActive = pass.data && !pass.data.revoked_at && Date.parse(pass.data.expires_at) > Date.now();
  return json({ enabled: true, link, pass: passActive ? { expiresAt: pass.data!.expires_at } : null, passUsed: Boolean(pass.data) });
}

/** Make a link (closing any open one), optionally email it, and start the pass when the account qualifies. */
async function handlePOST(request: Request) {
  if (!parentPayLinkEnabled()) return json({ error: "Not available", code: "PARENT_PAY_OFF" }, 404);
  const { supabase, user } = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  if (!isStripeBillingEnabled()) return json({ error: "Billing is not available yet", code: "BILLING_UNAVAILABLE" }, 503);

  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request" }, 400);
  const input = body as Record<string, unknown>;

  const config = getStripeConfig();
  let snapshot;
  try {
    snapshot = resolveParentPlan(input.productId, input.interval, input.selectedBankIds, config, process.env, input.passSession);
  } catch (error) {
    if (error instanceof ExamPassInputError) return json({ error: error.message }, 400);
    if (error instanceof Error && PLAN_ERRORS.has(error.message)) return json({ error: error.message }, 400);
    throw error;
  }
  const parentEmail = input.parentEmail === undefined || input.parentEmail === "" ? null : cleanParentEmail(input.parentEmail);
  if (input.parentEmail !== undefined && input.parentEmail !== "" && !parentEmail) return json({ error: "Check the parent's email", code: "BAD_EMAIL" }, 400);
  if (parentEmail && sameAddress(parentEmail, user.email!)) return json({ error: "Use your parent's email, not your own", code: "OWN_EMAIL" }, 400);
  const displayName = input.studentName === undefined || input.studentName === "" ? null : cleanDisplayName(input.studentName);
  if (input.studentName !== undefined && input.studentName !== "" && !displayName) return json({ error: "Use letters only for your name", code: "BAD_NAME" }, 400);

  // First purchases only: anyone already paying edits their plan from the account page.
  if (await hasPaidAccess(supabase, user.id)) return json({ error: "You already have a plan. Manage it from your account.", code: "HAS_PLAN" }, 409);

  const token = newParentToken();
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("create_parent_pay_link", {
    p_user_id: user.id,
    p_token_hash: hashParentToken(token),
    p_product_id: snapshot.productId,
    p_interval: snapshot.interval,
    p_bank_ids: snapshot.selectedBankIds,
    p_display_name: displayName,
    p_parent_email_masked: parentEmail ? maskParentEmail(parentEmail) : null,
    p_daily_pass_cap: PARENT_PASS_DAILY_CAP,
    // Only pass links send a session, so subscription links never depend on the newer function signature.
    ...(isPassSnapshot(snapshot) ? { p_pass_session: snapshot.passSession } : {}),
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] as { link_id: string; link_expires_at: string; pass_expires_at: string | null; replaced_session_id: string | null } | undefined : undefined;
  if (!row?.link_id) throw new Error("Parent pay link was not created");
  // The replaced link's session (and any earlier one still unconfirmed) must not stay payable. A failure is
  // retried on the next status read or cancel; a parent paying an old link still pays for this same student.
  if (row.replaced_session_id) await sweepParentSessions(admin, createStripeClient(config.secretKey), user.id);

  const url = `${config.siteUrl}/pay/${token}`;
  const plan = describeParentPlan(snapshot);
  let emailed: "sent" | "limit" | "failed" | null = null;
  if (parentEmail) {
    const emailConfig = transactionalEmailConfig();
    const { data: claimed, error: claimError } = await admin.rpc("claim_parent_pay_email", { p_user_id: user.id, p_link_id: row.link_id });
    if (claimError || !emailConfig) emailed = "failed";
    else if (claimed !== true) emailed = "limit";
    else {
      const message = buildParentPayEmail({ to: parentEmail, studentName: displayName, plan, url, expiresAt: new Date(row.link_expires_at), quote: parentTestimonials(parentPlanBankSlugs(snapshot))[0] ?? null });
      const result = await sendTransactionalEmail({ ...message, idempotencyKey: `parent-pay-${row.link_id}` }, emailConfig);
      emailed = result.ok ? "sent" : "failed";
    }
  }
  return json({
    url,
    plan,
    expiresAt: row.link_expires_at,
    pass: row.pass_expires_at ? { expiresAt: row.pass_expires_at } : null,
    emailed,
    parentEmail: parentEmail ? maskParentEmail(parentEmail) : null,
  });
}

async function handleDELETE() {
  if (!parentPayLinkEnabled()) return json({ error: "Not available" }, 404);
  const { user } = await signedInStudent();
  if (!user) return json({ error: "Authentication required" }, 401);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("cancel_parent_pay_link", { p_user_id: user.id });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] as { cancelled: boolean; checkout_session_id: string | null } | undefined : undefined;
  // Done only once Stripe confirms every closed link's checkout is closed. A retry (even after the link
  // itself is already cancelled) picks up where this one failed.
  if (isStripeBillingEnabled() && !await sweepParentSessions(admin, createStripeClient(getStripeConfig().secretKey), user.id)) {
    return json({ error: "Couldn't close the checkout yet. Try again in a minute.", code: "CHECKOUT_STILL_OPEN" }, 503);
  }
  return json({ cancelled: row?.cancelled === true });
}

export const GET = withFailureReporting("/api/parent-pay/link", handleGET);
export const POST = withFailureReporting("/api/parent-pay/link", handlePOST);
export const DELETE = withFailureReporting("/api/parent-pay/link", handleDELETE);

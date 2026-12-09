import { ExamPassInputError, examPassSession, type ResolvedExamPass } from "@/lib/exam-pass";
import { buildExamPassSessionParams } from "@/lib/exam-pass-checkout";
import { isPassSnapshot, type ParentPlanSnapshot, type ParentSubscriptionSnapshot } from "@/lib/parent-pay";

/**
 * The parent's "Continue to secure checkout". Unauthenticated: the 256-bit token is the only key, and
 * everything else (the student, the plan, the price) comes from our records. All I/O is injected.
 *
 * Order: link still open → reuse its live session (a pass only at today's price) → student still has no plan → shared
 * checkout reservation → customer → expire open sessions → no conflicting Stripe billing → confirm under the reservation → create the
 * session on the student's own customer → remember it on the link → release the reservation.
 * The session never outlives the link, and one created while the link was being cancelled is expired.
 */

export type ParentLinkRow = {
  id: string;
  user_id: string;
  product_id: string;
  billing_interval: string;
  selected_bank_ids: string[] | null;
  /** Exam pass links only: the exam session ("may-jun-2027"). */
  pass_session?: string | null;
  status: "open" | "paid" | "cancelled" | "expired";
  expires_at: string;
  checkout_session_id: string | null;
};

export type CheckoutSessionLike = {
  id: string;
  status: "open" | "complete" | "expired" | null;
  payment_status?: string | null;
  url: string | null;
  expires_at: number;
  /** What the session charges (one-time sessions); compared with today's pass quote before reuse. */
  amount_total?: number | null;
  metadata?: Record<string, string> | null;
};

export type ParentCheckoutDeps = {
  findLink(tokenHash: string): Promise<ParentLinkRow | null>;
  /** Compare-and-swap on the link's status; true when the row changed. Only "paid" once Stripe and access agree. */
  closeLink(linkId: string, status: "paid" | "expired"): Promise<boolean>;
  /** Records the session on the link (even a closed one, for the sweep); true while the link is still open. */
  attachSession(linkId: string, sessionId: string): Promise<boolean>;
  retrieveSession(sessionId: string): Promise<CheckoutSessionLike>;
  student(userId: string): Promise<{ email: string } | null>;
  /** Paid access the student already has (passes excluded). Throws when it can't be read. */
  studentHasPaidAccess(userId: string): Promise<boolean>;
  reserve(userId: string, intentId: string): Promise<boolean>;
  confirm(userId: string, intentId: string): Promise<boolean>;
  release(userId: string, intentId: string): Promise<void>;
  customerFor(userId: string, email: string): Promise<string>;
  /** Any subscription that isn't canceled or incomplete_expired, or an unsettled Lifetime payment. */
  hasConflictingBilling(customerId: string, userId: string): Promise<boolean>;
  /** Expires every open session on the customer; throws when one can't be expired (it was paid meanwhile). */
  expireOpenSessions(customerId: string): Promise<void>;
  referralCode(userId: string): Promise<string | null>;
  price(snapshot: ParentSubscriptionSnapshot): { priceId: string; quantity: number };
  /** An exam pass link's pass, priced now; throws ExamPassInputError once its session is off sale. */
  pass(snapshot: Extract<ParentPlanSnapshot, { interval: "one_time" }>): ResolvedExamPass;
  createSession(params: Record<string, unknown>, idempotencyKey: string): Promise<{ id: string; url: string | null }>;
  /** Best effort; never throws. */
  expireSession(sessionId: string): Promise<void>;
  newIntentId(): string;
  now(): number;
};

export type ParentCheckoutResult =
  | { kind: "redirect"; url: string }
  | { kind: "paid" }
  /** Stripe says complete, but the payment or the student's access hasn't landed yet. */
  | { kind: "settling" }
  | { kind: "closed"; reason: "not_found" | "expired" | "cancelled" | "paid" }
  | { kind: "unavailable"; reason: "has_plan" | "busy" | "billing" | "no_student" | "pass_closed" };

const BANK_PRODUCT = /^bank_[a-z0-9_]{1,60}$/;
// Stripe accepts a Checkout expiry between 30 minutes and 24 hours from now.
const MIN_SESSION_SECONDS = 31 * 60;
const MAX_SESSION_SECONDS = 23 * 60 * 60 + 55 * 60;

/** The session ends with the link (within Stripe's 30 min–24 h window). */
export function sessionExpiry(linkExpiresAt: string, nowMs: number): number {
  const now = Math.floor(nowMs / 1000);
  const link = Math.floor(Date.parse(linkExpiresAt) / 1000);
  return Math.max(now + MIN_SESSION_SECONDS, Math.min(link, now + MAX_SESSION_SECONDS));
}

export function snapshotOf(link: ParentLinkRow): ParentPlanSnapshot | null {
  if (link.billing_interval === "one_time") {
    const session = examPassSession(link.pass_session);
    const banks = [...(link.selected_bank_ids ?? [])];
    if (!session) return null;
    if (link.product_id === "exam_pass_all" && banks.length === 0) return { productId: "exam_pass_all", interval: "one_time", passSession: session.id, selectedBankIds: [] };
    if (link.product_id === "exam_pass_banks" && banks.length >= 1) return { productId: "exam_pass_banks", interval: "one_time", passSession: session.id, selectedBankIds: banks };
    return null;
  }
  const interval = link.billing_interval === "monthly" || link.billing_interval === "annual" ? link.billing_interval : null;
  const productId = link.product_id === "bundle_all" || link.product_id === "bundle_custom" || BANK_PRODUCT.test(link.product_id) ? link.product_id as ParentSubscriptionSnapshot["productId"] : null;
  if (!interval || !productId) return null;
  return { productId, interval, selectedBankIds: [...(link.selected_bank_ids ?? [])] };
}

/** True when a pass link's open session no longer charges today's quote (a pass gets cheaper each month, or went off sale). */
function passQuoteChanged(deps: ParentCheckoutDeps, link: ParentLinkRow, session: CheckoutSessionLike): boolean {
  const snapshot = snapshotOf(link);
  if (!snapshot || !isPassSnapshot(snapshot)) return false;
  try {
    const pass = deps.pass(snapshot);
    return session.amount_total !== pass.amountCents || session.metadata?.pass_months !== String(pass.months);
  } catch (error) {
    if (error instanceof ExamPassInputError) return true;
    throw error;
  }
}

export async function startParentCheckout(deps: ParentCheckoutDeps, input: { tokenHash: string; token: string; siteUrl: string }): Promise<ParentCheckoutResult> {
  const link = await deps.findLink(input.tokenHash);
  if (!link) return { kind: "closed", reason: "not_found" };
  if (link.status !== "open") return { kind: "closed", reason: link.status };
  const nowSeconds = Math.floor(deps.now() / 1000);

  // A session this link already started: reuse it while it's usable; a paid one closes the link.
  if (link.checkout_session_id) {
    const existing = await deps.retrieveSession(link.checkout_session_id);
    if (existing.metadata?.parent_link_id !== link.id || existing.metadata?.user_id !== link.user_id) return { kind: "unavailable", reason: "billing" };
    if (existing.status === "complete") {
      if (existing.payment_status !== "paid" || !await deps.studentHasPaidAccess(link.user_id)) return { kind: "settling" };
      await deps.closeLink(link.id, "paid");
      return { kind: "paid" };
    }
    if (existing.status === "open" && existing.url && existing.expires_at > nowSeconds + 120 && Date.parse(link.expires_at) > deps.now()) {
      // Access can change while a session is open (a complimentary grant, say): never send a parent to pay twice.
      if (await deps.studentHasPaidAccess(link.user_id)) {
        await deps.expireSession(existing.id);
        return { kind: "unavailable", reason: "has_plan" };
      }
      if (!passQuoteChanged(deps, link, existing)) return { kind: "redirect", url: existing.url };
      // The pay page shows today's price, so an older pass session is replaced rather than resumed. Only once Stripe
      // confirms it expired: one paid meanwhile is settling, and one that won't expire must not get a twin.
      await deps.expireSession(existing.id);
      const replaced = await deps.retrieveSession(existing.id);
      if (replaced.status === "complete") return { kind: "settling" };
      if (replaced.status !== "expired") return { kind: "unavailable", reason: "busy" };
    }
  }
  if (Date.parse(link.expires_at) <= deps.now()) {
    await deps.closeLink(link.id, "expired");
    return { kind: "closed", reason: "expired" };
  }

  const snapshot = snapshotOf(link);
  if (!snapshot) return { kind: "unavailable", reason: "billing" };
  const student = await deps.student(link.user_id);
  if (!student) return { kind: "unavailable", reason: "no_student" };
  if (await deps.studentHasPaidAccess(link.user_id)) return { kind: "unavailable", reason: "has_plan" };
  // An exam pass is priced now (the months left today), exactly as the student's own pass checkout would.
  let pass: ResolvedExamPass | null = null;
  if (isPassSnapshot(snapshot)) {
    try {
      pass = deps.pass(snapshot);
    } catch (error) {
      if (error instanceof ExamPassInputError) return { kind: "unavailable", reason: "pass_closed" };
      throw error;
    }
  }

  const intentId = deps.newIntentId();
  if (!await deps.reserve(link.user_id, intentId)) return { kind: "unavailable", reason: "busy" };
  // Kept (not released) when Stripe may have created a session we didn't hear back about; it lapses on its own.
  let keepLease = false;
  try {
    const customerId = await deps.customerFor(link.user_id, student.email);
    // Open sessions first (as the student's own pass checkout does): one paid while we look would otherwise slip past
    // both reads. Expiring throws if it was paid meanwhile, and the billing read below then sees the payment.
    await deps.expireOpenSessions(customerId);
    if (await deps.hasConflictingBilling(customerId, link.user_id)) return { kind: "unavailable", reason: "billing" };
    if (!await deps.confirm(link.user_id, intentId)) return { kind: "unavailable", reason: "has_plan" };
    // The student may have cancelled or replaced the link since we first read it.
    const current = await deps.findLink(input.tokenHash);
    if (!current || current.id !== link.id || current.status !== "open") return { kind: "closed", reason: current?.status === "paid" ? "paid" : "cancelled" };

    const payUrl = `${input.siteUrl}/pay/${input.token}`;
    const expiresAt = sessionExpiry(link.expires_at, deps.now());
    let params: Record<string, unknown>;
    if (pass) {
      // The student's own pass checkout builds the same session, so the webhook verifies and grants it as any pass.
      const base = buildExamPassSessionParams({ userId: link.user_id, customerId, pass, intentId, successUrl: `${payUrl}?paid=1`, cancelUrl: payUrl });
      const metadata = { ...base.metadata as Record<string, string>, parent_link_id: link.id };
      params = { ...base, expires_at: expiresAt, metadata, payment_intent_data: { ...base.payment_intent_data, metadata } };
    } else {
      const plan = snapshot as ParentSubscriptionSnapshot;
      const { priceId, quantity } = deps.price(plan);
      const referralCode = await deps.referralCode(link.user_id);
      const selected = plan.productId === "bundle_custom" ? JSON.stringify(plan.selectedBankIds) : undefined;
      // The same metadata the normal checkout writes, so the webhook grants exactly as it does today.
      const subscriptionMetadata: Record<string, string> = plan.productId === "bundle_custom"
        ? { user_id: link.user_id, product_id: plan.productId, selected_bank_ids: selected!, billing_interval: plan.interval, price_id: priceId }
        : { user_id: link.user_id, product_id: plan.productId };
      if (referralCode) subscriptionMetadata.referral_code = referralCode;
      subscriptionMetadata.parent_link_id = link.id;
      const metadata: Record<string, string> = {
        user_id: link.user_id,
        product_id: plan.productId,
        ...(selected ? { selected_bank_ids: selected } : {}),
        billing_interval: plan.interval,
        price_id: priceId,
        ...(referralCode ? { referral_code: referralCode } : {}),
        parent_link_id: link.id,
      };
      params = {
        mode: "subscription",
        customer: customerId,
        client_reference_id: link.user_id,
        line_items: [{ price: priceId, quantity }],
        success_url: `${payUrl}?paid=1`,
        cancel_url: payUrl,
        allow_promotion_codes: true,
        expires_at: expiresAt,
        subscription_data: { metadata: subscriptionMetadata },
        metadata,
      };
    }
    keepLease = true;
    const session = await deps.createSession(params, `pastpaperprep-parent-checkout-${intentId}`);
    keepLease = false;
    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    if (!await deps.attachSession(link.id, session.id)) {
      // Cancelled while we were creating it: the parent must not be able to pay.
      await deps.expireSession(session.id);
      return { kind: "closed", reason: "cancelled" };
    }
    return { kind: "redirect", url: session.url };
  } finally {
    // Like the normal checkout, the lease covers only the checks and the create, not the open session.
    if (!keepLease) await deps.release(link.user_id, intentId);
  }
}

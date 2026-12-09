import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { hashParentToken, PARENT_TOKEN, parentPayLinkEnabled } from "@/lib/parent-pay";
import { startParentCheckout } from "@/lib/parent-pay-checkout";
import { liveParentCheckoutDeps } from "@/lib/parent-pay-server";
import { createStripeClient } from "@/lib/stripe";
import { getStripeConfig, isStripeBillingEnabled } from "@/lib/stripe-config";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

const UNAVAILABLE_COPY = {
  has_plan: "This plan is already paid for. Nothing more is needed.",
  busy: "A checkout is already in progress. Try again in a minute.",
  billing: "This link can't be paid right now. Ask for a new one.",
  no_student: "This link is no longer valid.",
  pass_closed: "Exam passes for this session are no longer on sale. Ask for a new link.",
} as const;

/** The parent's button on /pay/<token>. No sign-in: the token is the key; everything else is ours. */
async function handlePOST(request: Request) {
  if (!parentPayLinkEnabled()) return json({ error: "Not available" }, 404);
  if (!isStripeBillingEnabled()) return json({ error: "Checkout is not available right now" }, 503);
  let body: unknown;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid request" }, 400);
  const token = (body as { token?: unknown }).token;
  if (typeof token !== "string" || !PARENT_TOKEN.test(token)) return json({ error: "This link is not valid" }, 400);

  const config = getStripeConfig();
  const result = await startParentCheckout(
    liveParentCheckoutDeps(createAdminClient(), createStripeClient(config.secretKey), config),
    { token, tokenHash: hashParentToken(token), siteUrl: config.siteUrl },
  );
  switch (result.kind) {
    case "redirect": return json({ url: result.url });
    case "paid": return json({ paid: true });
    case "settling": return json({ error: "Your payment is being confirmed. Refresh this page in a minute.", code: "settling" }, 409);
    case "closed": return json({ error: result.reason === "paid" ? "This plan is already paid for." : "This link has closed. Ask for a new one.", code: result.reason }, 410);
    case "unavailable": return json({ error: UNAVAILABLE_COPY[result.reason], code: result.reason }, 409);
  }
}

export const POST = withFailureReporting("/api/parent-pay/checkout", handlePOST);

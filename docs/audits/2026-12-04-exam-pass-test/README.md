# Exam pass: Stripe test-mode run, 4 December 2026

> **Prices changed after this run.** The cases below used the first fixed prices ($29 one bank, $129 All Access).
> Passes now cost the annual plan's monthly rate times the months left (see "Re-run with months-left pricing" at the
> end). The checkout, UPI, refund and dispute paths are unchanged.

Sandbox `acct_1U8Q34CrKkuSqWuM` (test mode). Nothing in live Stripe was touched. The Stripe CLI was switched to the
sandbox for this run and switched back to live afterwards.

## What ran

`e2e-script.ts.txt` (run with `npx tsx --conditions react-server`) uses the app's own code:

- `resolveExamPass` and `buildExamPassSessionParams` create a real Checkout Session.
- `fulfillExamPass` and `revokeExamPassPayment` run against the real test-mode Session, line items, PaymentIntent and
  events.

Stripe calls go through the Stripe CLI. The database is a stub that records each RPC call. The SQL functions
(`fulfill_exam_pass`, `revoke_exam_pass`) are covered by `supabase/tests/*.pglite.test.mjs`.

Setup change, sandbox only: UPI turned on in the sandbox's default payment method configuration
(`pmc_1U8Q3aCrKkuSqWuMxlHN6cuE`).

## Results

| Case | Result |
|---|---|
| 1 bank ($29), buyer in India (`+location_IN`) | Checkout offers Card and **UPI**, priced ₹2,804.09 through Adaptive Pricing (`upi-checkout-inr.jpg`) |
| Same session, UPI QR still unscanned | `payment_status: unpaid`: the webhook returns 200 and calls no RPC |
| UPI authorised | `checkout.session.completed` arrives `paid`, `amount_total` 2900 **usd** (presentment 280409 inr). `fulfillExamPass` passes every check and calls `fulfill_exam_pass` with `exam_pass_banks`, `["igcse"]`, 2900, access until `2027-06-30T23:59:59.000Z` (`upi-fulfil.json`) |
| Success redirect | `/account?checkout=pass-pending&session_id=cs_test_…` |
| Partial refund $10 | `charge.refunded` with `amount_refunded` 1000 < 2900: no revoke (the pass is kept) |
| Rest refunded | `charge.refunded` with 2900 of 2900: `revoke_exam_pass(pi, "refunded")` (`upi-revoke.json`) |
| All Access ($129), US card `4000 0000 0000 0259` | Paid. `fulfill_exam_pass` with `exam_pass_all`, no bank ids, 12900 (`all-fulfil.json`) |
| That card's automatic dispute | `charge.dispute.created`: `revoke_exam_pass(pi, "disputed")` (`all-dispute-revoke.json`) |
| Dispute on an older non-pass test payment | No RPC called; returns handled (`nonpass-revoke.json`) |

A 2-bank session (`igcse`, `ib-sl`) was created at $49 with US payment methods (card, Klarna, Link, Affirm, Cash App,
Amazon Pay). It was not paid.

## Not covered here

- **The app server and a real database.** Docker was down, and the migration can't go on production without the owner,
  so `/api/billing/pass/checkout` (reservation, plan blocks, customer lookup) and the webhook route ran in Vitest with
  mocks, not over HTTP.
- **Live-only checks:** webhook delivery to production, the live payment method configuration, and the live customer
  mapping.
- **UPI's slow path.** In the sandbox, UPI completed as `paid` on `checkout.session.completed`. A real UPI payment can
  settle later, through `checkout.session.async_payment_succeeded`. That path is unit-tested, not exercised here.
- **Live dispute outcomes.** A won dispute does not restore the pass automatically. Restore it with a manual grant.

## Re-run with months-left pricing (5 December 2026, 00:40 UTC)

Same sandbox and script (`E2E_SESSION=may-jun-2029 … create all`), after passes moved to monthly rate × months left.

| Case | Result |
|---|---|
| All Access, May/June 2029 session | Checkout shows **$558.00**, "31 months at $18 a month: access until 30 June 2029 for May/June 2029 exams". Session and product metadata carry `pass_months: "31"` |
| Paid with test card 4242 | `fulfillExamPass` returns 200 and calls `fulfill_exam_pass` with `p_months: 31`, `p_amount_cents: 55800`, `p_access_until: 2029-06-30T23:59:59Z` (`months-all-2029-fulfil.json`) |

Wrong months (fewer than were left when Stripe created the session, or a session stamped a month later) are rejected
in `exam-pass.test.ts` and `exam-pass-fulfillment.test.ts`; SQL rejects an amount that isn't rate × months, months
outside 1–36, and months that don't reach the session end (`supabase/tests/exam-pass.pglite.test.mjs`).

`pricing-pass-tab-may-jun-2029.jpg` shows the built app (`preview:agent`, 1280 px) on /pricing?plan=pass with
May/June 2029 picked: $4 / $7 / $18 a month, billed $124 / $217 / $558 once for 31 months.

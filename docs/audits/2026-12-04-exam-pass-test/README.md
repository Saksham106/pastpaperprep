# Exam pass: Stripe test-mode run, 4 December 2026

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

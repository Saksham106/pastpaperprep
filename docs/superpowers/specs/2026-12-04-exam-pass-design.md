# Exam pass (replaces Lifetime) — design

Status: draft for owner approval, 2026-12-04. Mockups: `docs/superpowers/mockups/exam-pass/`.

## Why

- Students sit one session and dislike renewals. Rivals sell one-off passes (IB Math Revision, RevisionDojo, Revision Village, Papafy).
- Lifetime ($299) has **0 purchases since launch** (checked read-only 2026-12-04: `lifetime_purchases`, `lifetime_conversions` and `lifetime_all_access` entitlements are all empty; live Stripe has no PaymentIntent with `purchase_type=lifetime`). So no holder loses anything.
- A one-time payment can use UPI. USD subscriptions are card-only for India (Adaptive Pricing drops UPI on cross-border subscriptions); India redirect→paid is 17% vs 52% elsewhere.

## Offer

Pay once, access until shortly after the exam session you pick. No renewals.

| Pass | Price | vs monthly | Why |
|---|---|---|---|
| One bank | **$29** | ≈ 4.8 months of $6 | Under annual ($48); clear "one subject, one session" buy |
| Up to 5 banks (2–5) | **$59** | ≈ 5.9 months of 2 banks ($10), 4.2 of 3 ($14) | Most builder subscribers take 2–3 banks |
| All Access | **$99** | ≈ 4 months of $25 | Stays under $100 (≈ ₹8,900 with Adaptive Pricing); a clear step up from $59; Lifetime at $299 never sold |

Monthly subscribers churn fast (≈ 46% gone by month 2), so a paid-up-front $29–$99 beats what most monthly buyers actually pay. Annual stays the better deal for anyone studying more than one session.

## Sessions (one end date per session, all boards)

| Session | Covers | Last exam | Access until | On sale |
|---|---|---|---|---|
| May/June 2027 | IB May (ends 18 May), Cambridge IGCSE/A Level June (ends 11 June), CBSE boards (Feb–Apr, Class 10 second exam May) | 11 June | **30 June 2027** | now → 15 June 2027 |
| Oct/Nov 2027 | Cambridge Oct/Nov, IB November | mid-Nov | **30 Nov 2027** | 1 Apr → 15 Nov 2027 |

- One date per session keeps copy simple ("access until 30 June 2027"); IB gets a few extra weeks, which costs nothing.
- A session opens about 7 months before its end date, so a pass never runs longer than an annual plan is worth. Until 1 April only May/June 2027 shows.
- Cambridge March (India-only) is covered by the May/June pass. Sessions live in one config list; adding 2028 is a data change.

## Pricing page (Option A, recommended)

The "Lifetime" toggle becomes **"Exam pass"**. It shows one line ("Pay once. Access until 30 June 2027."), session chips when two are on sale, and three cards that mirror the subscription cards (same bank pickers): One Bank $29, Up to 5 banks $59 (Most popular), All Access $99. Footer: "Prices in US dollars · Card, UPI and more · Secure checkout". Option B (one panel with a size switch) is cleaner but hides the comparison.

## Rules

- **One current pass per account.** Need more banks mid-pass? Email us (v1).
- **Subscribers:** a pass can be bought only when no plan renews. If one renews, the pass tab says to turn off renewal first. No automatic switch in v1, so none of Lifetime's conversion machinery.
- **Pass holders** can't open a subscription checkout while the pass is current (the existing checkout fence).
- **Pepper:** All Access pass = All Access credits (3,000/week); bank passes by bank count, the same as subscriptions.
- **Refunds:** the same case-by-case policy within 14 days. The refund and terms pages say a pass ends on its date and never renews.

## Build outline

- **Checkout:** a new `POST /api/billing/pass/checkout` takes `{ tier, session, bankIds }`. The server resolves the price, end date and banks, and uses the same reservation fence and customer claim as today. It creates a `mode=payment` Checkout with no `payment_method_types`, so Dashboard methods (card, UPI, Link, wallets) apply.
- **Prices:** live uses three one-time Stripe Prices (`exam_pass_single` / `exam_pass_builder` / `exam_pass_all`), and the webhook checks the price id and amount. Test mode uses the same shape.
- **Fulfilment:** the webhook branch `purchase_type=exam_pass` handles `completed` and `async_payment_succeeded` (UPI). It verifies line item, amount, currency, PaymentIntent and customer mapping, then calls a new RPC `fulfill_exam_pass` that writes `exam_pass_purchases` and the entitlement (`exam_pass_all`, or `exam_pass_banks` + `selected_bank_ids`, `expires_at` = session end). Refunds and lost disputes revoke it.
- **Lifetime:** the purchase entry points and copy go. Access checks still honour `lifetime_all_access`, and the webhook keeps its Lifetime branch for one release, in case a Checkout opened before the deploy is paid after it.
- **Copy:** pricing, account and billing hub, FAQ, refund/terms, articles, llms.txt, Pepper site knowledge, updates. The ChatGPT plugin/MCP has no Lifetime or price copy (checked), so nothing changes there.
- **Migration:** `products` ids, the pass table, RPCs and the fence. Written and tested locally (pglite); applying it to production is the owner's call.

## Not in v1 (follow-ups)

Pay-the-difference upgrades between passes; an automatic subscriber → pass switch; pass-ending reminder email; INR-native prices.

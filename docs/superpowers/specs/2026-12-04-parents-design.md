# Parents: pay link + weekly progress email (design, 2026-12-04)

Mockups: `docs/superpowers/mockups/parents/` (1 student side, 2 parent side, 3 weekly email).

## 1. Parent pay link

**Flow.** A signed-in student with no paid plan taps "Ask a parent to pay" under a plan on /pricing. The sheet shows the chosen plan, an optional parent email, an optional first name, and two actions: **Email the link** or **Copy link** (for WhatsApp etc.). The parent opens `pastpaperprep.com/pay/<token>`, sees the plan and price, and presses **Continue to secure checkout**. Paying grants the student's plan through the existing webhook. No parent account.

**How it works.**
- The link is our own URL, not a Stripe one. It lives 7 days. A Stripe Checkout Session is created only when the parent presses the button, so the price and the student's eligibility are re-checked at that moment.
- Token: 32 random bytes; only its SHA-256 is stored. One open link per student. A new link cancels the old one.
- Plans: One bank, Build your plan (2–5), All Access, monthly or annual. Prices come from the existing server config (`getBillingPlan`), never from the browser. Lifetime is left out because it's being replaced. The exam pass is added when the exam-pass work lands (same link, a second checkout mode). Its planned interface: one-time `mode=payment`, products `exam_pass_banks` (1–5 banks) and `exam_pass_all`; the pay route will call its `checkExamPassEligibility` and `buildExamPassSessionParams` (`src/lib/exam-pass-checkout.ts`) under `reserve_billing_checkout`, never build its line items itself.
- v1 is for **first purchases only**. Students who already have a paid plan or an open bill are told to manage it in their account. This avoids duplicating the add-on and plan-editor rules.
- The session is created on the **student's** Stripe customer, with the usual `user_id`/`product_id` metadata plus `parent_link_id`. The webhook path, entitlements and the student's /account (cancel, invoices) all work unchanged. The parent's card is saved on that customer and renews. Stripe's receipt goes to the account email; the parent page says so.
- Session creation takes the shared checkout reservation (`reserve_billing_checkout` → `confirm_billing_checkout` → `release`), so a student checkout and a parent checkout can't both run at once.
- Email sends are capped: 3 link emails per student per 7 days, confirmed account email required, parent email must differ from the student's own. Copy link has no cap beyond one open link.

**Temporary access while waiting: yes, 3 days, tightly fenced.**
- Granted when the link is created. Once per account, ever (IBMR: 72 h once per 90 days; we drop the repeat because alts are the risk).
- Needs a confirmed email and no past paid plan or pass on the account.
- **Practice only:** questions, mark schemes and worked answers on screen for the plan's banks. PDF worksheets and Pepper credits stay at the free level. Whole-bank PDFs are what alt-farming would be after, so this removes the payoff.
- A global cap of 40 passes a day as a circuit breaker. Above that, the link still works but no pass is given.
- Ends at 72 h, when the link is cancelled, or when the real plan arrives.
- Stored in its own table (not `entitlements`), so the webhook and billing code never see it. The access layer merges it in as a time-limited grant, marked "pass" so PDF and Pepper checks can exclude it.

## 2. Weekly parent progress email

**Opt-in with double confirmation.** On /progress, the student enters a parent's email and the first name to show. We email the parent: "Alex wants to send you weekly practice updates". The button opens a page with one **Confirm** button (a POST, so mail scanners can't confirm it). Nothing is sent until then. Unconfirmed requests expire after 7 days; resend at most 3 times.

**Student controls.** /progress shows "Waiting for pa•••@gmail.com to confirm" or "On · Mondays · Stop sending". One parent address per student.

**The email** (Monday morning, covering last Monday–Sunday in the student's time zone):
- Subject: "Alex's week: 34 questions practised"
- Three figures: questions practised, Pepper mark % (only if Pepper marked something), streak in weeks (only if streaks are on).
- Per-subject question counts.
- Self-marked line: got it / partly / missed (once practice-results ships self-grades).
- Topics to work on: up to 3 topics with the most Missed/Partly answers (at least 2 attempts each).
- No practice that week: one line. After 3 empty weeks in a row it pauses and the student is told.
- Footer: "Alex turned on these updates", one-click Unsubscribe (List-Unsubscribe + one-click POST header, no sign-in).

**Kept out:** question text, exact times, the student's email or plan, links into the student's account.

**Sending.** A weekly Vercel schedule (Mon 07:13 UTC). A per-(update, week) claim row stops double sends; Resend idempotency key per claim; capped batch per run; dry-run mode. Through the existing `sendTransactionalEmail`, with headers added. Turning it on for real users needs the owner's go-ahead (an env flag, off by default).

**Data contract** (agreed with practice-results; names planned, pending its own approval):
- Practised counts: `public.attempts` (first reveal). Streak: `summarizePractice(rows, { now, timeZone }).streak`, shown only when `practice_preferences.streaks_enabled` isn't false.
- Grades and Pepper marks: `public.practice_results` (append-only; source self|pepper; grade got|partly|missed; marks_earned/marks_available; topic).
- Summary: `summarizePracticeWeek(results, attempts, { weekStart, timeZone })` from `src/lib/practice-results.ts` gives per bank: practised, graded, got/partly/missed, Pepper earned/available, weakTopics (top 3, min 2 graded, under 70%). Loader: `loadPracticeResults` in `src/lib/practice-results-server.ts`.
- The email shows only what exists, so it can ship before those fields do. If practice-results isn't merged when the pay link is ready, the email follows in a second step.

## Privacy and terms

Privacy gets two general lines in its current style: we use a parent's email only to send a pay link or the weekly summary the student asked for; the parent can stop the summary at any time. Parent emails on pay links are cleared when the link closes.

## Storage (migration written, not applied)

- `parent_pay_links`: user, token hash, plan snapshot, optional parent email + display name, status (open/paid/cancelled/expired), expiry, checkout session id.
- `parent_access_passes`: one row per user ever (unique), plan scope, start/end, revoked_at.
- `parent_updates`: user (unique), parent email, display name, status (pending/active/stopped/paused), confirm/unsubscribe token hashes, time zone.
- `parent_update_sends`: (update, week) unique claim + status.
- All service-role only, RLS on with no policies. Students reach them through API routes.

## Build order

Pay link + pass first (own PR-ready commits), weekly email second. One PR, not merged.

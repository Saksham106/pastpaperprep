# "Your access ends soon" reminders

Many students turn off renewal right after paying (3 of the first 11 cancellations came within 5 minutes) and keep studying. They're avoiding auto-renewal, not leaving, so the cancel flow's offers never reach them. These reminders do, before access ends.

## What students get

- **Email**, once per subscription period, up to 3 days before a monthly plan ends (7 for annual). If a daily run is missed, the next one catches up. Nothing is sent in the last 12 hours.
  - Subject: "Your PastPaperPrep access ends on December 1".
  - Body: plan name, end date, "you won't be charged again", one **Keep my plan** button (`/subscription/cancel?from=reminder`, which opens on Undo cancellation), the renewal price from a read-only Stripe preview (or "your current price"), and "your saved worksheets stay".
- **On-site strip** on the dashboard, account and bank pages, in the same window: "Your plan ends on Dec 1 and won't renew. [Keep my plan]". Hide for today. An unpaid-renewal notice always takes its place.

No discount, no pause, no guilt. Owner decision, 2026-11-27.

## Who is skipped

- Paused plans.
- Plans "Keep my plan" can't keep, because the in-app undo would show "unavailable" or refuse:
  - a legacy price or product the account editor can't manage
  - another subscription that isn't canceled or expired
  - any subscription under the customer without this account's `user_id`
  - an open Checkout session or invoice
  - a scheduled change or pending update, a cancel date other than the period end, or more than one item

  The dry run lists these as `undo_unavailable`.
- Students who keep access another way: Lifetime, complimentary All Access (`source = manual`), or another plan that renews or ends later.
- Accounts without a confirmed email, or whose Stripe owner doesn't match the customer mapping.
- Anyone already reminded for that (subscription, end date).
- Plans whose renewal was turned back on, or whose end date moved, since the scan (`no_longer_due`). Every decision uses the customer's fresh subscription list, and the exact subscription is retrieved again right before claiming.

Targeting uses billing state only. `/privacy` promises that study activity is never used to contact anyone.

## Lawful basis

This is a service message about the student's own subscription with no offer, so it needs no marketing consent (UK PECR / EU ePrivacy) and no CAN-SPAM unsubscribe. `/privacy` says we email about account and subscription matters. Adding an offer would make it marketing: it would then need consent, an unsubscribe link and a postal address.

## How it runs

- Vercel `schedules.access-end-reminders` (`vercel.json`) calls `GET /api/cron/access-end-reminders` at 09:17 and 15:17 UTC, with `Authorization: Bearer $CRON_SECRET`. No secret, or the wrong one: 401. Running twice a day keeps a retry inside Resend's 24-hour idempotency window. `CRON_SECRET` must not contain a newline, or the build fails with `INVALID_CRON_SECRET`.
- `ACCESS_END_REMINDER_MODE`:
  - `off` (default): the job does nothing and no strip shows.
  - `dry_run`: lists who would be emailed and writes nothing.
  - `send`: emails, and the strip shows.
- `?dry_run=1` always lists without writing or sending, whatever the mode.
- Sending also needs `STRIPE_PLAN_EDITOR_ENABLED=true` (the undo lives behind it), `RESEND_API_KEY` and `ACCESS_END_REMINDER_FROM` (a `@updates.pastpaperprep.com` or `@pastpaperprep.com` sender; replies go to hello@pastpaperprep.com). Without them, the run refuses.
- The on-site strip uses the same open-billing guard as the undo (`hasOpenBilling` in `src/lib/subscription-lifecycle.ts`). With an open Checkout session or invoice, or if that check fails, it doesn't offer Keep my plan.
- Idempotency: `subscription_end_reminders` has primary key (subscription_id, ends_at).
  - `claim_subscription_end_reminder` takes the row before sending. `finish_…` marks it sent or failed.
  - The claim stores the exact provider payload (`to`, `subject`, `text`, `html`). A retry resends that frozen payload under the same `Idempotency-Key`, never a re-rendered one, so a changed price preview can't turn a delivered email into a 409.
  - Outcomes:
    - `sent`: Resend accepted it.
    - `send_failed`: a definite 4xx rejection; nothing was sent.
    - `send_outcome_unknown`: a timeout, network error, 409, 429 or 5xx; it may have gone out. The claim stays.
  - An unknown outcome is retried once by a later run (6 to 18 hours later, since the job runs twice a day), only between 30 minutes and 20 hours after the first claim. That keeps every retry inside Resend's 24-hour dedupe window. After that the row stays `claimed` for manual reconciliation.
  - `recipient_changed`: on a retry, the account's email no longer matches the frozen `to`. The row is left `claimed` for a person to check.
  - Changing `ACCESS_END_REMINDER_FROM` between an attempt and its retry also changes the payload Resend sees. The retry then gets a 409 (outcome unknown) and is left for reconciliation.
- Safety cap: more than 50 reminders due in one run aborts it.
- Reconciliation: rows still `claimed` more than 20 hours after `first_claimed_at` had an unknown outcome. Look up the message in Resend's dashboard by recipient and time, then set `status` to `sent` or `failed` with a reviewed SQL file (`supabase db query --linked -f …`, owner approval).
- Measuring: rows in `subscription_end_reminders` are the sends. `cancel_undone` with `source` = `reminder` / `notice` counts the saves.

## Launch (each step needs owner approval)

1. Apply `supabase/migrations/20261128100000_subscription_end_reminders.sql` to production and record it in migration history, so it is tracked like the others. From a checkout that contains the file, linked to production:
   ```bash
   supabase db query --linked -f supabase/migrations/20261128100000_subscription_end_reminders.sql
   ```
   ```bash
   supabase migration repair --status applied 20261128100000 --linked
   ```
   Then read back:
   - `supabase_migrations.schema_migrations` has `20261128100000 subscription_end_reminders`
   - the table exists with RLS on
   - grants: service_role can only `select` the table and `execute` the two functions; anon and authenticated have nothing
   
   The version is unique: CBSE (#547) uses `20261128000000`.
2. In Resend, create a send-only API key restricted to `updates.pastpaperprep.com` (verified in Resend). Mail is sent from the subdomain, so the main domain's reputation stays separate.
3. Add these Vercel production env vars:
   - `CRON_SECRET` (random, 32+ characters)
   - `RESEND_API_KEY`
   - `ACCESS_END_REMINDER_FROM="PastPaperPrep <hello@updates.pastpaperprep.com>"`
   - `ACCESS_END_REMINDER_MODE=dry_run`
4. Merge and deploy. Check **Schedules** in the Vercel project.
5. Dry run:
   ```bash
   curl -s -H "Authorization: Bearer $CRON_SECRET" "https://pastpaperprep.com/api/cron/access-end-reminders?dry_run=1" | jq
   ```
   Check each row (masked email, plan, end date, renewal price, outcome).
6. Set `ACCESS_END_REMINDER_MODE=send` and redeploy. Check the first run in Vercel's Schedules history and the `subscription_end_reminders` rows.

To stop: set the mode to `off`, or disable the schedule (`vercel schedules disable access-end-reminders`).

## Failed renewals: "Your access pauses soon"

A failed renewal keeps access for **7 days** (`PAST_DUE_GRACE_SECONDS`, was 14 until 2026-12-11) while Stripe keeps retrying for 3 weeks. If a later retry or a manual payment succeeds, the webhook makes the plan active again and access comes straight back. Every webhook sync uses the grace in force at that moment, so plans that failed before a grace change keep the expiry they were given until their next subscription event.

One email goes out per failed renewal, up to 2 days before the grace runs out (not in the last 12 hours):
- Subject: "Your PastPaperPrep access pauses on December 18".
- Body: the amount and plan, the failure reason in plain words (same allowlist as the in-app notice, left out if Stripe gives none), the pause date, what to do (same or different card; a different card when the saved one can't work; confirm with the bank for 3D Secure), one **Pay now** button (Stripe's hosted invoice page, or `/account/subscription` without one), and "once it's paid, access comes straight back". The automatic retry and its date are mentioned only when Stripe has one scheduled before the pause and it could work (the in-app notice's `canRetry` rule).
- Everything in the email comes from the final read just before claiming (amount, invoice link, reason, retry date).
- Judged per subscription: its own latest invoice must be the open, attempted `subscription_cycle` renewal (a failed plan-change charge doesn't count; another plan's newer bill doesn't hide it).
- Skipped:
  - paused plans, an app pause window still covering the period (`isPauseRelevant`, as the webhook), and scheduled plan changes (no plain grace date)
  - bills paid or no longer failing (fresh list, then once more right before claiming)
  - `cutoff_mismatch`: the account's stored Stripe entitlement for the plan's product doesn't end exactly at the quoted date (a cut-off written under the old 14-day grace, or access already revoked)
  - Lifetime or complimentary All Access, unconfirmed emails, Stripe owner mismatch

How it runs:
- `schedules.payment-reminders` calls `GET /api/cron/payment-reminders` at 09:47 and 15:47 UTC with the same `CRON_SECRET`.
- `PAYMENT_REMINDER_MODE`: `off` (default), `dry_run`, `send`. `?dry_run=1` always lists only. Sending needs `RESEND_API_KEY` and `ACCESS_END_REMINDER_FROM` (shared with the access-end email). It does not need the plan editor.
- It shares `subscription_end_reminders` and its claim/finish functions (no new migration). Rows are keyed by (subscription, grace end); a grace end is always before the period end (`graceEndOf` skips the rest), so they never collide with access-end rows. Idempotency key: `payment-reminder/<sub>/<invoice>/<grace end>`. Outcomes, retries and reconciliation work as above, plus `payload_changed`: a retry whose frozen first attempt no longer matches the bill (new invoice, partial payment, new reason) is not sent and stays `claimed` for a person. Safety cap: 25 per run.
- Logs: one `cron_run` line per call with `job` = `payment_reminders`.

Launch: set `PAYMENT_REMINDER_MODE=dry_run` (owner approval), deploy, run the dry run below, then `send` and redeploy.
```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" "https://pastpaperprep.com/api/cron/payment-reminders?dry_run=1" | jq
```

# Parents: pay link and weekly progress email

Design and mockups: `docs/superpowers/specs/2026-12-04-parents-design.md`, `docs/superpowers/mockups/parents/`.
Both features are **off** until the owner switches them on. Nothing goes to real parents before then.

## Parent pay link (`PARENT_PAY_LINK_ENABLED=true`)

- A signed-in student with no paid plan presses **Ask a parent to pay** under a plan on /pricing. They can email the link (3 emails per 7 days) or copy it.
- The link is `pastpaperprep.com/pay/<token>`. It lasts 7 days, and only its SHA-256 is stored. One open link per student; a new one replaces the old one.
- The parent presses **Continue to secure checkout** (`/api/parent-pay/checkout`). This re-checks the link and the student, takes the shared `reserve_billing_checkout` lock, and creates a normal subscription Checkout Session on the **student's** Stripe customer. It carries the usual metadata plus `parent_link_id`. The webhook and entitlements are unchanged. The parent's card renews; Stripe's receipt goes to the account email, which Checkout also shows (the pay page and the student's sheet say so).
- The session expires with the link (Stripe's 30 min–24 h window). Cancelling or replacing a link expires its open session. A session created while the link was being cancelled is expired at once. If the parent had already paid, the link still shows as paid.
- Parent sessions never show up as the student's own abandoned checkout (`findResumableCheckout` skips `parent_link_id`).
- Plans: one bank, Build your plan (2–5), All Access, monthly or annual. Lifetime and grandfathered pairs are refused. The exam pass gets added once the exam-pass work merges: call its `checkExamPassEligibility` + `buildExamPassSessionParams` under the same reservation.
- First purchases only. Students who already pay are sent to /account.

### 3-day practice pass

- Started by `create_parent_pay_link` when the account has a confirmed email, has never had an entitlement row or Stripe subscription, and has never had a pass. Once per account, ever (primary key on `parent_access_passes.user_id`).
- Site-wide cap: 40 new passes per 24 hours (`PARENT_PASS_DAILY_CAP`).
- Practice only. `fetchPracticeAccess` adds it in the bank bootstrap, asset signing, question search and the dashboard. PDF export (`canExportPdf` uses `withoutPass`), Pepper credits, worksheets and every billing path read plain entitlements.
- Cancelling the link ends the pass (a pass follows the newest link). A paid plan simply takes over.
- Pass holders see "open for now" instead of "Your plan includes", and Save PDF stays off.

## Weekly parent email (`PARENT_UPDATES_MODE=off|dry_run|send`)

- The student opts in on /progress (parent email + first name). The parent gets a confirmation email; the link opens a page with one **Confirm** button (a POST, so scanners can't confirm). Requests expire after 7 days. At most 3 confirmation emails per 7 days. A parent who unsubscribed is never asked again at the same address.
- Schedule `parent-updates` (`13 7,19 * * 1`): each student gets it on their local Monday (a local Tuesday still counts, so the evening run retries unfinished sends east of UTC+5), covering the Monday–Sunday just ended. Claims in `parent_update_sends` stop double sends. Capped at 500 per run.
- Content: questions practised, per-subject counts, streak (only when streaks are on), and, once wired, self-marks, Pepper mark % and up to 3 weak topics. Three quiet weeks in a row pause it; the student can turn it back on.
- Unsubscribe: footer link → `/parent-updates/stop/<token>`, plus RFC 8058 one-click (`List-Unsubscribe` + `List-Unsubscribe-Post` → `/api/parent-updates/unsubscribe`). This works even with the feature off.
- **Grades:** `liveParentUpdatesDeps().grades` returns null for now. The `practice_results` schema has been live in production since 2026-12-04, but the code is in Saksham106/pastpaperprep#602. Once #602 merges, wire it to `loadPracticeResults` + `summarizePracticeWeek` (`src/lib/practice-results*.ts`) and map the totals into `WeekGrades`.

- Tokens in `/pay/…` and `/parent-updates/{confirm,stop}/…` are scrubbed from PostHog paths and URLs.

## Launch steps (owner approval for each)

1. Apply `supabase/migrations/20261206000000_parent_pay_links_and_updates.sql` to production. Then read back the ACLs (`has_table_privilege`, function grants).
2. Test mode first: set `PARENT_PAY_LINK_ENABLED=true` on a preview with Stripe test keys. Pay with `4242…`, then check the entitlement, the link's `paid` status and the pass. Also check what the parent sees on Checkout (the student's email; no saved card), and that cancelling a link while Checkout is open makes that session unpayable.
3. Production: set `PARENT_PAY_LINK_ENABLED=true`.
4. Weekly email: `PARENT_UPDATES_MODE=dry_run`, then check a Monday run's counts (`/api/cron/parent-updates?dry_run=1` with `CRON_SECRET`), then `send`.

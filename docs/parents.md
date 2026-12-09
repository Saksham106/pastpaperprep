# Parents: pay link and weekly progress email

Design and mockups: `docs/superpowers/specs/2026-12-04-parents-design.md`, `docs/superpowers/mockups/parents/`.
Both features are **off** until the owner switches them on. Nothing goes to real parents before then.

## Parent pay link (`PARENT_PAY_LINK_ENABLED=true`)

- A signed-in student with no paid plan presses **Ask a parent to pay** under a plan on /pricing. They can email the link (3 emails per 7 days) or copy it.
- The link is `pastpaperprep.com/pay/<token>`. It lasts 7 days, and only its SHA-256 is stored. One open link per student; a new one replaces the old one.
- The parent presses **Continue to secure checkout** (`/api/parent-pay/checkout`). This re-checks the link and the student, takes the shared `reserve_billing_checkout` lock, and creates a normal subscription Checkout Session on the **student's** Stripe customer. It carries the usual metadata plus `parent_link_id`. The webhook and entitlements are unchanged. The parent's card renews; Stripe's receipt goes to the account email, which Checkout also shows (the pay page and the student's sheet say so).
- The session expires with the link (Stripe's 30 min–24 h window). Cancelling or replacing a link expires its open session. Every session is stored on its link (even one created while the link was being cancelled), and `sweepParentSessions` retries closed links until Stripe confirms the session expired or completed (`checkout_closed_at`). Cancel reports success only after that confirmation; otherwise the sheet says to try again, and status reads and new links retry too.
- A link is **paid** only when Stripe's `payment_status` is `paid` and the student's access has arrived. Until then it is "settling": the parent sees "Finishing up", the student "Confirming payment". A cancelled link the parent had already paid still ends up paid.
- Parent sessions never show up as the student's own abandoned checkout (`findResumableCheckout` skips `parent_link_id`).
- Plans: one bank, Build your plan (2–5), All Access, monthly or annual. Lifetime and grandfathered pairs are refused.
- Exam passes too (each pass card on /pricing has the link). The link stores the tier (`exam_pass_banks` / `exam_pass_all`), `billing_interval = 'one_time'` and `pass_session`; the price is worked out again on the pay page and at checkout (`resolveExamPass`, months left today), so it can only stay the same or drop. Checkout reuses `buildExamPassSessionParams` plus `parent_link_id`, so the webhook grants it as any pass. A session that has gone off sale gives "no longer on sale, ask for a new link". A returning parent's open pass session is resumed only while it still charges today's price; otherwise it is expired (confirmed by Stripe) and replaced. Before reading billing, every checkout expires the customer's open sessions, as the student's own pass checkout does, so a payment that lands mid-check is never left beside a second payable session. The 3-day pass of a pass link opens the same banks (`bundle_all` / `bundle_custom`).
- First purchases only. Students who already pay are sent to /account.

### 3-day practice pass

- Started by `create_parent_pay_link` when the account has a confirmed email, has never had an entitlement row or Stripe subscription, and has never had a pass. Once per account, ever (primary key on `parent_access_passes.user_id`).
- Site-wide cap: 40 new passes per 24 hours (`PARENT_PASS_DAILY_CAP`).
- Practice only. `fetchPracticeAccess` adds it in the bank bootstrap, asset signing, question search and the dashboard. PDF export (`canExportPdf` uses `withoutPass`), Pepper credits, worksheets and every billing path read plain entitlements.
- Cancelling the link ends the pass (a pass follows the newest link). A paid plan simply takes over.
- Pass holders see "open for now" instead of "Your plan includes", and Save PDF stays off.

## Weekly parent email (`PARENT_UPDATES_MODE=off|dry_run|send`)

- The student opts in on /progress (parent email + first name). The parent gets a confirmation email; the link opens a page with one **Confirm** button (a POST, so scanners can't confirm). Requests expire after 7 days. At most 3 confirmation emails per 7 days. Opt-outs live in `parent_update_optouts` (SHA-256 of the address, global), apart from the student's setting, so changing the address or stopping can't erase them. Every unsubscribe token is kept with its address hash, so links in older emails still work. If the confirmation email is definitely rejected, the request ends and the attempt is refunded; an unknown outcome waits, with a hint to cancel and resend.
- Schedule `parent-updates` (`13 7,19 * * 1`): each student gets it on their local Monday (a local Tuesday still counts, so the evening run retries unfinished sends east of UTC+5), covering the Monday–Sunday just ended. Claims in `parent_update_sends` stop double sends. Capped at 500 per run. Right before each send, `parent_update_still_wanted` re-checks that it's still on, for this address, with no opt-out. `quiet_week` makes the two Monday runs count a quiet week once.
- Content, kept simple on purpose: days practised, questions practised (new questions plus questions re-done and graded that week, each once), per-subject counts, the streak (only when streaks are on, shown from 2 weeks), and one plain line on how it went (`weekVerdict`: at least 3 graded answers, right = 1 and partly = ½; ≥70% "did well", ≥40% "steady progress", otherwise "tough questions"). No scores, percentages or topics. Three quiet weeks in a row pause it; the student can turn it back on.
- Unsubscribe: footer link → `/parent-updates/stop/<token>`, plus RFC 8058 one-click (`List-Unsubscribe` + `List-Unsubscribe-Post` → `/api/parent-updates/unsubscribe`). This works even with the feature off.
- **Grades:** `liveParentUpdatesDeps().grades` reads `practice_results` for the week (`loadPracticeResults` → `weekGradesFrom`, latest result per question, self or Pepper alike). A failed read falls back to counts only.

- Tokens in `/pay/…` and `/parent-updates/{confirm,stop}/…` are scrubbed from PostHog paths and URLs.

## Launch steps (owner approval for each)

Exam pass links (PR after #631): apply `supabase/migrations/20261207000000_parent_pay_exam_pass.sql` to production **before** that code deploys — the link reads select `pass_session`, so without it every parent link breaks. Read back: one `create_parent_pay_link` in `pg_proc`, executable by `service_role` only.

1. Apply `supabase/migrations/20261206000000_parent_pay_links_and_updates.sql` to production. Then read back the ACLs (`has_table_privilege`, function grants).
2. Test mode first: set `PARENT_PAY_LINK_ENABLED=true` on a preview with Stripe test keys. Pay with `4242…`, then check the entitlement, the link's `paid` status and the pass. Also check what the parent sees on Checkout (the student's email; no saved card), and that cancelling a link while Checkout is open makes that session unpayable.
3. Production: set `PARENT_PAY_LINK_ENABLED=true`.
4. Weekly email: `PARENT_UPDATES_MODE=dry_run`, then check a Monday run's counts (`/api/cron/parent-updates?dry_run=1` with `CRON_SECRET`), then `send`.

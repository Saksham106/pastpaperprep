# Analytics events

**No consent banner since 2026-12-01 (owner decision).** `ANALYTICS_CONSENT_REQUIRED = false` in `src/lib/analytics-consent.ts` treats every visitor as opted in: no banner, no footer Cookie settings link, and every consent check (browser `canCaptureConsented`, server `hasCurrentConsent`, the Pepper route's `browserConsent`) passes. `/privacy` says, in general terms, that cookies and account-linked analytics are used and that anyone can email to stop it; objections are handled by hand. **To bring the banner back,** set the constant to `true` and restore the consent wording in `/privacy` (see git history before #571). Everything below that mentions consent describes banner mode; the tests pin banner mode with a `vi.mock` so the revert path stays covered.

PostHog receives two layers of data, both on for everyone while the banner is off:

- **Baseline.** The browser client is cookieless, memory-only and creates no person profiles; every event below is sent this way. A signed-in visitor's events carry `user_id` (the Supabase account UUID). Heatmaps, Web Vitals and dead clicks come only from this layer.
- **Full layer** (`consented` client). The same browser events are also sent as `consented_<name>` under `account:<id>` with a 180-day cookie, a person profile and the account email when signed in. Server conversion events and Pepper generations are linked to that profile too. In banner mode this layer needs analytics consent (v2, at most 12 months old).

In banner mode without consent, server conversions and Pepper generations still carry `user_id`, but `distinct_id` is `anon:<uuid>`, there is no person profile and `identified` is false.

**Identity handoff (full layer).** Full-layer events are held (up to 50, each keeping its own timestamp) from page start and from every auth change until the account is applied, so nothing goes out under the wrong account or gets lost before the client starts; the baseline is never held. `setProductAnalyticsIdentity` compares against the identity the SDK restored from its cookie (a signed-out reload resets a restored `account:A`). An auth change takes the account from the event's own session (no lookup), and a failed first lookup keeps the restored identity instead of treating it as a sign-out (`keepProductAnalyticsIdentity`).

Volume: 30 days to 2026-12-01 had ~161k baseline and ~21k consented events. Everyone on the full layer roughly doubles browser events (~340k/month), still inside PostHog's 1M free tier.

Page-speed data (Web Vitals: LCP, INP, CLS, FCP, TTFB) comes from the anonymous client as `$web_vitals`. It is switched on by PostHog's project setting (Web vitals autocapture), not in code, and nested URLs are scrubbed by `sanitizeAnalyticsEvent`. Code only asks for attribution on CLS, INP and LCP, so each event's `attribution` names the element involved (for CLS, `largestShiftTarget`, a CSS selector). Vercel Web Analytics and Speed Insights were removed in November 2026: they duplicated PostHog and bill per event on Vercel Pro.

**Behaviour capture (baseline client only, since 2026-11-24).** Autocapture and session replay stay off. This is part of the baseline, not the consent layer: heatmap batches carry no identifier, `$pageleave` and `$dead_click` carry `user_id` like other baseline events, and positions are only kept for public pages. The cookieless client also sends:
- `$pageleave` (`capture_pageleave: true`), on every page. It carries `$prev_pageview_duration` and `$prev_pageview_max_scroll_percentage`; the next `$pageview` carries the same for the page before it. Cookieless mode has no client `$session_id`, so check what PostHog's Web analytics bounce and session figures actually use before relying on them; time on page and scroll depth come from these properties directly.
- Heatmaps (`capture_heatmaps: true`): `$$heatmap` batches. `sanitizeAnalyticsEvent` keeps only `click`, `rageclick` and `deadclick` points (mouse-movement traces are dropped) on public study pages (`isBehaviourCapturePath`: home, banks, past papers, revision notes, articles, pricing, course landing pages, syllabus, grade thresholds, teachers, updates, FAQ). Sign-in, auth, account, dashboard, worksheets, invite/referral and every other route send no positions. Keys are re-keyed to origin and path. Heatmap data isn't billed; the free plan shows heatmaps for 3 chosen pages.
- `$dead_click` (`capture_dead_clicks: { capture_dead_swipes: false }`): a click after which nothing on the page changed, from the same public pages only (billed as a normal event). `$dead_swipe` is off and also dropped by the scrubber. The SDK masks element text and attribute values (`mask_all_text`, `mask_all_element_attributes`), so elements carry only tag and position, and `$el_text` is dropped again in the scrubber. Add the `ph-no-deadclick` class to deliberately inert elements.
- Invite and referral codes in paths (`/invite/<code>`, `/r/<code>`) become `:code` in every URL and path property.
- Every baseline event except heatmap batches carries `signed_in` (boolean) and, when signed in, `user_id`, plus `connection` (`slow-2g`…`4g`), `save_data` and `release` where the browser exposes them (`analyticsEventContext`). Use them to split Web Vitals by network and to compare before/after a deploy.

**Transport (since 2026-11-25).** Both browser clients send to `/pp-relay` on our own domain (`BROWSER_POSTHOG_API_HOST`), not to posthog.com. Tracker blockers block posthog.com, and EasyPrivacy (uBlock Origin's default list) also blocks the usual proxy paths (`/ingest/i/v0/*`, `/ingest/array/*/config.js`), PostHog's batch path `/i/v0/e/` on any host, and the add-on scripts `dead-clicks-autocapture.js` / `web-vitals-with-attribution.js` by name. So:
- `vercel.json` `routes` forward `/pp-relay/static/*` and `/pp-relay/array/*` to `us-assets.i.posthog.com` and everything else to `us.i.posthog.com`. This runs at Vercel's edge (Edge Requests and Fast Data Transfer, no function).
- Each route **deletes the `cookie` and `referer` request headers**. Same-origin requests would otherwise carry the Supabase session cookies, and a Referer with the full page URL (query string included), to PostHog. The event scrubber never sees HTTP headers.
- Vercel puts the visitor's real IP first in `x-forwarded-for`, which PostHog reads for the cookieless server hash. This only holds while nothing (such as a Cloudflare proxy) sits in front of Vercel.
- `pinCaptureEndpoint` keeps the SDK on the classic `/e/` endpoint (PostHog's remote config would move it to `/i/v0/e/`).
- The two add-on scripts are bundled into the lazy analytics chunk, so the SDK never fetches them by name.
- `skipTrailingSlashRedirect` is on, with our own `/page/` → `/page` redirect for every other path, because Next's built-in slash redirect would add a 308 in front of every `/pp-relay/e/` request.
- `posthog-proxy-routes.test.ts` and `posthog-sdk.compat.test.ts` pin all of this.
- `next dev` / `next start` don't read `vercel.json`, so `/pp-relay` 404s locally; local builds have no project token anyway.
- Server-side PostHog (`posthog-node`, Logs, conversions) still talks to PostHog directly.

## Browser events (`trackProductEvent`)

| Event | Where | Properties |
|---|---|---|
| `$pageview` | every page | (path) |
| `question_filter_change` | bank page | `bank`, `filter` |
| `question_list_more` | bank page, "Show 24 more questions" | `bank`, `shown` (questions listed after the click) |
| `question_list_empty` | bank page, when the student's own filter or search leaves no questions, after the full bank index has loaded and the server search has answered successfully (a failed search falls back to local matching and is not counted); not for saved-only, worksheet or shared lists; once per settled state (800 ms) | `bank`, `filters` (number of picked values), `search` (boolean), `freeOnly`, `query` (when there is search text) |
| `search_settled` | home, past-paper and bank search boxes, once per finished search (1.5 s after typing stops and results are in; 2+ characters; not repeated for the same query in a row; bank only after the student changed the list, not for saved, worksheet or shared lists) | `surface` (home, past_papers, bank), `query`, `results` (count shown), `found`, plus `mode` (past papers) or `bank` and `filters` (bank) |
| `question_image_first_load` | bank page loaded directly (not reached by in-app navigation): the first question image finishing loading, once per document | `bank`, `ms` (since the document started loading, so a page-load time), `host` (store of the source link), `verifiedCrop` (hash-checked crop, so `ms` includes that check) |
| `answer_reveal` | bank page | `bank`, `freePreview` |
| `answer_revise_view` | bank page, the "Unsure why? Revise …" strip under a revealed answer, once half of it is on screen; once per question per page | `bank`, `lesson?` (item, e.g. `1.6`) |
| `answer_revise_click` | bank page, "Unsure why? Revise …" strip under a revealed answer | `bank`, `lesson?` (item, e.g. `1.6`) |
| `explanation_open` | bank page, Explanation button | `bank`, `freePreview` |
| `helper_open` | "Ask" button on an unlocked question card (or the phone page opened from its QR code, `surface: "phone"`) | `bank`, `freePreview`, `surface?` |
| `helper_chip` | a chip in the helper panel | `bank`, `chip` (`mark`, `hint`, `explain`), `freePreview` |
| `helper_send` | any helper message | `bank`, `mode` (`mark`, `hint`, `explain`, `chat`), `photo`, `freePreview` |
| `helper_result` | a helper reply finished | `bank`, `mode`, `freePreview`, `score?`/`total?` (marking only, read from the reply's "Mark: X / Y" line) |
| `helper_limit` / `helper_error` | a message couldn't be paid for (weekly credits, packs or the daily guard) / a helper message failed | `bank`, `freePreview`, `mode?`, `code?` (HTTP status) |
| `helper_credits_click` | a button on Pepper's out-of-credits note | `surface`, `action` (`packs`, `upgrade`) |
| `helper_pack_checkout` | a credit pack button on /account | `pack` (`credits_1000`, `credits_3000`) |
| `helper_phone_qr` / `helper_signin_click` | "Use your phone's camera" QR shown / sign-in link in the helper panel | `bank`, `freePreview?`, `action?` |
| `question_full_paper_click` | bank page, "Full paper" link on an unlocked question card | `bank` |
| `question_image_zoom` | bank page, a question opened enlarged (the magnifier under Add to PDF, or a click on the question image) | `bank`, `question_id`, `via` (`icon`, `image`) |
| `worked_answer_link_copy` | free past-paper page, copy-link icon on a worked-answer row | `bank`, `paper` (archive id), `question` (number) |
| `question_notes_click` | bank page, "Learn this topic" link on a question card; only rendered while that bank's notes course is visible | `bank` |
| `notes_card_view` | bank page, "Revise this topic" card above the questions (1–3 subtopics, or one topic), once half of it is on screen; once per choice (and route) per page, never while closed | `bank`, `kind` (`subtopic`, `topic`), `lessons` (rows shown) |
| `notes_card_click` | that card, a lesson row or "All notes" | `bank`, `kind`, `lesson` (item, or `all`) |
| `notes_card_dismiss` | that card's ×; hides it for the rest of the browser session | `bank`, `kind` |
| `question_report` | bank page, flag on an unlocked question card ("Report a problem"); once per question per page session | `bank`, `questionId`, `issue` (`question_image`, `mark_scheme`, `explanation`, `other`), `freePreview`, `hasExplanation`. No free text. |
| `pdf_builder_open` | Save PDF / Download PDF | `bank`, `questionCount` |
| `pdf_export_attempt` / `_success` / `_error` / `_blocked` | Download PDF. Since 2026-10-20 `_error` and `_blocked` carry `reason` (`daily_limit`, `auth`, `sign_unavailable`, `network`, `build`, `other`) and `status?`; hitting the limit is `pdf_export_blocked`, not an error (`daily_limit` is kept as the reason name; since 2026-12-06 it means the rolling 7-day 2,000-question allowance) | `bank`, `questionCount`, `content`, `source` (`worksheet` = My Worksheets, `save_dialog` = icon in the Save PDF card, `builder`); since 2026-12-09 `answerPlacement` (`all-answers-last` / `after-each-question`) on attempt, success, error and blocked when `content` is `both` |
| `pdf_upgrade_view` | PDF prompt for people without access | `bank` |
| `upgrade_prompt_view` / `_click` / `_dismiss` | upgrade prompts | `bank`, `placement` |
| `announcement_view` / `_click` / `_dismiss` | dashboard "For you" strip (signed in, up to 3 sliding cards; since 2026-11-26). `_view` fires once per card per page load, when that card is the one on show. Practice slides (Continue, Pepper tips) send `practice_*` events instead, and `position` counts update cards only | `updateId` (the `/updates` anchor id, or `annual`), `type` (`bank_add`, `bank_included`, `bank_free`, `new_papers`, `feature`, `annual`), `bank?`, `position` (1–3 in the strip), `target?` (`primary`, `secondary`; click only) |
| `practice_suggestion_shown` / `_accepted` / `_dismissed` | dashboard "For you" strip, the one Pepper tip slide after the pinned Continue slide (signed in, has practised; rules only, no AI). `_shown` once per suggestion per page load | `kind` (`streak_risk`, `exam_ask`, `coverage`, `milestone`, `exam_countdown`, `back`, `streak_reset`), `bank?` |
| `practice_continue_click` | dashboard "For you" strip, **Next question** on the pinned Continue slide (opens the topic with "Not practised yet") | `bank` |
| `nav_click` | signed-in app shell (sidebar, icon rail, phone tab bar, Me sheet) on app pages | `surface` (`sidebar` / `rail` / `tabbar` / `me_sheet`), `item` (`home`, `practice`, `papers`, `notes`, `progress`, `worksheets`, `subject`, `logo`, `plans`, `plan_credits`, `settings`, `sign_out`, `me`) |
| `home_subject_click` | signed-in dashboard, a link in a "Your subjects" row | `bank`, `target` (`topics` / `papers` / `notes`) |
| `practice_exam_month_set` / `practice_exam_prompt_dismissed` | exam month saved from the dashboard line or /progress; "Not now" on the dashboard question (never asked again) | `monthsAway` (0–23, or -1 when cleared); none |
| `practice_streaks_muted` / `practice_suggestions_muted` | /progress switches | `on` (the new value) |
| `progress_page_open` / `progress_page_view` | the streak link on the Continue slide; /progress loaded | `entry` (`dashboard`); `practised` (has any practice) |
| `free_gate_view` / `_elevated` / `_dismiss` / `_signup_click` / `_signin_click` | 20-question sign-up prompt. Since 2026-10-15 `free_gate_view` fires once per page when the prompt first scrolls into view (it used to fire on mount, which overcounted it). | `bank`, `limit`, `remainingCount` |
| `signup_prompt_view` / `_click` / `_dismiss` | Free-account prompts for guests (no account) on bank pages, since 2026-12-12. `placement` `feed_signup` is the in-list card (second card in a guest's rotation, then after every two others); `reveal_bar` is the bar that sticks to the bottom of the list from a guest's third answer check in the visit (closing it keeps it closed for the visit). Clicks carry `action` `sign_up` or `sign_in`. Both, and the 20-question gate and save/grade prompts, send the student back to the question they'd reached (`focus` + `page` in `next`). Never shown to signed-in readers. | `bank`, `placement`, `action` (click) |
| `auth_page_view` | sign-in / sign-up page, once per mode shown (switching modes counts again) | `mode` (`sign-in`, `sign-up`), `from` (`bank`, `pricing`, `worksheets`, `past_papers`, `notes`, `account`, `dashboard`, `home`, `other`), `bank?`, `checkout?` (`true` when a checkout button sent them; the page then shows the plan and price) |
| `google_auth_click` | Continue with Google | `mode` |
| `microsoft_auth_click` | Continue with Microsoft | `mode` |
| `email_typo_fix` | Accepted a "Did you mean …?" email suggestion on sign-up or the email-link form | none |
| `signup_submit` / `signup_email_sent` / `signup_error` | email sign-up form and its result. Outcome only; the message text never leaves the page | `schoolEmail` (submit only) |
| `signup_resend` | Resend email after sign-up | none |
| `email_code_submit` / `email_code_error` | email code form. A correct code redirects on the server and is counted as `conversion_outcome` `signup_confirmed` | `type` (`signup`, `email`) |
| `pricing_view` | pricing page load | `product?`, `from?`, `interval`, `signedIn`, `hasPaidAccess`, `bankCount` |
| `billing_interval_change` | pricing | `interval` |
| `bank_selection_change` | pricing builder | selection size |
| `pick_prompt_click` | pricing plan card, "Pick a bank" / "Pick 2+ banks" pressed before enough banks are picked (opens the bank list) | `mode`, `bankCount` |
| `annual_switch_line_click` | pricing, Monthly selected: "Or $X/mo with annual" pressed (switches the page to Annual) | `plan`, `perMonthCents`, `annualSale` |
| `mobile_plan_bar_click` | pricing on phones: the bottom bar's Continue (presses that card's checkout button) | `plan`, `bankCount`, `interval` |
| `upgrade_nudge_click` | pricing "add a bank" nudge (One Bank hands its bank to the builder; the builder opens its list) | `interval`, `from`, `to`, `annualSale` |
| `checkout_start` / `checkout_auth_required` / `checkout_redirect` / `checkout_error` | checkout buttons | `interval`, `productId`; `source?` on start, redirect and error (`resume` = the finish-your-plan prompt, `auto_continue` = opened straight after sign-in) |
| `checkout_resume_view` / `_click` / `_dismiss` | "Finish setting up your plan?" on the dashboard and bank pages: a signed-in account with no plan whose latest subscription checkout was left unpaid 15 min to 7 days ago (`/api/billing/checkout-resume`, read live from Stripe). Shown on at most 2 different days per abandoned checkout; a click or Not now ends it, and after a click a newly abandoned checkout stays quiet for 7 days. `_view` once per checkout per page | `placement` (`dashboard`, `bank`), `interval`, `productId`; `day` (1 or 2) on views; `action` (`continue`, `monthly` = annual leaver starting monthly) on clicks |
| `checkout_cancelled` | pricing with `?checkout=cancelled` (Stripe cancel) | none |
| `parent_pay_open` | pricing: "Ask a parent to pay" opened (only with `PARENT_PAY_LINK_ENABLED`) | `plan` (product id or `none`) |
| `parent_pay_link_created` | pricing: a parent pay link made | `plan`, `emailed` (`sent`/`limit`/`failed`/`copy`), `pass` |
| `parent_updates_change` | /progress: weekly parent update requested, stopped or resumed (only with `PARENT_UPDATES_MODE` on) | `action` |
| `checkout_returned` | account with `?checkout=success` or `lifetime-pending` | `status` |
| `payment_failed_notice_view` / `_click` | failed-renewal notice on the dashboard, account, bank and pricing pages, and the Pay now step when checkout or Lifetime is refused because a payment failed (`placement: checkout`). Only for signed-in accounts whose latest renewal invoice is open after a failed attempt (`/api/billing/payment-notice`, read live from Stripe). The notice says why it failed, when Stripe retries, and offers Use another card (Stripe hosted invoice, new tab; Confirm payment when the bank needs 3DS; Update card = billing portal when Stripe gives no hosted invoice link) plus Retry my card when the saved card could pass. `_view` once per bill shown per page; `_click` on any of those buttons. No amounts or ids | `placement` (`dashboard`, `account`, `bank`, `pricing`, `checkout`), `state` (`grace` = access still on, `ended` = access stopped, `no_date`), `action` (`pay` on views and the checkout step, `different_card`, `confirm`, `portal`, `retry`); on clicks outside checkout: `surface` (`banner`, `popup`); not on `checkout`: `reason` (`insufficient_funds`, `declined`, `link_declined`, `expired_card`, `incorrect_details`, `card_unusable`, `authentication_required`, `unknown`), `can_retry` |
| `payment_failed_popup_view` / `_close` | pop-up for a failed renewal, at most 3 times per account per bill: `first` (first visit after the failure), `final` (first visit in the last 3 days before access ends) and `ended` (first visit after access ends). A missed stage is skipped, not shown late. Remembered in localStorage; never opens if storage is blocked. Same buttons as the banner; closing it leaves the banner | `placement`, `stage` (`first` \| `final` \| `ended`) |
| `payment_failed_retry_result` | answer to Retry my card on the failed-renewal notice or pop-up (`POST /api/billing/payment-notice/retry`, which re-derives the bill on the server and reads the invoice back before saying paid) | `placement`, `surface` (`banner`, `popup`), `result` (`paid`, `declined`, `not_retryable`, `pending`, `stale`, `error`), `reason` (same values as above) |
| `access_ending_notice_view` / `_click` | "Your plan ends on … and won't renew" strip on the dashboard, account and bank pages, from the same `/api/billing/payment-notice` read. Only when `ACCESS_END_REMINDER_MODE=send`, for a plan with renewal turned off inside its reminder window (3 days monthly, 7 annual), with no unpaid bill and no Lifetime or complimentary All Access. `_view` once per end date per page; `_click` on Keep my plan (`/subscription/cancel?from=notice`) | `placement` (`dashboard`, `account`, `bank`), `interval` (`monthly`, `annual`) |
| `cancel_undone` | Undo cancellation succeeded in the cancel flow (`/subscription/cancel`) | `source` (`reminder` = access-end email link, `notice` = on-site strip, `account` = anything else) |
| `$exception` | uncaught browser errors, unhandled rejections, error boundaries | scrubbed message (`safeErrorMessage`), stack, `digest?` (matches the server render error), `react_mismatch?` (`text`/`html` for React #418), plus the browser context below |
| `api_request_failed` | any own `/api/*` call answering 5xx, 400, 408, 413 or 429, or failing on the network (`api-failure-monitor`; network failures are skipped while the page unloads, is hidden or offline, and sent once per route per 30 s) | `route` (ids as `[id]`), `method`, `status` (0 = network), `outcome`, `duration_ms`, `correlation_id?`, `user_id?` |
| `asset_load_failed` | a question or mark-scheme image failing to load | `bank`, `question_id`, `kind`, `outcome` (`expired_resign`, `error_resign` when a still-valid link failed and was signed again once, `public_fallback` when a free.pastpaperprep.com link failed and the bank switched to signed links, or `failed`), `host` (`r2`, `supabase`, `free`, `self` (includes images served through `/api/assets/relay`), `blob` (a hash-verified crop), `other`), `user_id?`. A still-valid signed `r2`/`supabase` image that fails is first retried through the relay without an event (expired links are never relayed); only a failure after that is reported here |
| `asset_relay_enabled` | a signed private image, explanation or PDF image failed from the storage host and then loaded through `/api/assets/relay` (pastpaperprep.com), so this browser prefers the relay for 10 hours (until a relayed load fails). Spanish ISPs block the R2 endpoint's Cloudflare IPs on LaLiga match days. Once per switch, not per image | `reason` (`image`, `fetch` (hash-checked crop or explanation), `pdf`), `host` (the host that failed: `r2`, `supabase`) |
| `past_paper_search` | past-paper search box (Enter or a suggestion) | `found`, `query` |
| `home_search` | landing-page search box (Enter or a result) | `found`, `kind` (paper, topic, topics, papers, none), `intent`, `query` |
| `past_paper_open` | free paper page | `bank`, `paper` |
| `past_paper_timer_start` | paper timer | `bank` |
| `past_paper_zoom` | paper reader zoom: − / % / + buttons, +/−/0 keys, ctrl+wheel (trackpad pinch), two-finger pinch, double-click on a page (2× and back). At most one per 1.5 s, so a pinch counts once | `bank`, `via` (`button`, `key`, `wheel`, `pinch`, `double_click`), `percent` (new zoom, 100 = fit width) |
| `past_paper_mark_open` | "Mark this paper" / "Mark it" | `bank` |
| `past_paper_report_view` | "See where your marks went" | `bank`, `complete` |
| `past_paper_practice_click` | the report's one practice button | `bank` |
| `notes_lesson_view` | IB Maths AA lesson page, once per page mount | `lesson` (item, e.g. `5.16`), `level` (`SL`, `HL`) |
| `notes_example_step` | lesson, worked example: Show next step / Show all | `lesson`, `level`, `example` (id), `step` (number revealed, or `all`) |
| `notes_check_answer` | lesson, "Before you start" and in-section checks, when an option is chosen or a number checked | `lesson`, `level`, `check` (id), `correct`, `attempt` (1, 2, … per distinct answer to that check; a repeat of the same option or number sends nothing) |
| `notes_glossary_open` | lesson, a glossary term pop-up opening | `lesson`, `level`, `term` (id) |
| `notes_practice_click` | lesson "Practise this" button; topic page question-count links | `lesson?` (lesson only), `level`, `bank` (`ib-sl`, `ib-hl`), `group` (taxonomy group id) |
| `notes_understood` | lesson, "I've got this" marking a lesson. Un-marking sends nothing | `lesson`, `level` |
| `notes_level_switch` | SL/HL switch on the course home, topic, cheat sheet pages | `lesson?`, `level` (the new level) |
| `notes_search` | course-home lesson search, once per search (1 s after typing stops, or Enter, or a result click; never per keystroke) | `level`, `found`, `query` |
| `notes_report` | lesson, "Report a problem" | `lesson`, `level`, `issue` (`maths_error`, `unclear`, `typo`, `broken`, `other`). No free text. |
| `notes_cheatsheet_print` | cheat sheet, Save as PDF | `topic` (topic slug, or `course`), `level`, `mode` (`short` or `full`) |
| `notes_cheatsheet_test` | cheat sheet, Test me switched on (`start`) or a lesson panel ticked Got it (`got_it`) | `topic`, `action`, `level` |
| `notes_signup_prompt_view` | free-account prompt for **signed-out** readers on a notes lesson page (every course, and the older topic notes). 1st lesson in a visit: the card. It floats in the empty margin right of the notes after 45 s of visible reading or half-way down (not before 8 s), only when the margin holds it (300 px plus 24 px each side); otherwise it sits inline just above "Practise this", placed while that spot is still below the screen, and counts once half of it is on screen. 2nd lesson: the centred pop-up (the bank gate's dialog), once a visit, after 15 s; later lessons: the card again (margin after 15 s, or inline). Timed prompts wait while another dialog (Pepper's sheet, a report form) is open or a text field has focus. At most 3 a visit, never twice on a page, none after a click; 3 dismissals in a row rest it for 3 days (`src/lib/course-notes/signup-prompt.ts`) | `variant` (`card`, `dialog`), `placement` (`margin`, `inline`, `modal`), `trigger` (`time`, `scroll`, `reached` for inline), `page` (lesson number in the visit, capped at 10), `course` (course slug), `lesson?` (item) |
| `notes_signup_prompt_dismiss` | that prompt's ×, Esc (margin card while focused, or the pop-up; focus goes back where it was), or a click outside the pop-up | `variant`, `placement`, `method` (`close`, `escape`, `backdrop`), `page`, `course`, `lesson?` |
| `notes_signup_prompt_signup_click` / `_signin_click` | Create free account / Sign in on that prompt. Both return to the lesson (`next`), so `auth_page_view` follows with `from = notes` | `variant`, `placement`, `page`, `course`, `lesson?` |
| `notes_signup_prompt_complete` | back on a notes lesson signed in within 24 h of a prompt click on the same device, once per click. Misses sign-ups that never come back to a notes lesson in that window; compare with `conversion_outcome` `signup_confirmed` | `variant`, `action` (`signup`, `signin`), `course`, `new_account` (the account was created after the click) |

`placement` is one of `top_note`, `feed_teaser`, `feed_timeline`, `feed_depth`, `feed_new_papers`, `feed_pdf`, `feed_sale`, `feed_notes`, `feed_pepper`, `locked_card`, `practice_milestone`, `signup_gate`, `pdf_dialog`, `dashboard`, `announcement`, `empty_results` (a free-only filter left nothing but paid questions match). The same value travels to pricing as `?from=`, so `pricing_view.from` shows which prompt sent the visitor.

**In-feed cards (free readers, free-only view):** a card after question 3, then every 5 questions, from a rotation (`src/lib/feed-cards.ts`): two upgrade cards, then a value card, each kind once per pass, cycling for long lists. Upgrade cards, strongest first: `feed_sale` (only while an annual sale is live), `feed_depth` (one topic or subtopic picked: "3× as many questions on this topic" from 1.5× up, else "N more questions"), `feed_new_papers` (the filter has this calendar year's papers), `feed_teaser`, `feed_pdf` (its button opens the PDF upgrade dialog, which then reports `pdf_dialog`), `feed_timeline`. Guests (no account) also get the free-account card (`signup_prompt_*`, placement `feed_signup`) second, then after every two other cards. Value cards: `feed_notes` (banks with visible notes, unless the "Revise this topic" card is showing) and `feed_pepper` (banks with Pepper). The server-picked first-paint teaser leads until the filters change and counts toward the two-upgrade cadence. The sale card follows `useAnnualSaleLive` (re-checked each minute), and the depth card's label and counts come from the same deferred filters. `feed_pepper` opens Pepper's general chat, not a question.

**Free past papers funnel (everyone, ratios of totals):** `past_paper_open` → `past_paper_mark_open` → `past_paper_report_view` → `past_paper_practice_click` → `pricing_view`, broken down by `bank`. Linking to `conversion_outcome` needs analytics consent, like the other funnels.

**Course notes funnel (everyone, ratios of totals):** `notes_lesson_view` → `notes_check_answer` / `notes_example_step` → `notes_understood` → `notes_practice_click` → `pricing_view`. Break down by `lesson` and `level`. Sign-ups started from the notes show as `auth_page_view` with `from = notes` (every course since 2026-12-09; before that only IB Maths AA, the rest counted as `other`).

**Notes sign-up prompt (guests):** `notes_signup_prompt_view` → `notes_signup_prompt_signup_click` → `auth_page_view` (`from = notes`, `mode = sign-up`) → `signup_submit` / `google_auth_click` → `notes_signup_prompt_complete` with `new_account = true`. Break down by `placement` and `page`; dismiss rate by `placement` shows whether the pop-up annoys more than the card.

**Country.** Cookieless ingestion drops the IP, so PostHog's GeoIP can't place anonymous events. The anonymous client fills `$geoip_country_code` / `$geoip_country_name` from the browser time zone (`src/lib/timezone-country.ts`, generated from the IANA tz database) and adds `country_source: timezone`. It never overrides a real GeoIP country (consented events keep theirs). Approximate: e.g. Asia/Singapore → SG.

## Account activity (our database, every signed-in account)

Per-account activity for **all** signed-in accounts (days active, page views, areas used) is also kept first-party in Supabase (`account_activity_daily`), which survives ad blockers that drop PostHog requests. See `docs/account-activity.md` for the table, the report queries and what to do with each.

## Server events

| Event | Source | Properties |
|---|---|---|
| `$ai_generation` | each Pepper model call (`/api/helper`, sent after the reply with `after()`, `src/lib/helper/llm-analytics.ts`) | PostHog LLM analytics:
- `$ai_trace_id` (one per reply), `$ai_span_id`, `$ai_model`, `$ai_provider`;
- input/output/cache token counts, `$ai_latency` (s), `$ai_stop_reason`;
- `$ai_is_error` (false for a reply the student stopped, which carries `cancelled: true` instead), `$ai_http_status?`;
- `surface`, `mode`, `photo`, `files?`/`pdfs?` (attached with the + button), `visuals?` (show_artifact visuals in the whole reply, on its last round only), `web_searches?` (searches in that call), `bank?`, `tier?`, `round`, `rounds_total`, `refused`, `navigated`;
- `credits_reserved` and `credits_spent` (0 when the credits were given back).

**Never** prompts, replies, tool data or photos. Always carries `user_id`. Person-profile-linked (`account:<id>`) only when the request's browser has opted in (`ppp_analytics_consent` = v2 accepted) **and** the account's acceptance is current; otherwise a random per-reply `anon:` id with no person profile |
| `conversion_outcome` | sign-up confirmation, Stripe `invoice.paid`, lifetime checkout | `outcome` (`signup_confirmed`, `payment_initial_paid`, `payment_renewal_paid`, `lifetime_paid`), `product?`, `interval?`, `identified`, `user_id`; purchases also `bank_scope` (`banks` or `all`), `bank_count`, `banks` (bank slugs the purchase covers, by the same rule as access checks; custom bundles from `selected_bank_ids`; omitted for all-access) |
| `$exception` | unhandled server errors (`onRequestError`) | scrubbed message, `route`, `router_kind`, `route_type`, `method?`, `error_code?`, `digest?`, `correlation_id`, plus `release?` (first 12 of the commit SHA) and `region?` (e.g. `iad1`) on every server exception |
| `$exception` with `error_source: handled_response` | an API route answered 5xx (`withFailureReporting`) | `route`, `http_status`, `error_code`, `bank?`, `stage?`, `storage_provider?`, `correlation_id` (also sent as the `x-correlation-id` response header) |
| `$exception` with `error_source: auth_provider` | auth provider failures | `auth_phase`, `provider_code` |

`conversion_outcome` carries a stable `$insert_id` and `$uuid` per purchase or sign-up, derived only from the event key (invoice, checkout or sign-up id), never from the consent state, so a webhook retry dedupes even across a consent-flag flip.

## Funnels and insights to create in PostHog

Browser events and server conversions don't share a `distinct_id` without consent, so PostHog's funnel builder only links them for people who consented. For signed-in visitors, join on the `user_id` property instead (HogQL), which every browser event, conversion and Pepper generation carries.

**Linked funnels (consented visitors only):**
1. **Prompt to paid:** `consented_upgrade_prompt_view` → `consented_upgrade_prompt_click` → `consented_pricing_view` → `consented_checkout_start` → `conversion_outcome` where `identified = true` and `outcome` is `payment_initial_paid` or `lifetime_paid`. Break down by `placement`.
2. **Free account:** `consented_free_gate_view` → `consented_free_gate_signup_click` → `conversion_outcome` where `identified = true` and `outcome = signup_confirmed`.

3. **Sign-up drop-off (browser only, a real funnel works):** `free_gate_signup_click` (or any `auth_page_view` with `mode = sign-up`) → `signup_submit` → `signup_email_sent` → `email_code_submit`, with `signup_error`, `email_code_error`, `google_auth_click` and `microsoft_auth_click` alongside. Break down by `from`/`bank`. Completed sign-ups are `conversion_outcome` `signup_confirmed` (server; compare totals).

**Everyone (trends and ratios of totals, not funnels):**
4. **Prompt effectiveness:** `upgrade_prompt_click` ÷ `upgrade_prompt_view`, broken down by `placement` and `bank`.
5. **Announcement CTR:** `announcement_click` ÷ `announcement_view` by `type` and `updateId`. Compare with `/updates` pageviews. Upgrades from the card land on `pricing_view` with `from = announcement`.
6. **Which prompts bring buyers to pricing:** `pricing_view` broken down by `from`.
7. **Pricing to paid:** `conversion_outcome` (`payment_initial_paid` + `lifetime_paid`) ÷ `pricing_view`, per week.
8. **Checkout drop-off (browser only, a real funnel works):** `pricing_view` → `checkout_start` → `checkout_returned`, with `checkout_cancelled` as a trend alongside.

**Problem reports (data-quality queue):** a Trends insight on `question_report` (total count), broken down by `bank`, `questionId` and `issue`, shown as a table over the last 30 days. Sort by count; a question reported by several students is the first to check. `consented_question_report` duplicates these for consented visitors, so count only `question_report`.

**Reliability:**
8. `$exception` where `error_source = handled_response`, broken down by `route` and `reason`. Alert on spikes for `/api/assets/sign` and `/api/billing/checkout`.

For revenue counts, count distinct `$insert_id` on `conversion_outcome`. A Stripe delivery that had to be retried is normally counted once, and that keeps it exact.

## Server logs (PostHog Logs)

Vercel Hobby keeps runtime logs for about an hour, so production and preview servers also send structured logs to PostHog Logs (`src/lib/server-logs.ts`, OTLP, 14-day retention, free up to 10 GB a month). Values are code-controlled only: route patterns, enumerated outcomes, counts and durations. Uploads have a two-second abort deadline and run after responses. Every logging caller registers a drain in its own request lifecycle; the first drain snapshots the bounded shared buffer, so an open request cannot prevent a completed request from delivering its records. Empty drains do not POST and ingestion failures remain best-effort.

| Log | Level | Attributes |
| --- | --- | --- |
| `api_request` | info, warn (4xx), error (5xx or thrown) | `route`, `method`, `status`, `duration_ms`, `correlation_id?`, `user_id?`, `bank?`, `stage?`, `storage_provider?` |
| `server_exception` | error | scrubbed `message`, `error_name`, and the exception's properties |
| `asset_signing` | info, error | `provider`, `bank`, `assets`, `long_lived`, `duration_ms`, `outcome`, `message?` |
| `entitlement_read_retry` / `_recovered` / `_failed` | warn, info, error | `attempt(s)`, `error_code` (PGRST303 is Supabase's clock bug) |
| `stripe_webhook` | info | `event_type`, `livemode` |

To trace a failure: take `correlation_id` from `api_request_failed` (browser) or the `x-correlation-id` header, then search it in Logs and Error tracking. Render errors match on `digest`.

Messages pass through `safeErrorMessage`, which returns only fixed diagnostics or normalized templates. Arbitrary text is omitted and exception producers use a generic fallback; parser inputs, dynamic property names outside a small code-controlled vocabulary, quoted secrets and personal prose are never retained as messages. React production errors keep only their code (`React error #418`). A failed script load keeps the `ChunkLoadError` name and only its generated chunk path (`Failed to load chunk /_next/static/immutable/chunks/<file>.js`), or `<chunk>` when the path isn't one; the module id and the browser's cause text are dropped. Known diagnostic outputs remain readable through a second SDK sanitization pass. Server exception names also use an explicit category allowlist.

**Browser context** (`browser-error-context.ts`, on every browser `$exception`) separates our bugs from the visitor's setup. Booleans, counts and fixed vocabularies only; never page text, element or attribute names, or URLs:

| Property | Meaning |
|---|---|
| `page_translated` | Chrome/Edge's `translated-ltr`/`-rtl` class on `<html>`, or `<html lang>` changed from `en`. Translation rewrites text before React hydrates and is the only way we have reproduced React #418 |
| `page_lang` | primary language subtag of `<html lang>` (`en`, `es`, `zh`…), `other` if not a 2–3 letter code, `none` if missing |
| `foreign_elements` | custom elements (tag with a hyphen) on the page that Next didn't render, capped at 50; extensions such as Grammarly add these |
| `foreign_root_attributes` | attributes on `<html>`/`<body>` that our layout, next-themes and scroll locks don't set (extensions such as Dark Reader and Grammarly add these) |
| `page_age_s` | seconds since the page loaded (capped at a day): load-time failures vs long-open tabs running an old release |
| `visibility`, `ready_state` | `document.visibilityState` and `document.readyState` |
| `online`, `connection`, `save_data` | `navigator.onLine`, Network Information `effectiveType` (`slow-2g`…`4g`) and data saver, where the browser exposes them |
| `release` | first 12 characters of the build's commit SHA |

To read a hydration error: `react_mismatch` says what differed; `page_translated` or a non-zero `foreign_*` is a clue that the visitor's browser changed the page, not proof that our render is correct. Compare against reports where both are false before ruling out a bug. Recent events and failed API calls in the same visit are already linked by `$session_id`.

Safari's and Firefox's TypeError/ReferenceError shapes map to fixed templates (`undefined is not an object (evaluating '<expression>')`, `Can't find variable: <identifier>`, `can't access property '<property>', value is undefined`, `Value is null`); the evaluated source text is dropped. Fixed browser texts for failed module loads, aborts, lost connections and `ResizeObserver` loops are kept verbatim.

Expected Next navigation/access markers and explicit auth/limit outcomes are excluded on both browser and server. A keyword such as `cooldown` inside a `ReferenceError` or `TypeError` is not an expected outcome: programming crashes still emit one exception per error object. Each browser error kind (name, scrubbed message and top three scrubbed frames) is reported at most three times per page load, so a throwing timer can't flood error tracking or use up another code location's budget. Page errors are skipped only when every stack line is a recognised browser-extension frame (`chrome-extension://`, `moz-extension://`, …); mixed, eval, unparsed or over-long stacks are still reported.

`user_id` is the signed-in account's Supabase id (a UUID), added automatically to every browser event (except heatmap batches), exceptions, `api_request` and `entitlement_read_*` from the session cookie (`accountIdFromCookieHeader`, decoded without verification, so telemetry only). Signed-out traffic has none. It never splits an issue's grouping. Look the id up in Supabase when you need the person; names and emails never go to PostHog through this path (disclosed in /privacy).


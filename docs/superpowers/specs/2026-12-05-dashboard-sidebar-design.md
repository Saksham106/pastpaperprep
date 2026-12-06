# Dashboard + sidebar navigation: design

Date: 2026-12-05. Owner approved concept D (B's sidebar with A's Home) and asked me to self-review and build.
Mockups: `docs/superpowers/mockups/dashboard/` (start at `concept-d-sidebar-today.html`). Research: `research-raw.md`, `sidebar-research.md`.

## Goal

Signed-in students get an app: a left sidebar, a personal Home, and a fixed set of places that doesn't grow with each feature.
Guests and search engines see exactly today's site.

## The one rule

**The sidebar holds places, not features.** It has four places (Home, Practice, Papers, Notes), a "Yours" group (Progress, My worksheets) and the student's subjects.
A new feature goes in one of three spots:
- the subject's row on Home, if it is per subject (for example predicted papers);
- a tab inside the place it belongs to (for example Predicted inside Papers);
- the "Yours" group, if it is the student's own stuff.

It gets one dismissible "New" line on Home when it launches. Adding a fifth place needs a real reason.

## Who sees what

| Visitor | Pages | Navigation |
|---|---|---|
| Guest / crawler | every page | today's floating top bar, unchanged (same links, same labels, same HTML order) |
| Signed in | app pages (below) | sidebar on desktop (≥1100 px), icon rail from 768 to 1099 px, slim top bar + bottom tabs on phones (<768 px) |
| Signed in | marketing pages (`/`, pricing, guides, legal, about, board landings…) | today's top bar with its "Dashboard" button, unchanged |

App pages are an allowlist: `/dashboard`, `/practice`, `/banks/*`, `/past-papers/*`, `/predicted-papers/*`, `/revision-notes/*`, `/worksheets/*`, `/progress`, `/account/*` and `/subscription/*`.
Anything else keeps the top bar.

### Why this is SEO-safe

- Guests never get the shell. The decision is CSS on `html[data-session="1"]`, which the existing `<head>` script sets before first paint only when a Supabase auth cookie exists. Googlebot has no cookie, so it sees today's layout and today's header links.
- Static and ISR pages stay static. The sidebar is in the same HTML for everyone, hidden by CSS for guests, and its per-student parts load in the browser. No `cookies()` in shared layouts and no new proxy matcher on CDN pages.
- No route renames. `/dashboard` stays where it is. Guests at `/dashboard` still get the "Start practising" picker. `/practice` is new, signed-in focused, and `noindex`, so it can't duplicate the picker in search.
- The sidebar's links are ordinary `<a>` tags. They add a few hundred bytes per page, not kilobytes.
- No layout shift: the shell and its width are chosen before paint (cookie hint, route known at SSR through `usePathname`, collapse preference read by the same `<head>` script).

## Sidebar (desktop)

- 240 px wide, collapsible to a 64 px icon rail with tooltips (research: 240–280 px expanded, 56–72 px rail). The collapse toggle sits next to the logo and has `aria-expanded`; the choice is remembered in localStorage and applied before paint.
- Default state: expanded, except on workspace pages (`/banks/*`, `/worksheets/build`), where it starts as the rail so questions keep their width. A saved choice wins. ⌘\ / Ctrl+\ toggles it (Notion's shortcut; a modifier rather than a bare key, for WCAG 2.1.4).
- A "Skip to content" link comes before the sidebar.
- `/progress` and `/account/*` keep their own settings sub-nav inside the page; the app sidebar sits to its left.
- Order:
  1. Logo (links to `/dashboard`) and the collapse toggle.
  2. Home · Practice · Papers · Notes. Notes only shows when notes are visible.
  3. "Yours": Progress · My worksheets. Free accounts see a lock icon on My worksheets; it opens the existing plan dialog.
  4. "Subjects": up to 6, coloured squares in the subject tones. They come from the same per-student read as Home and are hidden until it loads (it only changes the sidebar, not the page).
  5. Foot: Plans (free accounts only) and the account button (initial + name). It opens a small menu: Plan & credits, Settings, Dark mode, Sign out.
- Item: 40 px high, 20 px icon, 14 px label, 8 px radius. Active item: tinted pill (`--cobalt-faint`, cobalt text) plus `aria-current="page"`. Section labels are 11 px mono caps in muted ink.
- Active rules: Home = `/dashboard`; Practice = `/practice` and `/banks/*`; Papers = `/past-papers/*` and `/predicted-papers/*`; Notes = `/revision-notes/*`; Progress = `/progress`; My worksheets = `/worksheets/*`; account = `/account/*`.
- Pepper keeps its floating "Ask Pepper" button (unchanged behaviour). Moving it into the sidebar is a later step once the launcher exposes an open API (see follow-ups).

## Phone (<768 px, signed in, app pages)

- Slim top bar: logo, then the account button on the right.
- Bottom tab bar: Home · Practice · Papers · Me. 56 px plus the safe area, labels always on, active tab in cobalt. "Me" opens a sheet with Notes, Progress, My worksheets, Plans or Plan & credits, Settings, Dark mode and Sign out.
- Pepper's floating button and other bottom-fixed bars sit above the tab bar (shared offset variable).

## Home (`/dashboard`, signed in)

From top to bottom, each block only when it has content:
1. **Heading row:** "Home" (Young Serif), then the week streak on the right ("3-week streak" plus 5 dots for this week's questions). It links to `/progress`.
2. **Notices that already live on the dashboard** (failed payment, access ending, checkout resume), unchanged.
3. **Continue card** in the subject's tone: subject, topic, "14 of 38 tried · 4 to retry", **Next question** (primary) and Retry (when there's something to retry). This replaces the pinned "Continue" slide and uses the same data and event (`practice_continue_click`).
4. **One "New" line:** the first For-you candidate (new bank, annual offer, new papers, feature with a teaser), or else the Pepper tip. It's dismissible and keeps the existing `announcement_*` / `practice_suggestion_*` events. Never two.
5. **Your subjects:** one row per subject. Icon in the subject tone, name, a one-line status ("Practised today · 2016–2026" or "Free: 2020–2021 papers"), then links: **Topics** (primary), Past papers, Notes (when the subject has a course). Predicted gets added when PR #606 lands.
   - Subjects = banks the student practised (most recent first), then banks their plan includes (unless All Access), capped at 6.
   - "Browse all subjects" links to `/practice`.
   - No subjects yet (new account): this block becomes the subject picker (qualification tabs + subject cards), so Home is never empty and never shows two subject lists.
6. **Plan line** (free accounts only): "Plans add the newest papers, every mark scheme and PDFs. From $6/month." with **See plans**. It replaces the Free-plan card.

The sliding strip, the "Account & settings" dropdown and the My worksheets button leave the dashboard; the sidebar covers them.

## Practice (`/practice`)

Today's subject picker (qualification tabs, subject cards, Included tags, Topics / Full papers modes) on its own page with the heading "Practice". It reads entitlements like `/dashboard` does today. `noindex`. Guests who reach it see the same picker (and the top bar).

## Guests

- Header, footer, home and every public page: unchanged.
- `/dashboard` for guests: unchanged picker ("Start practising").
- Later: a device-local "6 tried · Keep my progress" line on Practice/bank pages (follow-up; needs a small local record of revealed answers).

## Data

- Home: server reads that already run for `/dashboard` (entitlements, parent pass, practice snapshot / Continue data, announcement candidates) plus "practised banks by recency" from the practice snapshot. No new tables, no migrations.
- Sidebar on other app pages: one `GET /api/shell` per full page load, private and `no-store`. It returns `{ subjects: [{ slug, name, tone }], plan: "free" | "paid", name }`. Practised banks come from a cheap read: the latest 300 `attempts` rows (bank and time only, on the existing `user_id` index), not the paged full history. The result is cached in sessionStorage for 10 minutes per account, so later full loads paint subjects at once. Client navigations keep the layout, so no refetch. Home writes its own server-computed subjects to the same cache so both agree.
- HTML budget: the server-rendered sidebar and tab bar must add under 6 KB (uncompressed) to an app page; measured on the built bank page before the PR.

## Analytics

- `nav_click` with `{ surface: "sidebar" | "rail" | "tabbar" | "me_sheet", item }`, so we can see whether people use places, subjects and the account menu.
- Home keeps the existing events. Adds `home_subject_click` with `{ bank, target: "topics" | "papers" | "notes" }`.
- Documented in `docs/analytics-events.md`.

## Accessibility

- `<nav aria-label="App">` for the sidebar and `<nav aria-label="App tabs">` for the tab bar. `aria-current="page"` on the active item.
- Collapse toggle: `aria-expanded` and `aria-controls`. The account menu is a disclosure button with a focus-managed popover (Escape closes it and returns focus). The Me sheet is a native `<dialog>`.
- Targets ≥ 40 px desktop, ≥ 48 px phone. Visible focus ring (site default). Reduced motion turns off the collapse animation.

## Out of scope (follow-ups)

- Pepper inside the sidebar (needs an open API on the launcher).
- Global search in the sidebar.
- Guest device-local progress line and carry-over on sign-up.
- Redirecting signed-in visitors from `/` to `/dashboard` (needs a proxy on `/`, which adds cost per CDN hit; not worth it yet).
- Predicted papers link and Papers tab: PR #606 adds `/predicted-papers`; the active rule already covers it, and the subject-row link is a one-line addition after it merges.

## Self-review

- **Owner taste:** short copy, Young Serif headings, pastel subject tones, plain rows instead of cards inside cards, one banner only, no counts like "1/37", no duplicate subject sections on one page. Checked.
- **Rejected ideas:** no "···" menus on bank cards and no bank header change (the bank page body is untouched). Checked.
- **Risk:** the biggest risk is breaking signed-in pages' layout (sticky offsets assume the 78–100 px floating header). Mitigation: a shared `--chrome-top` variable (today's values for guests, 16 px under the sidebar), plus visual checks of the bank page, past papers, worksheets, progress and account at 3 widths, light and dark.
- **Risk:** stale cookie hint (cookie present, session expired) shows the sidebar until the session check flips the hint off. This already happens with the existing hint; acceptable.

## As built (2026-12-05) — changes from the design above

- **Zero bytes for guests.** The sidebar, rail and tab bar mount in the browser after hydration, and only when `html[data-session="1"]` is set. Server HTML for every visitor gains only a `<div class="site-frame" data-app>` wrapper (`display: contents` for guests) and `id="main-content"` on `<main>`. CSS reserves the sidebar's width before paint for signed-in visitors, so nothing moves when it mounts. This replaces the "under 6 KB" budget: guests and crawlers get none of it.
- **"Dashboard", not "Home".** The page heading stays "Dashboard" (the owner's earlier declutter choice) and the sidebar item matches it, as does the "Dashboard" button signed-in visitors see on marketing pages.
- **The For-you strip stays as it is** (pinned Continue slide, at most one Pepper tip, up to three update cards). Splitting it into a Continue card plus one "New" line is a follow-up; Home drops the strip's Free-plan fallback card and shows the plan line at the bottom instead, so there is still only one plan prompt.
- **Subjects** on Home and in the sidebar come from one cheap read (`recentBanks`: latest 300 `attempts` rows) plus the plan's banks, via `shellStateFor` (`src/lib/shell-subjects.ts`). Home seeds the sidebar's cache with the same list.
- **My worksheets** is a plain link (the worksheets page already handles free accounts); no lock icon.
- **Pepper** moved inside the frame so its button clears the phone tab bar (`--app-tabbar`). Paper reader, paper workspace, paper matrix and periodic-table bars read `--sticky-chrome` / `--app-tabbar` with today's values as fallbacks, so guests see no change.
- `/practice` is in the proxy matcher (session refresh, like `/dashboard`).

## Sub-pages inside the shell (round 2, 2026-12-05)

Owner asked for every app page to be designed for the sidebar. The audit was done at 1280 px with the shell on. Rules, borrowed from Linear, Vercel and GitHub settings:
- **One sidebar.** A page never adds a second left nav. Its own sections become tabs under its heading.
- **One heading style.** Page titles inside the shell use the dashboard's Young Serif size (1.9–2.3 rem). Eyebrows and "back to dashboard" links go: the sidebar already says where you are.
- **Workspaces get the width.** Pages where you work on questions open with the rail.
- **App footer, not the marketing footer.** One slim line: Terms, Privacy, Refunds and hello@pastpaperprep.com as visible text.

Guests are untouched: every change below is CSS scoped to the shell, or markup that only renders inside it.

| Page | Before (in the shell) | After |
|---|---|---|
| Account (Plan & credits, Billing, Referrals, Settings) | Its own boxed left nav next to the app sidebar (two sidebars), email box, 64 px top gap, 3 rem title | Tabs under the title: Plan & credits · Billing · Referrals · Settings. Progress leaves the tabs (it lives in the sidebar), the email box goes, and top spacing and title size match the dashboard |
| Progress | Same boxed left nav | No settings tabs; just the page, at full content width |
| Practice by topic (`/banks/*`) | Public hero: breadcrumb, eyebrow, 2.8 rem title | Compact workspace header: title at 1.6 rem with stats and actions on one row; no breadcrumb or eyebrow (the sidebar marks the subject). The SEO `<h1>` text is unchanged |
| Past paper (`/past-papers/<subject>/<paper>`) | Full sidebar; the PDF toolbar wraps to two rows at 1280 | Opens with the rail, like bank pages. Breadcrumbs stay (board › subject › year help here) |
| Past papers hub / subject / year pages | Fine | Unchanged |
| Notes course and lessons | Fine: the lesson's "On this page" column sits beside the sidebar | Unchanged |
| My worksheets | "← Back to dashboard", "Your work" eyebrow, 3 rem display title | Back link and eyebrow hidden, title matches the dashboard |
| Paper builder | Rail already | Unchanged |
| Practice, Dashboard | Built in round 1 | Unchanged |
| Footer on all app pages | Full marketing footer with skyline and link grid | Slim app footer |

## Device pass (2026-12-05)

Every signed-in page was screenshotted with a local fake session at 1920, 1440, 1280, 1180, 1100, 1024, 820, 768, 700 and 390 px, in light and dark mode. No page scrolled sideways. What was fixed:

- **Wide monitors.** Dashboard rows stretched to 1240 px, and the account tabs were wider than their cards. Dashboard, Practice, My worksheets, Account and Progress now share one centred 1080 px reading width, and the footer lines up with it.
- **Short pages.** The footer floated mid-screen; it now sits at the bottom.
- **Bank toolbar at 641–850 px.** Core/Extended overlapped Filters on iPad portrait. This was an existing bug for guests too, and the picker now keeps its width.
- **Short screens (rail).** The rail's icons ran under the Plans/account icons, because hover names needed `overflow: visible`. The names are now a fixed tooltip, so the icon list scrolls.
- **Account on phones.** There was a 50 px gap under the tabs, and the Settings tab was cut off. The tabs now drop their icons below 520 px. Pepper credits text no longer squeezes beside the pack buttons, which wrap below instead.
- **Builder without a plan.** The notice had no padding and a plain heading.

## Review fixes (2026-12-05)

From the external UI review. Fixed:

- **Past-paper archive.** Variant chips overlapped beside the sidebar at 768–1100 px. The matrix now switches to session cards by its own width (container query: 920 px for four papers, 1010 px for six), not the viewport. Guests at 768–820 px, who had some overlap too, also get the cards.
- **Cheat sheets.** The sheet was sized by `100vw`, so it ran under the right edge next to the sidebar. It now fits its parent.
- **Phone Me sheet.** The page behind it no longer scrolls, and the sheet closes when the screen widens to the sidebar layout. Focus goes back to the opener only if it is still visible.
- **Sidebar shortcut.** The bare `[` key became ⌘\ / Ctrl+\ (WCAG 2.1.4: single-key shortcuts need a modifier, an off switch or focus scope).
- **Signed-in "Practice by topic"** in the public header goes to `/practice` and is marked current there.
- **Small phones.** The account tab row scrolls the current tab into view. The Practice mode switch drops its icons below 380 px, so "Full past papers" fits at 320 px.
- **Dashboard rows.** Topics, Past papers and Notes links are named per subject ("Notes for Chemistry HL").

Not taken, with reasons: the Continue carousel rework and the tablet labelled overlay are already listed follow-ups; removing the Practice mode switch, lighter Topics buttons, and renaming Me to More are design changes nobody asked for; "My account" → /progress was a deliberate choice; the Me sheet already closes on Escape and backdrop click; phone marking-sheet height and the password page backdrop are existing behaviour outside this PR.

## Second review (2026-12-05)

The open-PR review confirmed the fixes above on signed-in Maths and Physics archives from 390 to 1920 px. Fixed:

- **Archive session cards.** The 118 px label column cut off long labels ("Paper 5/6 · Core & Extended" ran 48 px under the chips). Labels now wrap inside the column.
- **Account tabs at 320 px.** The current tab is centred instead of left-aligned, so a cut-off neighbour on each side shows that the row scrolls.

**Merging with #606 (predicted papers):** `layout.tsx` and `HeaderNavigation.tsx` conflict. Keep this PR's `SiteFrame` wrapper and `id="main-content"`, and add #606's `predicted={…}` prop to the header. In `HeaderNavigation`, keep both the `predicted` branch of `current()` and the signed-in `/practice` href. Then add Predicted to the sidebar (follow-up).

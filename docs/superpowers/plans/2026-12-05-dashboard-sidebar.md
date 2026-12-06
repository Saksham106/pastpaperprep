# Dashboard + sidebar: implementation plan

Spec: `docs/superpowers/specs/2026-12-05-dashboard-sidebar-design.md`. Branch `claude/dashboard-plan-66b00f`. One PR, not merged.

## Tasks (in order; each ends with targeted tests + a self-review pass)

1. **Route rules** — `src/lib/app-shell.ts` (`isAppPage`, `isWorkspacePage`, `currentPlace`, `currentBank`, `RAIL_HINT_SCRIPT`). Workspace pages = `/banks/*` and `/worksheets/build`. Unit tests.
2. **Subject picking** — `src/lib/shell-subjects.ts`: `pickSubjects({ recent, included, allAccess, limit: 6 })` (recent first, then included unless All Access, deduped, only known banks) + `recentBanks(supabase, userId)` (latest 300 `attempts` rows, `bank_slug, created_at`, desc). Unit tests.
3. **API** — `src/app/api/shell/route.ts` GET: claims → 401; entitlements + parent pass + recent banks in parallel → `{ subjects, plan, name }`, `private, no-store`, `withFailureReporting`. Route test (signed out, free, paid, entitlement error → 503).
4. **Shell components**
   - `SiteFrame` (client): `usePathname` → `data-app` / `data-workspace` on a wrapper around header + sidebar + content. Renders `AppSidebar` / `AppTabBar` only on app pages.
   - `AppSidebar` (client): logo, collapse toggle (`aria-expanded`, `[` key, localStorage + `html[data-sidebar]`), places, Yours, Subjects (from `useShellData`), foot (Plans for free, account menu with Plan & credits, Settings, theme, Sign out via `signOut` action). `nav_click` events.
   - `AppTabBar` + `AppTopBar` (phone): 4 tabs, Me sheet (`<dialog>`).
   - `useShellData` (client store): reads cache `ppp-shell:<userId>` (10 min) then fetches `/api/shell` once per page load; Home seeds it.
   - Root layout: wrap in `SiteFrame`; add `RAIL_HINT_SCRIPT` to `<head>`; skip link.
5. **CSS** — `src/app/app-shell.css` (imported by the root layout): hidden by default; under `html[data-session="1"] .site-frame[data-app]` the grid, header hidden, breakpoints (≥1100 expanded unless rail chosen or workspace; 768–1099 rail; <768 top bar + tab bar), dark mode, reduced motion. `--chrome-shift` var so sticky offsets on bank, paper, builder and score pages drop by the header's height under the sidebar; Pepper launcher above the tab bar.
6. **Home** — `/dashboard` signed in renders `HomeContent`:
   - heading + streak link; Continue card (from `dashboardPractice`, streamed, reserved height) with retry count/link (`PracticeStrip.retry`); one `HomeNewLine` (first ranked announcement after dismissals/annual offer, else first unsnoozed Pepper tip); `HomeSubjects` rows (Topics primary, Past papers via `usePaperLinks`, Notes via `notesCardForBank` + visibility); empty → `SubjectCatalogue`; free plan line.
   - Guests keep `DashboardContent` unchanged.
7. **Practice** — extract `SubjectCatalogue` from `DashboardContent` (guest output identical; existing tests stay green); `/practice` page (`noindex`, title "Practice") reading entitlements like `/dashboard`; layout mounts the same notices as the dashboard.
8. **Analytics + docs** — `nav_click`, `home_subject_click` in `docs/analytics-events.md`; note in README/launch-setup if routes are listed there.
9. **Gate** — claim a slot (`research/cbse-scoping/locks/seg-N`), `npm run lint`, `npm run typecheck`, `npx vitest run --maxWorkers=3`, `npm run build`. Measure bank-page HTML delta (<6 KB).
10. **Visual check** — `npm run preview:agent`; check signed-out (unchanged header) and signed-in shell (fake auth cookie in the pane only for layout; data calls 401 → sidebar without subjects) at 390 / 900 / 1280 / 1440, light + dark; bank page sticky toolbar; past paper page; account page; Home with fixture data via unit-rendered snapshot. Stop the server.
11. **Review** — one independent code-review subagent over the diff (correctness, SEO/guest invariants, a11y), fix findings, re-gate.
12. **PR** — body with screenshots list, owner steps (none needed: no migration, no env), follow-ups.

## Invariants to test

- Guest HTML: header markup unchanged; no shell visible without `data-session`.
- `isAppPage` false for `/`, `/pricing`, `/articles/*`, board landings, `/login`.
- Home never renders two subject lists; free plan line only without access; one "New" line max.
- `/practice` metadata `noindex`.

# Smart Prefetch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep link prefetching for likely clicks and make dense lists wait for hover, focus or touch.

**Architecture:** `IntentPrefetchLink` gains an `eager` prop. Recently opened banks live in browser storage, and they and included banks pick which bank cards are eager. Past-paper components switch from `next/link` to `IntentPrefetchLink`, with "Next paper" set to eager.

**Tech Stack:** Next.js 16 `<Link prefetch>`, React 19, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-smart-prefetch-design.md`

## Global Constraints

- Storage key `ppp-recent-banks`: bank slugs only, newest first, at most 3, never sent anywhere.
- At most 4 eager bank cards per grid.
- Home fallback popular banks (2026-12-01 data): `igcse`, `igcse-biology-0610`, `igcse-chemistry-0620`, `igcse-physics-0625`.
- `prefetch-policy.ts` (`/login`, `/worksheets/build`) still overrides `eager`.
- Server HTML is unchanged by stored data. Eager choices apply only after mount.

## Review Focus

- Broken or foreign JSON in `ppp-recent-banks`: reads give `[]` and nothing throws.
- `localStorage` unavailable (private mode, or a `setItem` throw): the page still works and no card is eager.
- An All Access user with 45 included banks: only 4 cards are eager.
- Stored slugs not on the page: they're ignored and don't use up the cap.
- Href change on a reused link: the eager flag follows the current props.

---

### Task 1: `eager` on `IntentPrefetchLink`

**Files:** Modify `src/components/IntentPrefetchLink.tsx`. Test `src/components/IntentPrefetchLink.test.tsx`.

**Produces:** `IntentPrefetchLink(props: Omit<LinkProps,'prefetch'> & { eager?: boolean })`.

- [ ] Test `prefetches eager links on viewport (default Next behaviour)`: `<IntentPrefetchLink eager href="/past-papers/x">` has `data-prefetch="null"` before any intent.
- [ ] Test `eager never overrides the no-prefetch policy`: `eager href="/login"` stays `"false"`.
- [ ] Implement: `prefetch={(eager || active) && !prefetchesNothing(href) ? null : false}`. Don't forward `eager` to `<Link>`.
- [ ] Run `npx vitest run src/components/IntentPrefetchLink` and confirm it passes. Commit.

### Task 2: Recent banks and likely-bank selection

**Files:** Create `src/lib/recent-banks.ts` and `src/lib/recent-banks.test.ts`. Modify `src/components/QuestionExplorer.tsx` (remember `bank` on mount).

**Produces:**
- `RECENT_BANKS_KEY = "ppp-recent-banks"`
- `readRecentBanks(): string[]`
- `rememberRecentBank(slug: string): void`
- `pickLikelyBanks({ present, recent, included, popular, cap }: { present: readonly string[]; recent: readonly string[]; included?: readonly string[]; popular?: readonly string[]; cap: number }): Set<string>`
- `HOME_POPULAR_BANKS: readonly string[]`

- [ ] Tests:
  - remember puts newest first, removes duplicates and caps at 3.
  - read returns `[]` for broken JSON, a non-array, or a throwing storage.
  - pick takes recent first, then included, keeps only `present`, and caps at 4 (45 included gives 4).
  - popular is used only when recent and included are both empty.
- [ ] Implement. Wrap storage access in try/catch, as `practice-mode.ts` does. In `QuestionExplorer`, add `useEffect(() => { if (bank) rememberRecentBank(bank); }, [bank])`.
- [ ] Run `npx vitest run src/lib/recent-banks` and confirm it passes. Commit.

### Task 3: Bank cards use likely-bank prefetch

**Files:** Create `src/components/CourseCardsGrid.tsx` (`"use client"`; renders the grid). Modify `src/components/CourseCards.tsx` (it stays server-safe and delegates to the grid), `DashboardContent.tsx` (passes the included slugs) and `MarketingHome.tsx` (passes `HOME_POPULAR_BANKS`). Test `src/components/CourseCardsGrid.test.tsx`.

**Consumes:** Tasks 1 and 2. **Produces:** `CourseCards({ groups, pageTransition?, included?: readonly string[], popular?: readonly string[] })`.

- [ ] Tests, with `next/link` mocked to expose `data-prefetch` as in the Task 1 test:
  - Server render (`renderToString`): every row is `false`, even when storage holds banks.
  - After mount with recent `["ib-sl"]`, the `ib-sl` rows are `null` and the others are `false`.
  - With 6 included banks, exactly 4 rows are eager.
  - With `popular` and no history, the popular rows are eager.
- [ ] Implement. The grid reads recent banks in `useEffect` and keeps `useState<Set<string>>(new Set())`. Topic and paper rows of an eager bank are both eager (only the visible one prefetches).
- [ ] Run `npx vitest run src/components/CourseCards` and confirm it passes. Commit.

### Task 4: Past-paper pages are intent-first

**Files:** Modify `src/components/past-papers/PastPaperPaperPage.tsx`, `PastPaperHub.tsx` and `PastPaperListPage.tsx`, swapping `next/link` for `IntentPrefetchLink` (as `PaperMatrix.tsx` does). The paper page's "Next" link gets `eager`.

- [ ] Run the existing past-paper tests (`npx vitest run src/components/past-papers src/app/past-papers`). Add an assertion that the paper page's Next link is eager and a topic chip is not, with `next/link` mocked as in Task 1.
- [ ] Commit.

### Task 5: Gate

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, then `npm run build`, one at a time, using a shared-Mac test slot.

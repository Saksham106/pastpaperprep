# Smart prefetch — design (2026-12-01)

## Why

48% of all CDN requests (777K of 1.6M, Nov 5 → Dec 1) are Next.js link prefetches. That pushed the team past Flat Rate CDN's included 1M requests, and prefetches also drive ISR reads and Fast Origin Transfer. Prefetching is what makes clicks feel instant, so the goal is to keep it for the links students actually click and stop it for the ones they don't.

## Goals

- Clicks on the likely links stay instant (prefetched before the click).
- Dense lists stop prefetching every visible link.
- Cut prefetch requests by roughly 40%. Measure it with `vercel metrics vercel.request.count --group-by isPrefetchRequest`, comparing a week before and a week after.

**Non-goals:** Partial Prefetching or Cache Components; changing page rendering; touching links that already use `IntentPrefetchLink`.

**Anti-goals:** a visible slowdown on the common path (dashboard → own bank, paper → next paper); hydration mismatches (#418).

## Evidence (last 3 days of prefetches, PostHog next-page data for 30 days)

| Source → target | Share of top prefetch pairs | What people open |
|---|---|---|
| Dashboard → bank cards (`CourseCards`) | 17% | 65% open a bank, 45 distinct; their own banks |
| Paper page → bank, once per topic chip (`PastPaperPaperPage`) | 10% | rarely |
| Board hub → subject rows (`PastPaperHub`) | 10% | 71% open one subject |
| Home → bank cards (`CourseCards`) | 10% | 39% open a bank; the top 4 banks cover 41% |
| Paper page → other papers, prev/next | 10% | 65% go to another paper |
| Subject page → session code links (`PastPaperListPage`) | 8% | one paper |

## Approaches considered

- **A. Hover/touch only on dense lists.** Simplest, but every click waits for the hover head start.
- **B. A, plus eager prefetch for a few likely links per page (chosen by the owner).** Keeps the common path instant at about the same savings.
- **C. Next 16 Partial Prefetching.** One shared shell per route, but it needs Cache Components across the whole site. Too large and risky for the gain.

## Design (B)

1. **`IntentPrefetchLink` gains `eager?: boolean`.** When it's true, the link prefetches on viewport like a normal `<Link>`. Otherwise it keeps today's hover/focus/touch behaviour. `prefetch-policy.ts` still wins.
2. **Recent banks (client-only).** Opening a bank page records its slug in `localStorage` (`ppp-recent-banks`, the newest 3, slugs only, never sent anywhere). It's read after mount, so server HTML is unchanged and nothing can mismatch on hydration.
3. **Bank cards (`CourseCards`, dashboard and home).** Rows use `IntentPrefetchLink`. A row is eager if the bank is one of the student's recent banks or an included (paid) bank. On the dashboard, eager rows are capped at 4. On home, a visitor with no recent banks gets the four most-opened banks from the data: `igcse`, `igcse-biology-0610`, `igcse-chemistry-0620`, `igcse-physics-0625`. That list is a dated constant to refresh now and then.
4. **Paper page (`PastPaperPaperPage`).** The "Next" paper link is eager. Previous, topic chips, breadcrumbs and bank links become intent-only.
5. **Board hub (`PastPaperHub`) and subject page session links (`PastPaperListPage`).** Intent-only. Clicks there are spread too widely to predict cheaply.

## Left to the builder

- Exact eager caps and file layout for the recent-banks helper.
- Tests: eager links prefetch on viewport and intent links don't, recent-banks storage is capped and tolerates broken JSON, and server markup is the same with and without stored banks.

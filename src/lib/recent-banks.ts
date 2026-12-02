// Browser-only memory of the banks a student opened last. Slugs only, kept in this browser,
// never sent anywhere; it decides which bank cards prefetch before a hover (CourseCardsGrid).
export const RECENT_BANKS_KEY = "ppp-recent-banks";
const RECENT_LIMIT = 3;
const SLUG = /^[a-z0-9-]{1,64}$/;

/**
 * Banks first-time home visitors open most (PostHog next-page clicks from /, 30 days to
 * 2026-12-01: these four took 41% of bank clicks). Refresh now and then.
 */
export const HOME_POPULAR_BANKS: readonly string[] = ["igcse", "igcse-biology-0610", "igcse-chemistry-0620", "igcse-physics-0625"];

export function readRecentBanks(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(RECENT_BANKS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((slug): slug is string => typeof slug === "string" && SLUG.test(slug)).slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberRecentBank(slug: string) {
  if (!SLUG.test(slug)) return;
  const next = [slug, ...readRecentBanks().filter((other) => other !== slug)].slice(0, RECENT_LIMIT);
  try { window.localStorage.setItem(RECENT_BANKS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
}

/**
 * The bank cards worth prefetching on sight: recently opened first, then included (paid) banks,
 * and the popular list only when there is no history at all. Slugs not on the page are ignored.
 */
export function pickLikelyBanks({ present, recent, included = [], popular = [], cap }: {
  present: readonly string[];
  recent: readonly string[];
  included?: readonly string[];
  popular?: readonly string[];
  cap: number;
}): Set<string> {
  const onPage = new Set(present);
  const personal = [...recent, ...included].filter((slug) => onPage.has(slug));
  const candidates = personal.length > 0 ? personal : popular.filter((slug) => onPage.has(slug));
  return new Set([...new Set(candidates)].slice(0, cap));
}

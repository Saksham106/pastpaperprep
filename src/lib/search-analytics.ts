import { useEffect, useRef } from "react";
import { trackProductEvent } from "@/lib/product-analytics";

/**
 * What students type into the site's search boxes, so we can see what they look for and which searches find nothing
 * (owner decision 2026-12-04). Trimmed, lower-cased, spaces collapsed and capped, so it reads as a search term and can't
 * carry a long paste.
 */
export const SEARCH_QUERY_MAX = 100;
export function searchQuery(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLocaleLowerCase().slice(0, SEARCH_QUERY_MAX);
}

/** Wait after the last keystroke before a search counts as finished. */
export const SEARCH_SETTLE_MS = 1500;

export type SearchSurface = "home" | "past_papers" | "bank";

/**
 * One `search_settled` event per finished search: the query once typing has stopped and the results are in, never per
 * keystroke and never twice for the same query in a row. `results` is null while they're still loading.
 */
export function useSettledSearch(surface: SearchSurface, text: string, results: number | null, extra: Record<string, string | number | boolean> = {}) {
  const reported = useRef("");
  const query = searchQuery(text);
  const extraKey = JSON.stringify(extra);
  useEffect(() => {
    if (query.length < 2) { reported.current = ""; return; }
    if (results === null || reported.current === query) return;
    const timer = setTimeout(() => {
      reported.current = query;
      trackProductEvent("search_settled", { surface, query, results, found: results > 0, ...JSON.parse(extraKey) as Record<string, string | number | boolean> });
    }, SEARCH_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [surface, query, results, extraKey]);
}

import { useCallback, useEffect, useRef } from "react";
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
 *
 * A search also finishes when the student acts on it: call the returned `settle()` when they submit or pick a result,
 * and a search still waiting is reported when the box unmounts (they navigated away). Otherwise quick, successful
 * searches would go unreported while misses (which leave the student sitting on the box) always count.
 */
export function useSettledSearch(surface: SearchSurface, text: string, results: number | null, extra: Record<string, string | number | boolean> = {}): () => void {
  const reported = useRef("");
  const pending = useRef<Record<string, string | number | boolean> | null>(null);
  const query = searchQuery(text);
  const extraKey = JSON.stringify(extra);
  const settle = useCallback(() => {
    const event = pending.current;
    pending.current = null;
    if (!event || reported.current === event.query) return;
    reported.current = String(event.query);
    trackProductEvent("search_settled", event);
  }, []);
  useEffect(() => {
    if (query.length < 2) { reported.current = ""; pending.current = null; return; }
    if (results === null || reported.current === query) { pending.current = null; return; }
    pending.current = { surface, query, results, found: results > 0, ...JSON.parse(extraKey) as Record<string, string | number | boolean> };
    const timer = setTimeout(settle, SEARCH_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [surface, query, results, extraKey, settle]);
  // Leaving the page (a picked result, a link) ends the search too.
  useEffect(() => settle, [settle]);
  return settle;
}

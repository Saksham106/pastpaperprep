"use client";

import { useEffect } from "react";
import { trackProductEvent } from "@/lib/product-analytics";
import type { Suggestion, SuggestionDismissals } from "@/lib/practice-progress";

const COOKIE = "ppp-tz";
const dismissKey = (userId: string) => `ppp-practice-dismissed:${userId}`;

/** Keeps the time-zone cookie current so the server counts days and weeks on the student's clock. */
export function usePracticeTimeZone() {
  useEffect(() => {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!zone || document.cookie.split("; ").includes(`${COOKIE}=${encodeURIComponent(zone)}`)) return;
      document.cookie = `${COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    } catch { /* the server falls back to UTC */ }
  }, []);
}

export function readDismissals(userId: string): SuggestionDismissals {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(dismissKey(userId)) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, at]) => typeof at === "number")) as SuggestionDismissals;
  } catch {
    return {};
  }
}

export function writeDismissal(userId: string, key: string, at = Date.now()) {
  try {
    window.localStorage.setItem(dismissKey(userId), JSON.stringify({ ...readDismissals(userId), [key]: at }));
  } catch { /* private mode: it comes back next visit */ }
}

export type PreferenceChange = { examMonth: string | null } | { examPrompt: "dismissed" } | { streaks: boolean } | { suggestions: boolean };

export async function savePreference(change: PreferenceChange): Promise<boolean> {
  try {
    const response = await fetch("/api/practice/preferences", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
    return response.ok;
  } catch {
    return false;
  }
}

export function trackSuggestion(event: "shown" | "accepted" | "dismissed", item: Suggestion, bank?: string) {
  trackProductEvent(`practice_suggestion_${event}`, { kind: item.kind, bank });
}

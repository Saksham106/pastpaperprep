"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { createPersistedStore } from "./persisted-store";

// "My options" for grouped courses: the topic numbers a student studies, comma-separated, per device.
const optionStores = new Map<string, ReturnType<typeof createPersistedStore>>();
function optionStore(slug: string) {
  const key = `notes-options:${slug}`;
  let store = optionStores.get(key);
  if (!store) {
    store = createPersistedStore(key, `${key}-change`);
    optionStores.set(key, store);
  }
  return store;
}

/** The chosen option topics (empty: none chosen, so every option shows) and a setter. The course home and the lesson footer share it. */
export function useNotesOptions(slug: string): [Set<number>, (next: Set<number>) => void] {
  const store = optionStore(slug);
  const raw = useSyncExternalStore(store.subscribe, store.read, () => null);
  const chosen = useMemo(() => new Set((raw ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0)), [raw]);
  const set = useCallback((next: Set<number>) => store.write([...next].sort((a, b) => a - b).join(",")), [store]);
  return [chosen, set];
}

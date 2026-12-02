"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import { pickLikelyBanks, readRecentBanks } from "@/lib/recent-banks";

/** Bank cards that prefetch on sight; the rest wait for hover, focus or touch. */
export const LIKELY_BANK_CAP = 4;

const LikelyBanks = createContext<ReadonlySet<string>>(new Set());

/**
 * Chooses the likely bank cards after mount, from this browser's recent banks, the student's
 * included banks and (home only) the popular list. Server HTML never depends on it.
 */
export function LikelyBanksProvider({ present, included, popular, children }: {
  present: readonly string[];
  included?: readonly string[];
  popular?: readonly string[];
  children: ReactNode;
}) {
  // Server render and hydration see no stored banks; the browser value applies right after.
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const recent = useSyncExternalStore(subscribeToStorage, recentBanksSnapshot, () => "[]");
  const key = JSON.stringify([present, included ?? [], popular ?? []]);
  const likely = useMemo(() => {
    if (!hydrated) return new Set<string>();
    const [presentNow, includedNow, popularNow] = JSON.parse(key) as [string[], string[], string[]];
    return pickLikelyBanks({ present: presentNow, recent: JSON.parse(recent) as string[], included: includedNow, popular: popularNow, cap: LIKELY_BANK_CAP });
  }, [hydrated, key, recent]);
  return <LikelyBanks.Provider value={likely}>{children}</LikelyBanks.Provider>;
}

const subscribeNothing = () => () => {};
// A string snapshot keeps useSyncExternalStore's equality check stable between renders.
const recentBanksSnapshot = () => JSON.stringify(readRecentBanks());
function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function CourseRowLink({ bankSlug, ...props }: Omit<ComponentProps<typeof IntentPrefetchLink>, "eager"> & { bankSlug: string }) {
  return <IntentPrefetchLink {...props} eager={useContext(LikelyBanks).has(bankSlug)} />;
}

"use client";

import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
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
  const [likely, setLikely] = useState<ReadonlySet<string>>(() => new Set());
  const key = JSON.stringify([present, included ?? [], popular ?? []]);
  useEffect(() => {
    const [presentNow, includedNow, popularNow] = JSON.parse(key) as [string[], string[], string[]];
    setLikely(pickLikelyBanks({ present: presentNow, recent: readRecentBanks(), included: includedNow, popular: popularNow, cap: LIKELY_BANK_CAP }));
  }, [key]);
  return <LikelyBanks.Provider value={likely}>{children}</LikelyBanks.Provider>;
}

export function CourseRowLink({ bankSlug, ...props }: Omit<ComponentProps<typeof IntentPrefetchLink>, "eager"> & { bankSlug: string }) {
  return <IntentPrefetchLink {...props} eager={useContext(LikelyBanks).has(bankSlug)} />;
}

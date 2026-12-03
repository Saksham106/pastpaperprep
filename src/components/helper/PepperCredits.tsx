"use client";

import Link from "next/link";
import { resetDay, type HelperCredits } from "@/lib/helper/credits";
import { trackProductEvent } from "@/lib/product-analytics";
import styles from "./helper.module.css";

/** Plan and pack credits a student can still spend. */
export const creditsLeft = (credits: HelperCredits): number => credits.planLeft + credits.packLeft;

/** Shown when a message can't be paid for: when credits come back, and how to get more now. */
export function OutOfCredits({ credits, surface }: { credits: HelperCredits; surface: string }) {
  return (
    <div className={styles.outOfCredits}>
      <p>Your weekly credits come back {resetDay(credits.resetsAt)}.</p>
      <div className={styles.outActions}>
        <Link className="button primary" href="/account#pepper-credits" onClick={() => trackProductEvent("helper_credits_click", { surface, action: "packs" })}>Get more credits</Link>
        {credits.tier === "free" && <Link className="button secondary" href="/pricing" onClick={() => trackProductEvent("helper_credits_click", { surface, action: "upgrade" })}>Upgrade</Link>}
      </div>
    </div>
  );
}

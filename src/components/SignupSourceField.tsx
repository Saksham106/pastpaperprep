"use client";

import { useEffect, useSyncExternalStore } from "react";
import { readFirstTouch, rememberFirstTouch, SIGNUP_SOURCE_FIELD, subscribeFirstTouch } from "@/lib/signup-source";

/**
 * Hidden field that posts how this tab first found us with a sign-up form (see src/lib/signup-source.ts).
 * It captures the first touch itself rather than waiting for SiteTelemetry, and re-reads when the capture lands, so a
 * visitor who arrives straight on /login still posts the source.
 */
export function SignupSourceField() {
  const value = useSyncExternalStore(subscribeFirstTouch, readFirstTouch, () => "");
  useEffect(() => { rememberFirstTouch(); }, []);
  return <input type="hidden" name={SIGNUP_SOURCE_FIELD} value={value} />;
}

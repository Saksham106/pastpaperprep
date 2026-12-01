"use client";

import { useSyncExternalStore } from "react";
import { readFirstTouch, SIGNUP_SOURCE_FIELD } from "@/lib/signup-source";

const subscribe = () => () => {};

/** Hidden field that posts how this visit found us with a sign-up form (see src/lib/signup-source.ts). */
export function SignupSourceField() {
  const value = useSyncExternalStore(subscribe, readFirstTouch, () => "");
  return <input type="hidden" name={SIGNUP_SOURCE_FIELD} value={value} />;
}

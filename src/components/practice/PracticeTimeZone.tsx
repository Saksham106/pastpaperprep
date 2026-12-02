"use client";

import { usePracticeTimeZone } from "@/components/practice/practice-client";

/** Renders nothing; keeps the time-zone cookie current for practice weeks. */
export function PracticeTimeZone() {
  usePracticeTimeZone();
  return null;
}

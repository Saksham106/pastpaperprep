"use client";

import { requestPracticeMode } from "@/lib/practice-mode";

/** Full papers mode on a board with none yet: say so, and offer the one way forward (back to topic practice). */
export function PapersComingSoon({ text, action, className }: { text: string; action: string; className?: string }) {
  return <div className={className} role="note">
    <p>{text}</p>
    <button type="button" className="button secondary" onClick={() => requestPracticeMode("topics")}>{action}</button>
  </div>;
}

"use client";

import { useState, type FocusEvent, type MouseEvent } from "react";
import { Info } from "@phosphor-icons/react";
import { emailHint } from "@/lib/email-hints";
import { trackProductEvent } from "@/lib/product-analytics";

/** Hint for the form's uncontrolled `email` input: checked on blur, never while typing, never blocking submit. */
export function useEmailHint() {
  const [value, setValue] = useState("");
  const hint = emailHint(value);
  const onBlur = (event: FocusEvent<HTMLInputElement>) => setValue(event.currentTarget.value);
  const fix = (event: MouseEvent<HTMLButtonElement>, suggestion: string) => {
    const input = event.currentTarget.form?.elements.namedItem("email");
    if (input instanceof HTMLInputElement) {
      input.value = suggestion;
      input.focus();
    }
    setValue(suggestion);
    trackProductEvent("email_typo_fix", {});
  };
  // The live region stays mounted so screen readers announce the hint when it appears.
  const node = (
    <div className="email-hint-slot" aria-live="polite">
      {hint?.kind === "typo" && <p className="email-hint">Did you mean <button type="button" className="email-hint-fix" onClick={(event) => fix(event, hint.suggestion)}>{hint.suggestion}</button>?</p>}
      {hint?.kind === "school" && <p className="email-hint"><Info aria-hidden="true" /> School inboxes sometimes hold our emails. Microsoft or Google sign-in skips that.</p>}
    </div>
  );
  return { onBlur, node };
}

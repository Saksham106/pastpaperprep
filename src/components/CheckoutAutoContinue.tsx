"use client";

import { useEffect, useRef, useState } from "react";
import { CheckoutErrorNotice } from "@/components/BillingActions";
import { requestCheckout } from "@/lib/checkout-request";
import type { CheckoutSelection } from "@/lib/checkout-resume";
import type { CheckoutErrorCopy } from "@/lib/checkout-errors";

function defaultNavigate(url: string) { window.location.assign(url); }

/** Drops `continue=1` from the address, so Back from Stripe lands on the plan instead of reopening checkout. */
export function stripContinueParam() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("continue")) return;
    url.searchParams.delete("continue");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  } catch { /* Best effort: the worst case is one more checkout click. */ }
}

/**
 * After a student signs in from a checkout button, open Stripe for the plan they picked without a
 * second click. Runs once per page load; the parent mounts it only for a signed-in student with no
 * paid plan. If the server refuses, the page stays put and says why.
 */
export function CheckoutAutoContinue({ selection, navigate = defaultNavigate }: { selection: CheckoutSelection | null; navigate?: (url: string) => void }) {
  const started = useRef(false);
  // A late answer must not pull a student who already left this page off to Stripe.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [state, setState] = useState<{ kind: "pending" } | { kind: "idle" } | { kind: "error"; copy: CheckoutErrorCopy }>(() => selection ? { kind: "pending" } : { kind: "idle" });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    stripContinueParam();
    if (!selection) return;
    void requestCheckout({ ...selection, source: "auto_continue" }).then((result) => {
      if (!mounted.current) return;
      if (result.kind === "redirect") return navigate(result.url);
      if (result.kind === "manage") return navigate("/account/subscription");
      setState(result.kind === "error" ? { kind: "error", copy: result.copy } : { kind: "idle" });
    });
  }, [selection, navigate]);

  if (state.kind === "pending") return <p className="shell checkout-auto-continue" role="status">Opening checkout…</p>;
  if (state.kind === "error") return <div className="shell checkout-auto-continue"><CheckoutErrorNotice error={state.copy} navigate={navigate} /></div>;
  return null;
}

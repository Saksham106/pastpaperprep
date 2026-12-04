"use client";

import { useEffect, useRef, useState } from "react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { PasswordSignUpForm } from "@/components/PasswordSignUpForm";
import { SignInMethods } from "@/components/SignInMethods";
import { authDestination } from "@/lib/auth-funnel";
import { trackProductEvent } from "@/lib/product-analytics";

type AuthMode = "sign-in" | "sign-up";

/** Set when sign-in interrupted a checkout: the plan they picked and today's price. */
export type AuthCheckoutContext = { label: string; price: string; banks?: string; billedYearly?: true };

export function AuthEntry({ next, hasLinkError = false, hasGoogleError = false, initialMode = "sign-in", checkout }: { next: string; hasLinkError?: boolean; hasGoogleError?: boolean; initialMode?: AuthMode; checkout?: AuthCheckoutContext }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const signingIn = mode === "sign-in";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousModeRef = useRef(mode);
  const checkoutFlow = Boolean(checkout);

  // One view per mode shown, so the sign-up funnel starts where the form is actually seen.
  useEffect(() => {
    trackProductEvent("auth_page_view", { mode, ...authDestination(next), ...(checkoutFlow ? { checkout: true } : {}) });
  }, [mode, next, checkoutFlow]);

  useEffect(() => {
    if (previousModeRef.current === mode) return;
    previousModeRef.current = mode;
    headingRef.current?.focus();
  }, [mode]);

  return (
    <>
      {checkout ? <>
        <p className="eyebrow">One step to checkout</p>
        <h1 ref={headingRef} tabIndex={-1}>{signingIn ? "Sign in to continue." : "Create an account."}</h1>
        <div className="auth-checkout-plan">
          <p><strong>{checkout.label}</strong>{checkout.banks ? <span>{checkout.banks}</span> : null}</p>
          <p className="auth-checkout-price">{checkout.price}{checkout.billedYearly ? <span>billed yearly</span> : null}</p>
        </div>
        <p>{signingIn ? "Checkout opens right after you sign in." : "Checkout opens right after."}</p>
      </> : <>
        <p className="eyebrow">{signingIn ? "Your study space" : "Start studying"}</p>
        <h1 ref={headingRef} tabIndex={-1}>{signingIn ? "Sign in to PastPaperPrep." : "Create your account."}</h1>
        <p>{signingIn
          ? "Your saved questions, filters, and progress are waiting."
          : "Save questions, track progress, and keep your revision in one place."}</p>
      </>}

      {signingIn && hasLinkError && (
        <p className="form-message error auth-link-error" role="alert">
          That sign-in link is invalid or expired. Request a fresh one below.
        </p>
      )}

      {hasGoogleError && <p className="form-message error auth-link-error" role="alert">Google sign-in didn’t finish. Try again.</p>}

      <GoogleSignInButton next={next} mode={mode} />
      <div className="auth-divider"><span>or use email</span></div>

      {signingIn ? <SignInMethods next={next} initialMethod={hasLinkError ? "email" : "password"} /> : <PasswordSignUpForm next={next} />}

      <div className="auth-mode-switch" role="group" aria-label="Account options">
        <span>{signingIn ? "New here?" : "Already have an account?"}</span>
        <button type="button" onClick={() => setMode(signingIn ? "sign-up" : "sign-in")}>
          {signingIn ? "Create a free account" : "Sign in instead"}
        </button>
      </div>
    </>
  );
}

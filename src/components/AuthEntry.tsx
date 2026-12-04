"use client";

import { useEffect, useRef, useState } from "react";
import { GoogleSignInButton, MicrosoftSignInButton } from "@/components/OAuthSignInButtons";
import { PasswordSignUpForm } from "@/components/PasswordSignUpForm";
import { SignInMethods } from "@/components/SignInMethods";
import { SignupQuote } from "@/components/SignupQuote";
import { authDestination } from "@/lib/auth-funnel";
import { trackProductEvent } from "@/lib/product-analytics";
import { HOME_TESTIMONIALS, PRICING_TESTIMONIALS, SIGNUP_GATE_TESTIMONIAL } from "@/lib/testimonials";

type AuthMode = "sign-in" | "sign-up";

/** Set when sign-in interrupted a checkout: the plan they picked and today's price (annual plans also carry the yearly total). */
export type AuthCheckoutContext = { label: string; price: string; banks?: string; billedYearly?: true; yearlyPrice?: string };

const SIGNUP_QUOTES = [SIGNUP_GATE_TESTIMONIAL, ...HOME_TESTIMONIALS];

export function AuthEntry({ next, hasLinkError = false, oauthError = null, initialMode = "sign-in", checkout }: { next: string; hasLinkError?: boolean; oauthError?: "google" | "microsoft" | null; initialMode?: AuthMode; checkout?: AuthCheckoutContext }) {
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

  const heading = checkout
    ? signingIn ? "Sign in to check out" : "Sign up to check out"
    : signingIn ? "Welcome back" : "Create your free account";
  const subline = signingIn ? "Pick up where you left off." : "Save questions and track your progress.";

  // Keyed by mode so the content rises in again when the student switches between sign-in and sign-up.
  return (
    <div className="auth-calm-body" key={mode}>
      <h1 ref={headingRef} tabIndex={-1}>{heading}</h1>
      {checkout ? (
        <div className="auth-checkout-plan">
          <p><strong>{checkout.label}</strong>{checkout.banks ? <span>{checkout.banks}</span> : null}</p>
          {checkout.yearlyPrice
            ? <p className="auth-checkout-price">{checkout.yearlyPrice}<span>{checkout.price}</span></p>
            : <p className="auth-checkout-price">{checkout.price}{checkout.billedYearly ? <span>billed yearly</span> : null}</p>}
        </div>
      ) : <p className="auth-subline">{subline}</p>}

      {signingIn && hasLinkError && (
        <p className="form-message error auth-link-error" role="alert">
          That sign-in link is invalid or expired. Request a fresh one below.
        </p>
      )}

      {oauthError && <p className="form-message error auth-link-error" role="alert">{oauthError === "microsoft" ? "Microsoft" : "Google"} sign-in didn’t finish. Try again.</p>}

      <div className="oauth-buttons">
        <GoogleSignInButton next={next} mode={mode} />
        <MicrosoftSignInButton next={next} mode={mode} />
      </div>
      <div className="auth-divider"><span>or</span></div>

      {signingIn ? <SignInMethods next={next} initialMethod={hasLinkError ? "email" : "password"} /> : <PasswordSignUpForm next={next} />}

      <p className="auth-mode-switch">
        {signingIn ? "New here?" : "Have an account?"}{" "}
        <button type="button" onClick={() => setMode(signingIn ? "sign-up" : "sign-in")}>
          {signingIn ? "Create a free account" : "Sign in"}
        </button>
      </p>

      {!signingIn && <SignupQuote quotes={checkout ? PRICING_TESTIMONIALS : SIGNUP_QUOTES} />}
    </div>
  );
}

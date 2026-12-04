"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { REFERRAL_COOKIE } from "@/lib/referral";
import { isValidEmail, isValidEmailCode, isValidPassword, normalizeEmailCode, safeNextPath, type MagicLinkState } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { captureConversionOutcome } from "@/lib/server-conversion-analytics";
import { ANALYTICS_CONSENT_VERSION, parseAnalyticsConsent } from "@/lib/analytics-consent";
import { createAuthAttemptId, logAuthDiagnostic } from "@/lib/auth-diagnostics";
import { oauthAuthorizationUrl, type OAuthProvider } from "@/lib/oauth-pkce";
import { completeEmailVerification } from "@/lib/email-verification";
import { postAuthDestination } from "@/lib/post-auth-destination";
import { parseSignupSource, SIGNUP_SOURCE_COOKIE, SIGNUP_SOURCE_FIELD } from "@/lib/signup-source";

export async function requestMagicLink(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeNextPath(String(formData.get("next") ?? "/account"));

  if (!isValidEmail(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const attemptId = createAuthAttemptId();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const handoffUrl = new URL("/auth/email-link", siteUrl);
  handoffUrl.searchParams.set("next", next);
  handoffUrl.searchParams.set("auth_attempt", attemptId);
  logAuthDiagnostic({ attemptId, phase: "magic_link_requested" });

  try {
    const supabase = await createClient();
    // Supabase only applies `data` when this request creates the account, so a returning user's source is never overwritten.
    const signupSource = parseSignupSource(formData.get(SIGNUP_SOURCE_FIELD));
    const { error } = await supabase.auth.signInWithOtp({
      email, options: { emailRedirectTo: handoffUrl.toString(), shouldCreateUser: true, ...(signupSource ? { data: { signup_source: signupSource } } : {}) },
    });
    if (error) {
      logAuthDiagnostic({ attemptId, phase: "magic_link_result", outcome: "rejected", providerCode: error.code ?? "unknown" });
      const message = error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit"
        ? "An earlier email may already be on its way. Check your inbox and spam or junk folder, wait a minute, then request another link."
        : "We couldn’t send the sign-in link. Try again in a minute.";
      return { status: "error", message };
    }
  } catch {
    logAuthDiagnostic({ attemptId, phase: "magic_link_result", outcome: "rejected", providerCode: "unexpected_failure" });
    return { status: "error", message: "We couldn’t send the sign-in link. Try again in a minute." };
  }
  logAuthDiagnostic({ attemptId, phase: "magic_link_result", outcome: "accepted" });
  return { status: "success", message: "Check your email. Your secure sign-in link is on its way." };
}

export async function signInWithPassword(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? "/account"));

  if (!isValidEmail(email) || !password) {
    return { status: "error", message: "Enter your email and password." };
  }

  const attemptId = createAuthAttemptId();
  logAuthDiagnostic({ attemptId, phase: "password_signin_requested" });
  let supabase: Awaited<ReturnType<typeof createClient>>;
  let result: Awaited<ReturnType<Awaited<ReturnType<typeof createClient>>["auth"]["signInWithPassword"]>>;
  try {
    supabase = await createClient();
    result = await supabase.auth.signInWithPassword({ email, password });
  } catch {
    logAuthDiagnostic({ attemptId, phase: "password_signin_result", outcome: "rejected", providerCode: "unexpected_failure" });
    return { status: "error", message: "We couldn’t sign you in. Try again. If you just signed up, confirm your email first; check your inbox and spam or junk folder." };
  }
  const { error } = result;
  if (error) {
    logAuthDiagnostic({ attemptId, phase: "password_signin_result", outcome: "rejected", providerCode: error.code ?? "unknown" });
    return { status: "error", message: "We couldn’t sign you in. If you just signed up, confirm your email first; check your inbox and spam or junk folder, then try again." };
  }
  logAuthDiagnostic({ attemptId, phase: "password_signin_result", outcome: "accepted" });

  redirect(await postAuthDestination(supabase, result.data?.user?.id, next));
}

export async function createAccountWithPassword(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("passwordConfirmation") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? "/account"));

  if (!isValidEmail(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }
  if (!isValidPassword(password)) {
    return { status: "error", message: "Use 12-72 characters for your password." };
  }
  if (password !== confirmation) {
    return { status: "error", message: "Those passwords do not match." };
  }

  const attemptId = createAuthAttemptId();
  logAuthDiagnostic({ attemptId, phase: "signup_requested" });
  const supabase = await createClient().catch(() => null);
  if (!supabase) {
    logAuthDiagnostic({ attemptId, phase: "signup_result", outcome: "rejected", providerCode: "unexpected_failure" });
    return { status: "error", message: "We couldn’t create your account. Try again in a minute." };
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const handoffUrl = new URL("/auth/email-link", siteUrl);
  handoffUrl.searchParams.set("next", next);
  handoffUrl.searchParams.set("auth_attempt", attemptId);
  const consent = parseAnalyticsConsent((await cookies()).get("ppp_analytics_consent")?.value);
  const signupSource = parseSignupSource(formData.get(SIGNUP_SOURCE_FIELD));
  const metadata = {
    ...(consent === null ? {} : { analytics_consent: { accepted: consent, version: ANALYTICS_CONSENT_VERSION, updated_at: new Date().toISOString() } }),
    ...(signupSource ? { signup_source: signupSource } : {}),
  };
  const options = Object.keys(metadata).length === 0 ? { emailRedirectTo: handoffUrl.toString() } : { emailRedirectTo: handoffUrl.toString(), data: metadata };
  const result = await supabase.auth.signUp({
    email,
    password,
    options,
  }).catch(() => null);

  if (!result || result.error) {
    logAuthDiagnostic({ attemptId, phase: "signup_result", outcome: "rejected", providerCode: result?.error?.code ?? (result ? "unknown" : "unexpected_failure") });
    const code = result?.error?.code;
    const message = code === "over_email_send_rate_limit" || code === "over_request_rate_limit"
      ? "An earlier email may already be on its way. Check your inbox and spam or junk folder, wait a minute, then try again."
      : "We couldn’t create your account. Try again in a minute.";
    return { status: "error", message };
  }
  logAuthDiagnostic({ attemptId, phase: "signup_result", outcome: "accepted" });
  const { data } = result;
  if (data.session) {
    if (data.user?.id) {
      await captureConversionOutcome({ userId: data.user.id, outcome: "signup_confirmed", eventKey: `signup:${data.user.id}`, occurredAt: data.user.email_confirmed_at ?? data.user.confirmed_at ?? data.user.created_at });
    }
    if (data.user?.id && data.user.created_at) {
      const { bindReferralToAuthenticatedUser } = await import("@/lib/referral-account");
      await bindReferralToAuthenticatedUser(data.user.id, data.user.created_at, (await cookies()).get(REFERRAL_COOKIE)?.value);
    }
    redirect(next);
  }

  return { status: "success", message: "Check your email to confirm your account." };
}

export async function resendSignupConfirmation(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeNextPath(String(formData.get("next") ?? "/pricing"));
  if (!isValidEmail(email)) return { status: "error", message: "Enter a valid email address." };

  const attemptId = createAuthAttemptId();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const handoffUrl = new URL("/auth/email-link", siteUrl);
  handoffUrl.searchParams.set("next", next);
  handoffUrl.searchParams.set("auth_attempt", attemptId);
  logAuthDiagnostic({ attemptId, phase: "resend_requested" });
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: handoffUrl.toString() } });
    if (error) {
      logAuthDiagnostic({ attemptId, phase: "resend_result", outcome: "rejected", providerCode: error.code ?? "unknown" });
      return { status: "error", message: "We couldn’t resend the confirmation email. Wait a minute and try again." };
    }
  } catch {
    logAuthDiagnostic({ attemptId, phase: "resend_result", outcome: "rejected", providerCode: "unexpected_failure" });
    return { status: "error", message: "We couldn’t resend the confirmation email. Wait a minute and try again." };
  }
  logAuthDiagnostic({ attemptId, phase: "resend_result", outcome: "accepted" });
  return { status: "success", message: "If the signup is pending, a confirmation email is on its way." };
}

// Typed-code fallback for the emailed link: works when a filter rewrites or blocks the link, or the email opens on another device.
export async function verifyEmailCode(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = normalizeEmailCode(String(formData.get("code") ?? ""));
  const type = formData.get("type") === "signup" ? "signup" : "email";
  const next = safeNextPath(String(formData.get("next") ?? "/pricing"));
  if (!isValidEmail(email) || !isValidEmailCode(code)) {
    return { status: "error", message: "Enter the code from the email." };
  }

  const attemptId = createAuthAttemptId();
  logAuthDiagnostic({ attemptId, phase: "code_requested" });
  let supabase: Awaited<ReturnType<typeof createClient>>;
  let error: { code?: string } | null;
  let verifiedType: "signup" | "email" = "signup";
  try {
    supabase = await createClient();
    // Supabase Auth verifyUserAndToken accepts only confirmation tokens for
    // signup; mismatches return otp_expired before any mutation. For the
    // combined form, try the ordinary email contract only after that rejection.
    // Never retry transport/unknown failures: redemption may already have run.
    ({ error } = await supabase.auth.verifyOtp({ email, token: code, type: "signup" }));
    if (type === "email" && error?.code === "otp_expired") {
      verifiedType = "email";
      ({ error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" }));
    }
  } catch {
    logAuthDiagnostic({ attemptId, phase: "code_result", outcome: "rejected", providerCode: "unexpected_failure" });
    return { status: "error", message: "We couldn’t check that code. Try again in a minute." };
  }
  if (error) {
    logAuthDiagnostic({ attemptId, phase: "code_result", outcome: "rejected", providerCode: error.code ?? "invalid_code" });
    return { status: "error", message: "That code didn’t work. Use the code from the newest email, or request a new one." };
  }
  logAuthDiagnostic({ attemptId, phase: "code_result", outcome: "verified" });
  let referralCookie: string | undefined;
  try {
    referralCookie = (await cookies()).get(REFERRAL_COOKIE)?.value;
  } catch {
    // Cookie/referral failures must not strand an already redeemed code.
  }
  const userId = await completeEmailVerification(supabase, verifiedType, referralCookie);
  redirect(await postAuthDestination(supabase, userId, next));
}

// Supabase calls Microsoft "azure"; Azure only returns a usable email when the email scope is requested.
const SUPABASE_OAUTH: Record<OAuthProvider, { provider: "google" | "azure"; scopes?: string }> = {
  google: { provider: "google" },
  microsoft: { provider: "azure", scopes: "email" },
};

export async function signInWithGoogle(formData: FormData) {
  return signInWithOAuthProvider("google", formData);
}

export async function signInWithMicrosoft(formData: FormData) {
  return signInWithOAuthProvider("microsoft", formData);
}

async function signInWithOAuthProvider(provider: OAuthProvider, formData: FormData) {
  const next = safeNextPath(String(formData.get("next") ?? "/pricing"));
  const attemptId = createAuthAttemptId();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const callbackUrl = new URL("/auth/callback", siteUrl);
  callbackUrl.searchParams.set("next", next);
  logAuthDiagnostic({ attemptId, phase: "oauth_requested" });
  let url: string | null = null;
  let flowId: unknown;
  try {
    const supabase = await createClient();
    const { provider: supabaseProvider, scopes } = SUPABASE_OAUTH[provider];
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: supabaseProvider, options: { redirectTo: callbackUrl.toString(), ...(scopes ? { scopes } : {}) } });
    if (!error && data.url) {
      url = oauthAuthorizationUrl(data.url, callbackUrl, data.flowId, provider);
      flowId = data.flowId;
    } else logAuthDiagnostic({ attemptId, phase: "oauth_result", outcome: "rejected", providerCode: error?.code ?? "unknown" });
  } catch {
    logAuthDiagnostic({ attemptId, phase: "oauth_result", outcome: "rejected", providerCode: "unexpected_failure" });
  }
  // OAuth creates the account at /auth/callback, so carry the source there in a short-lived, callback-only cookie
  // bound to this attempt's flow ID. Every attempt replaces or clears it, so a stale source can't attach to a retry.
  try {
    const jar = await cookies();
    const signupSource = url ? parseSignupSource(formData.get(SIGNUP_SOURCE_FIELD)) : null;
    if (signupSource && typeof flowId === "string") {
      jar.set(SIGNUP_SOURCE_COOKIE, JSON.stringify({ flow: flowId, source: signupSource }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/auth/callback", maxAge: 15 * 60 });
    } else {
      // The cookie is scoped to /auth/callback, so this page can't see it: expire it unconditionally.
      jar.set(SIGNUP_SOURCE_COOKIE, "", { path: "/auth/callback", maxAge: 0 });
    }
  } catch { /* best effort: sign-in must not fail over attribution */ }
  if (!url) redirect(`/login?${new URLSearchParams({ error: provider, next })}`);
  logAuthDiagnostic({ attemptId, phase: "oauth_result", outcome: "accepted" });
  redirect(url);
}

export async function requestPasswordReset(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  if (!isValidEmail(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  try {
    const supabase = await createClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
    const callbackUrl = new URL("/auth/callback", siteUrl);
    callbackUrl.searchParams.set("next", "/account/password");
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl.toString() });
  } catch { /* Keep reset requests neutral; never expose account/provider details. */ }

  return { status: "success", message: "If that account exists, a password-reset link is on its way." };
}

export async function updatePassword(
  _previousState: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("passwordConfirmation") ?? "");

  if (!isValidPassword(password)) {
    return { status: "error", message: "Use 12-72 characters for your password." };
  }
  if (password !== confirmation) {
    return { status: "error", message: "Those passwords do not match." };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return { status: "error", message: "Your session expired. Sign in again first." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { status: "error", message: "We couldn’t save that password. Try again." };
  }

  return { status: "success", message: "Password saved. You can now use either sign-in method." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

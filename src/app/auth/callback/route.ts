import { NextResponse, type NextRequest } from "next/server";
import { validOAuthFlowId } from "@/lib/oauth-pkce";
import { postAuthDestination } from "@/lib/post-auth-destination";
import { safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { bindReferralToAuthenticatedUser } from "@/lib/referral-account";
import { REFERRAL_COOKIE } from "@/lib/referral";
import { captureConversionOutcome } from "@/lib/server-conversion-analytics";
import { parseSignupSource, SIGNUP_SOURCE_COOKIE } from "@/lib/signup-source";

// A first Google or Microsoft sign-in creates an already-confirmed account; count it like an email signup confirmation.
function isFirstOAuthSignIn(user: { app_metadata?: { provider?: string }; user_metadata?: Record<string, unknown>; created_at?: string; last_sign_in_at?: string }) {
  if (!user.app_metadata?.provider || user.app_metadata.provider === "email" || !user.created_at || !user.last_sign_in_at) return false;
  return Math.abs(Date.parse(user.last_sign_in_at) - Date.parse(user.created_at)) < 120_000;
}

/** The source carried by the OAuth sign-in action, accepted only for the flow that set it. */
function oauthSignupSource(cookie: string | undefined, flowId: string | undefined) {
  if (!cookie || !flowId) return null;
  try {
    const value = JSON.parse(cookie) as { flow?: unknown; source?: unknown };
    return value.flow === flowId ? parseSignupSource(JSON.stringify(value.source)) : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));

  const flowIds = url.searchParams.getAll("sb_flow_id");
  const flowId = flowIds[0];
  const provider = url.searchParams.get("provider");
  const oauthError = provider === "microsoft" ? "microsoft" : provider === "google" || flowIds.length > 0 ? "google" : null;
  const failureUrl = new URL("/login", url.origin);
  failureUrl.searchParams.set("error", oauthError ?? "callback");
  if (oauthError) failureUrl.searchParams.set("next", next);
  // Every callback, success or failure, clears the attempt's sign-up source cookie.
  const withoutSignupSource = (response: NextResponse) => {
    if (request.cookies.has(SIGNUP_SOURCE_COOKIE)) response.cookies.set(SIGNUP_SOURCE_COOKIE, "", { path: "/auth/callback", maxAge: 0 });
    return response;
  };
  const failure = () => withoutSignupSource(NextResponse.redirect(failureUrl));
  if (!code || url.searchParams.has("error") || flowIds.length > 1 || (flowIds.length === 1 && !validOAuthFlowId(flowId))) return failure();

  try {
    const supabase = await createClient();
    const { error, data } = flowId === undefined
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.exchangeCodeForSession(code, { flowId });
    if (error) return failure();
    const recovery = data && "redirectType" in data && data.redirectType === "recovery";
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user?.id) return failure();
    const destination = recovery || url.searchParams.get("type") === "recovery" ? "/account/password" : await postAuthDestination(supabase, user.id, next);
    // Optional bookkeeping must not turn an established session into an auth failure.
    try {
      if (user.created_at) await bindReferralToAuthenticatedUser(user.id, user.created_at, request.cookies.get(REFERRAL_COOKIE)?.value);
    } catch { /* best effort; no raw provider/user details */ }
    try {
      if (isFirstOAuthSignIn(user)) {
        await captureConversionOutcome({ outcome: "signup_confirmed", eventKey: `signup:${user.id}`, userId: user.id, occurredAt: user.created_at });
      }
    } catch { /* best effort */ }
    // A first OAuth sign-in records how the visitor found us, only from the cookie this exact flow set.
    const signupSource = oauthSignupSource(request.cookies.get(SIGNUP_SOURCE_COOKIE)?.value, flowId);
    try {
      if (signupSource && isFirstOAuthSignIn(user) && !user.user_metadata?.signup_source) {
        await supabase.auth.updateUser({ data: { signup_source: signupSource } });
      }
    } catch { /* best effort */ }
    return withoutSignupSource(NextResponse.redirect(new URL(destination, url.origin)));
  } catch {
    return failure();
  }
}

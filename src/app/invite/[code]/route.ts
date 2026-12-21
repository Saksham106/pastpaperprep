import { NextResponse } from "next/server";
import { ambassadorFriendDiscountIntervals } from "@/lib/ambassador-friend-discount";
import { encodeFriendOffer, FRIEND_OFFER_COOKIE } from "@/lib/friend-offer";
import { REFERRAL_COOKIE, REFERRAL_WINDOW_SECONDS, decodeReferral, encodeReferral, referralCookie } from "@/lib/referral";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasSupabaseAuthCookie } from "@/lib/supabase/proxy";

const CUSTOMER_CODE = /^c_[a-f0-9]{24}$/;
/** An ambassador's short code ("maya"): resolved to their c_… code, which is what the cookie and attribution carry. */
const AMBASSADOR_CODE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/i;
const isAmbassadorCode = (code: string) => code.length >= 3 && code.length <= 20 && AMBASSADOR_CODE.test(code);

function redirect(request: Request, path: string) {
  const response = NextResponse.redirect(new URL(path, request.url));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

function parseCookies(header: string) {
  return header.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
    const at = part.indexOf("=");
    return { name: at < 0 ? part : part.slice(0, at), value: at < 0 ? "" : part.slice(at + 1) };
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!CUSTOMER_CODE.test(code) && !isAmbassadorCode(code)) return redirect(request, "/");

  const cookies = parseCookies(new Request(request.url, { headers: request.headers }).headers.get("cookie") ?? "");
  const previous = cookies.find((cookie) => cookie.name === REFERRAL_COOKIE)?.value;
  if (decodeReferral(previous)) return redirect(request, "/");

  const admin = createAdminClient();
  let canonical = code;
  let fromAmbassador = false;
  if (CUSTOMER_CODE.test(code)) {
    const { data, error } = await admin.from("customer_referral_links").select("code, user_id").eq("code", code).maybeSingle();
    if (error || data?.code !== code) return redirect(request, "/");
    // Only changes where the friend lands and what pricing shows; checkout checks eligibility itself.
    if (typeof data.user_id === "string") {
      const { data: accepted, error: acceptedError } = await admin.from("ambassador_applications")
        .select("user_id").eq("user_id", data.user_id).eq("status", "accepted").limit(1);
      fromAmbassador = !acceptedError && Array.isArray(accepted) && accepted.length > 0;
    }
  } else {
    // Only while the owner is an accepted ambassador; an unknown or retired code just lands on the home page.
    const { data, error } = await admin.rpc("resolve_ambassador_code", { p_code: code.toLowerCase() });
    if (error || typeof data !== "string" || !CUSTOMER_CODE.test(data)) return redirect(request, "/");
    canonical = data;
    fromAmbassador = true;
  }

  // An ambassador's friend lands on pricing, which shows their discount. A friend who is already signed in
  // can't be attributed (the account predates the invite), so they get no discount hint.
  const offer = fromAmbassador && !hasSupabaseAuthCookie(cookies) ? encodeFriendOffer(ambassadorFriendDiscountIntervals(process.env)) : null;
  const response = redirect(request, offer ? "/pricing" : "/");
  const signed = encodeReferral(canonical);
  if (signed) {
    const cookie = referralCookie(signed);
    response.cookies.set(cookie.name, cookie.value, cookie);
    if (offer) {
      // Readable by the page on purpose: it carries no code or identity, only which discounts to display.
      response.cookies.set(FRIEND_OFFER_COOKIE, offer, { maxAge: REFERRAL_WINDOW_SECONDS, httpOnly: false, sameSite: "lax", path: "/", secure: true });
    }
  }
  return response;
}

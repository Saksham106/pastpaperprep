import { NextResponse } from "next/server";
import { REFERRAL_COOKIE, decodeReferral, encodeReferral, referralCookie } from "@/lib/referral";
import { createAdminClient } from "@/lib/supabase/admin";

const CUSTOMER_CODE = /^c_[a-f0-9]{24}$/;
/** An ambassador's short code ("maya"): resolved to their c_… code, which is what the cookie and attribution carry. */
const AMBASSADOR_CODE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/i;
const isAmbassadorCode = (code: string) => code.length >= 3 && code.length <= 20 && AMBASSADOR_CODE.test(code);

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const response = NextResponse.redirect(new URL("/", request.url));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (!CUSTOMER_CODE.test(code) && !isAmbassadorCode(code)) return response;

  const cookies = new Request(request.url, { headers: request.headers }).headers.get("cookie") ?? "";
  const previous = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${REFERRAL_COOKIE}=`))?.slice(REFERRAL_COOKIE.length + 1);
  if (decodeReferral(previous)) return response;

  const admin = createAdminClient();
  let canonical = code;
  if (CUSTOMER_CODE.test(code)) {
    const { data, error } = await admin.from("customer_referral_links").select("code").eq("code", code).maybeSingle();
    if (error || data?.code !== code) return response;
  } else {
    // Only while the owner is an accepted ambassador; an unknown or retired code just lands on the home page.
    const { data, error } = await admin.rpc("resolve_ambassador_code", { p_code: code.toLowerCase() });
    if (error || typeof data !== "string" || !CUSTOMER_CODE.test(data)) return response;
    canonical = data;
  }
  const signed = encodeReferral(canonical);
  if (signed) {
    const cookie = referralCookie(signed);
    response.cookies.set(cookie.name, cookie.value, cookie);
  }
  return response;
}

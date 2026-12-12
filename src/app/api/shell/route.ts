import { NextResponse } from "next/server";
import type { AccessEntitlement } from "@/lib/access";
import { getAvailableBanks } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { readPass } from "@/lib/parent-access-pass";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { helperConfigured } from "@/lib/helper/config";
import type { PricingEntitlementRow } from "@/lib/pricing-account";
import { shellPlanEditable } from "@/lib/shell-plan";
import { displayName, isAmbassador, recentBanks, shellStateFor } from "@/lib/shell-subjects";
import { createClient } from "@/lib/supabase/server";

// The signed-in sidebar's per-student parts: their subjects, free or paid, the upgrade they can buy, a short name, and whether they're an ambassador. One call per full
// page load (the browser caches it for a few minutes); pages themselves stay static.

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" } as const;

async function handleGET() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const userId = typeof claims?.sub === "string" ? claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Sign in required" }, { status: 401, headers: NO_STORE });

  const [access, pass, recent, ambassador] = await Promise.all([
    fetchAccessEntitlements(supabase as never, userId),
    readPass(supabase, userId),
    recentBanks(supabase, userId),
    isAmbassador(supabase),
  ]);
  if (access.error) return NextResponse.json({ error: "Could not verify access" }, { status: 503, headers: NO_STORE });
  const state = shellStateFor({
    recent,
    entitlements: access.rows as AccessEntitlement[],
    pass,
    available: getAvailableBanks(),
    name: displayName(claims),
    planEditable: shellPlanEditable(access.rows as PricingEntitlementRow[]),
    pepper: helperConfigured(),
    ambassador,
  });
  return NextResponse.json(state, { headers: NO_STORE });
}

export const GET = withFailureReporting("/api/shell", handleGET);

import { NextResponse } from "next/server";
import { annotateFailureResponse, withFailureReporting } from "@/lib/route-failure-reporting";
import type { AccessEntitlement } from "@/lib/access";
import type { AssetRequest } from "@/lib/asset-access";
import { signBankAssetRequests } from "@/lib/asset-signing-server";
import { getBank, type BankSlug } from "@/lib/banks";
import { fetchPracticeAccess } from "@/lib/parent-access-pass";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const PRIVATE_RESPONSE_INIT = {
  headers: { "Cache-Control": "private, no-store, max-age=0" },
} as const;

type SignRequestBody = {
  bank?: unknown;
  requests?: unknown;
};

async function handlePOST(request: Request) {
  let body: SignRequestBody;
  try {
    body = await request.json() as SignRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, ...PRIVATE_RESPONSE_INIT });
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.bank !== "string" ||
    !getBank(body.bank) ||
    !Array.isArray(body.requests)
  ) {
    return NextResponse.json({ error: "Invalid asset request" }, { status: 400, ...PRIVATE_RESPONSE_INIT });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  let entitlements: AccessEntitlement[] = [];

  if (userId) {
    const result = await fetchPracticeAccess(supabase, userId);
    if (result.error) return annotateFailureResponse(NextResponse.json({ error: "Could not verify access" }, { status: 503, ...PRIVATE_RESPONSE_INIT }), { bank: body.bank, stage: "entitlement", storage_provider: "supabase", error_code: "entitlement_unavailable" });
    entitlements = result.rows as AccessEntitlement[];
  }

  const result = await signBankAssetRequests({ supabase, userId, entitlements, bank: body.bank as BankSlug, rawRequests: body.requests as AssetRequest[] });
  if (result.ok) return NextResponse.json(result.body, PRIVATE_RESPONSE_INIT);
  const response = NextResponse.json({ error: result.error }, { status: result.status, ...PRIVATE_RESPONSE_INIT });
  return result.diagnostics ? annotateFailureResponse(response, result.diagnostics) : response;
}

export const POST = withFailureReporting("/api/assets/sign", handlePOST);

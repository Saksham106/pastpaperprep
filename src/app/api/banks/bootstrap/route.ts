import { createHash } from "node:crypto";
import { signBankAssetRequests } from "@/lib/asset-signing-server";
import { FIRST_SCREEN_HEADER, firstScreenIds } from "@/lib/signed-assets";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { NextRequest, NextResponse } from "next/server";
import { canExportPdf, hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getBank, type BankSlug } from "@/lib/banks";
import { fetchPracticeAccess, withoutPass } from "@/lib/parent-access-pass";
import { hasSupabaseAuthCookie } from "@/lib/supabase/proxy";
import { createClient } from "@/lib/supabase/server";
import { currentQuestionIds } from "@/lib/question-id-aliases";
import { loadBankResults } from "@/lib/practice-results-server";
import type { QuestionResult } from "@/lib/practice-results";

export const runtime = "nodejs";

const PRIVATE_RESPONSE_INIT = {
  headers: { "Cache-Control": "private, no-store, max-age=0" },
} as const;

function payload(bank: BankSlug, authenticated = false, entitlements: readonly AccessEntitlement[] = [], savedIds: string[] = [], attemptedIds: string[] = [], userId?: string, studyStateUnavailable = false, results: Record<string, QuestionResult> | null = null, firstAssets?: { expiresIn: number; assets: unknown[] }) {
  return {
    access: {
      authenticated,
      bankAccess: hasBankAccess(bank, entitlements),
      // A parent-pay practice pass opens questions on screen, never PDF export.
      canExportPdf: canExportPdf(bank, withoutPass(entitlements)),
    },
    exportMarker: userId
      ? createHash("sha256").update(userId).digest("hex").slice(0, 10).toUpperCase()
      : undefined,
    // results: the latest "Did you get it right?" / Pepper result per question; null when they can't be read (the
    // explorer then hides grading and the retry filter rather than showing a broken control).
    studyState: { savedIds, attemptedIds, results },
    ...(studyStateUnavailable ? { studyStateUnavailable: true } : {}),
    // The first screen's question images, signed like POST /api/assets/sign (same checks and allowance). Absent when
    // nothing was asked for, the reader doesn't have the bank, or signing failed: the page then signs as usual.
    ...(firstAssets ? { firstAssets } : {}),
  };
}

/** Hydrates member-only state after the CDN-rendered bank page is interactive. */
async function handleGET(request: NextRequest) {
  const bankParam = request.nextUrl.searchParams.get("bank");
  if (!bankParam || !getBank(bankParam)) {
    return NextResponse.json({ error: "Invalid bank" }, { status: 400, ...PRIVATE_RESPONSE_INIT });
  }
  const bank = bankParam as BankSlug;

  // Keep the common anonymous path local: no Supabase client, network request, or DB query.
  if (!hasSupabaseAuthCookie(request.cookies.getAll())) {
    return NextResponse.json(payload(bank), PRIVATE_RESPONSE_INIT);
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!userId) return NextResponse.json(payload(bank), PRIVATE_RESPONSE_INIT);

  const signIds = firstScreenIds(request.headers.get(FIRST_SCREEN_HEADER));
  const entitlementRead = fetchPracticeAccess(supabase, userId);
  // Signing needs only the entitlements, so it runs alongside the study-state reads.
  const firstAssetsRead = signIds.length
    ? entitlementRead.then(async (result) => {
      const rows = result.rows as AccessEntitlement[];
      if (result.error || !hasBankAccess(bank, rows)) return undefined;
      const signed = await signBankAssetRequests({ supabase, userId, entitlements: rows, bank, rawRequests: signIds.map((questionId) => ({ questionId, kind: "question" as const })) });
      return signed.ok ? signed.body : undefined;
    }).catch(() => undefined)
    : Promise.resolve(undefined);
  const [
    entitlementResult,
    { data: savedRows, error: savedError },
    { data: attemptRows, error: attemptError },
    results,
  ] = await Promise.all([
    entitlementRead,
    supabase.from("saved_questions").select("question_id").eq("user_id", userId).eq("bank_slug", bank),
    supabase.from("attempts").select("question_id").eq("user_id", userId).eq("bank_slug", bank),
    loadBankResults(supabase, userId, bank),
  ]);
  const firstAssets = await firstAssetsRead;
  if (entitlementResult.error) {
    return NextResponse.json({ error: "Could not verify access" }, { status: 503, ...PRIVATE_RESPONSE_INIT });
  }

  const entitlements = entitlementResult.rows as AccessEntitlement[];
  return NextResponse.json(payload(
    bank,
    true,
    entitlements,
    currentQuestionIds(bank, (savedRows ?? []).map((row) => row.question_id)),
    currentQuestionIds(bank, (attemptRows ?? []).map((row) => row.question_id)),
    userId,
    Boolean(savedError || attemptError),
    results,
    firstAssets,
  ), PRIVATE_RESPONSE_INIT);
}

export const GET = withFailureReporting("/api/banks/bootstrap", handleGET);

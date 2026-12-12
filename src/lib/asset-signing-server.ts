import "server-only";
import { hasBankAccess, isPreviewQuestion, type AccessEntitlement } from "@/lib/access";
import type { AssetRequest } from "@/lib/asset-access";
import { sizesPxField } from "@/lib/asset-kinds";
import { authorizeManifestAssetRequests, loadBankAssetManifest } from "@/lib/asset-manifest";
import type { BankSlug } from "@/lib/banks";
import { explanationAssetSignOptions, premiumAssetSignOptions, previewAssetSignOptions, resolvedAssetSignProvider, signPrivateAssetUrls } from "@/lib/private-assets";
import { richDetailsFor } from "@/lib/question-delivery";
import { reviewedBlankTailForSignedAsset } from "@/lib/reviewed-blank-tails";
import type { createClient } from "@/lib/supabase/server";
import { currentQuestionId } from "@/lib/question-id-aliases";
import type { FailureDiagnostics } from "@/lib/route-failure-reporting";

// The wrapper contains only an enumerated provider, never an upstream error/cause.
class AssetSigningFailure extends Error {
  constructor(readonly provider: "r2" | "supabase") { super("Asset signing failed"); }
}
// Each signing call spends the daily image allowance, and the client re-signs only
// after expiry, so a longer link stops a long study session re-counting the same images.
export const ASSET_EXPIRES_IN = 3600;
async function signWithDiagnostics(paths: string[], options: Parameters<typeof signPrivateAssetUrls>[2]) {
  const provider = resolvedAssetSignProvider(options);
  try { return await signPrivateAssetUrls(paths, ASSET_EXPIRES_IN, options); }
  catch { throw new AssetSigningFailure(provider); }
}

export type AssetSignResult =
  | { ok: true; body: { expiresIn: number; assets: unknown[] } }
  | { ok: false; status: number; error: string; diagnostics?: FailureDiagnostics };

/**
 * Signs one bank's asset requests for a reader whose entitlements are already read: the manifest check, access,
 * the explanation and download allowances, and the response shape of POST /api/assets/sign. Shared with the bank
 * bootstrap, which signs the first screen of a member's questions in the same request.
 */
export async function signBankAssetRequests({ supabase, userId, entitlements, bank, rawRequests }: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string | null;
  entitlements: AccessEntitlement[];
  bank: BankSlug;
  rawRequests: AssetRequest[];
}): Promise<AssetSignResult> {
  const manifest = await loadBankAssetManifest(bank).catch(() => null);
  if (!manifest) return { ok: false, status: 503, error: "Private assets are temporarily unavailable", diagnostics: { bank, stage: "manifest", storage_provider: "local", error_code: "manifest_unavailable" } };

  // A retired question id (question-id-aliases.json) signs its replacement but is answered under the
  // id that was asked for, so pages opened before the replacement still accept the response.
  const requestedIds = new Map<string, string>();
  const requests = rawRequests.map((request) => {
    if (!request || typeof request.questionId !== "string") return request;
    const questionId = currentQuestionId(bank, request.questionId);
    if (questionId !== request.questionId) requestedIds.set(`${questionId}:${request.kind}`, request.questionId);
    return { ...request, questionId };
  });
  const responseId = (item: { questionId: string; kind: string }) => requestedIds.get(`${item.questionId}:${item.kind}`) ?? item.questionId;

  let authorized;
  try {
    authorized = authorizeManifestAssetRequests(
      bank,
      requests,
      entitlements,
      manifest,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid asset request";
    const status = /not authorized/i.test(message) ? 403 : 400;
    return { ok: false, status, error: status === 403 ? "Access required" : message };
  }

  const paths = [...new Set(authorized.flatMap((item) => item.paths))];
  // Explanations are JSON in R2 for every question. They skip the download allowance and have their own daily cap.
  const explanationPaths = [...new Set(authorized.filter((item) => item.kind === "explanation").flatMap((item) => item.paths))];
  const explanationPathSet = new Set(explanationPaths);
  const previewPaths = [...new Set(authorized
    .filter((item) => item.kind !== "explanation" && isPreviewQuestion(bank, item.questionId))
    .flatMap((item) => item.paths))];
  const previewPathSet = new Set(previewPaths);
  const premiumPaths = paths.filter((path) => !previewPathSet.has(path) && !explanationPathSet.has(path));

  if (!paths.length) {
    return { ok: true, body: {
      expiresIn: ASSET_EXPIRES_IN,
      assets: authorized.map((item) => ({
        questionId: responseId(item),
        kind: item.kind,
        details: richDetailsFor(bank, item.questionId, item.details, entitlements),
        urls: [],
        ...(item.mcqAnswer ? { mcqAnswer: item.mcqAnswer } : {}),
      })),
    } };
  }

  let stage: FailureDiagnostics["stage"] = "signing";
  try {
    const previewOptions = previewAssetSignOptions(bank);
    const premiumOptions = premiumAssetSignOptions(bank);
    const [previewUrls, premiumUrls] = resolvedAssetSignProvider(previewOptions) === resolvedAssetSignProvider(premiumOptions)
      ? [await signWithDiagnostics([...previewPaths, ...premiumPaths], previewOptions), new Map<string, string>()]
      : await Promise.all([
        signWithDiagnostics(previewPaths, previewOptions),
        signWithDiagnostics(premiumPaths, premiumOptions),
      ]);
    const explanationUrls = await signWithDiagnostics(explanationPaths, explanationAssetSignOptions());
    const urlByPath = new Map([...previewUrls, ...premiumUrls, ...explanationUrls]);

    const paidExplanationCount = authorized.filter((item) => item.kind === "explanation" && item.paths.length && !isPreviewQuestion(bank, item.questionId)).length;
    // A mixed response must commit both counters together: a denied image quota must
    // not spend explanations that are withheld, and vice versa.
    const mixedPaidAssets = Boolean(userId && paidExplanationCount && premiumPaths.length);
    if (userId && paidExplanationCount) {
      stage = "quota";
      const { data: allowed, error: capError } = mixedPaidAssets
        ? await supabase.rpc("consume_explanation_and_download_allowance", { p_count: paidExplanationCount, p_asset_count: premiumPaths.length })
        : await supabase.rpc("consume_explanation_allowance", { p_count: paidExplanationCount });
      if (capError) return { ok: false, status: 503, error: "Could not verify explanation allowance", diagnostics: { bank, stage: "quota", storage_provider: "supabase", error_code: "quota_unavailable" } };
      if (!allowed) return { ok: false, status: 429,
        error: mixedPaidAssets
          ? "Daily explanation or download limit reached. Try again tomorrow."
          : "Daily explanation limit reached. Try again tomorrow.",
      };
    }

    if (!mixedPaidAssets && userId && premiumPaths.length && hasBankAccess(bank, entitlements)) {
      stage = "quota";
      const { data: allowed, error: quotaError } = await supabase.rpc("consume_download_allowance", {
        p_asset_count: premiumPaths.length,
        p_pdf_question_count: 0,
      });
      if (quotaError) return { ok: false, status: 503, error: "Could not verify download allowance", diagnostics: { bank, stage: "quota", storage_provider: "supabase", error_code: "quota_unavailable" } };
      if (!allowed) return { ok: false, status: 429, error: "Daily download limit reached. Try again tomorrow." };
    }

    stage = "response";
    return { ok: true, body: {
      expiresIn: ASSET_EXPIRES_IN,
      assets: authorized.map((item) => ({
        questionId: responseId(item),
        kind: item.kind,
        details: richDetailsFor(bank, item.questionId, item.details, entitlements),
        urls: item.paths.map((path) => urlByPath.get(path)),
        displayCrops: item.paths.map((path) => reviewedBlankTailForSignedAsset(bank, item.questionId, item.kind, path)),
        ...sizesPxField(item.sizesPx),
        ...(item.mcqAnswer ? { mcqAnswer: item.mcqAnswer } : {}),
      })),
    } };
  } catch (error) {
    return { ok: false, status: 503, error: "Private assets are temporarily unavailable", diagnostics: {
      bank, stage,
      storage_provider: error instanceof AssetSigningFailure ? error.provider : stage === "quota" ? "supabase" : "unknown",
      error_code: stage === "quota" ? "quota_unavailable" : stage === "response" ? "response_failed" : "signing_failed",
    } };
  }
}


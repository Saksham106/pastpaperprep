import { NextResponse } from "next/server";
import { annotateFailureResponse, withFailureReporting } from "@/lib/route-failure-reporting";
import { canExportPdf, isPreviewQuestion } from "@/lib/access";
import type { AssetRequest } from "@/lib/asset-access";
import { authorizeManifestAssetRequests, loadBankAssetManifest, type ManifestAuthorizedAssetRequest } from "@/lib/asset-manifest";
import { getBank, type BankSlug } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { DAILY_DOWNLOAD_LIMIT_MESSAGE, MAX_PDF_QUESTIONS, pdfWeeklyLimitMessage } from "@/lib/export-limits";
import { pdfExportKey } from "@/lib/pdf-export-key";
import type { McqAnswer } from "@/lib/mcq-answer";
import { premiumAssetSignOptions, previewAssetSignOptions, signPrivateAssetUrls } from "@/lib/private-assets";
import { currentQuestionId, currentQuestionIds } from "@/lib/question-id-aliases";
import { printGeometryForSignedAssets } from "@/lib/print-geometry";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const AUTHORIZATION_BATCH_SIZE = 20;
const PRIVATE_RESPONSE_INIT = {
  headers: { "Cache-Control": "private, no-store, max-age=0" },
} as const;
type PdfContent = "questions" | "answers" | "both";
type RequestBody = { bank?: unknown; questionIds?: unknown; content?: unknown };

function validQuestionIds(value: unknown): value is string[] {
  return Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= MAX_PDF_QUESTIONS &&
    value.every((id) => typeof id === "string" && id.length > 0) &&
    new Set(value).size === value.length;
}

function validContent(value: unknown): value is PdfContent {
  return value === "questions" || value === "answers" || value === "both";
}

/**
 * Which limit denied the export, for the message. The weekly read says when the worksheet fits again; if it fits now,
 * the denial came from the daily signed-asset budget instead. Best effort: the denial stands if this read fails.
 */
async function limitMessage(supabase: Awaited<ReturnType<typeof createClient>>, needed: number): Promise<string> {
  try {
    const { data, error } = await supabase.rpc("pdf_weekly_allowance", { p_needed: needed });
    if (error || !data || typeof data !== "object" || !("available_on" in data)) return pdfWeeklyLimitMessage(null);
    const availableOn = (data as { available_on: unknown }).available_on;
    if (availableOn === null) return DAILY_DOWNLOAD_LIMIT_MESSAGE;
    return pdfWeeklyLimitMessage(typeof availableOn === "string" ? availableOn : null);
  } catch {
    return pdfWeeklyLimitMessage(null);
  }
}

async function handlePOST(request: Request) {
  let body: RequestBody;
  try {
    body = await request.json() as RequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (
    !body || typeof body !== "object" || Array.isArray(body) ||
    typeof body.bank !== "string" || !getBank(body.bank) ||
    !validQuestionIds(body.questionIds) || !validContent(body.content)
  ) return NextResponse.json({ error: "Invalid PDF export request" }, { status: 400 });

  const bank = body.bank as BankSlug;
  const manifest = await loadBankAssetManifest(bank).catch(() => null);
  if (!manifest) return annotateFailureResponse(NextResponse.json({ error: "Private assets are temporarily unavailable" }, { status: 503 }), { bank, stage: "manifest", storage_provider: "local", error_code: "manifest_unavailable" });
  const questionIds = currentQuestionIds(bank, body.questionIds);
  // Answer under the id the client asked for, so a page opened before a question was retired accepts it.
  const requestedIds = new Map(body.questionIds.map((id) => [currentQuestionId(bank, id), id] as const).reverse());
  const questions = questionIds.map((id) => {
    const entry = manifest.get(id);
    return entry ? { id, entry } : undefined;
  });
  if (questions.some((question) => !question)) {
    return NextResponse.json({ error: "Invalid PDF export request" }, { status: 400 });
  }

  const assetRequests: AssetRequest[] = questions.flatMap((question) => {
    if (!question) return [];
    const requests: AssetRequest[] = [];
    if (body.content !== "answers") requests.push({ questionId: question.id, kind: "question" });
    if (body.content !== "questions" && (question.entry.markschemeAssetPaths.length > 0 || question.entry.mcqAnswer)) {
      requests.push({ questionId: question.id, kind: "answer" });
    }
    return requests;
  });

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const accessResult = await fetchAccessEntitlements(supabase as never, userId);
  if (accessResult.error) return NextResponse.json({ error: "Could not verify access" }, { status: 503 });
  const entitlements = accessResult.rows as import("@/lib/access").AccessEntitlement[];
  if (!canExportPdf(bank, entitlements)) {
    return NextResponse.json({ error: "Paid access to this question bank is required for PDF export" }, { status: 403 });
  }

  const authorized: ManifestAuthorizedAssetRequest[] = [];
  try {
    for (let index = 0; index < assetRequests.length; index += AUTHORIZATION_BATCH_SIZE) {
      authorized.push(...authorizeManifestAssetRequests(
        bank,
        assetRequests.slice(index, index + AUTHORIZATION_BATCH_SIZE),
        entitlements,
        manifest,
      ));
    }
  } catch {
    return NextResponse.json({ error: "Invalid PDF export request" }, { status: 400 });
  }

  const paths = [...new Set(authorized.flatMap((item) => item.paths))];
  const previewPaths = [...new Set(authorized
    .filter((item) => isPreviewQuestion(bank, item.questionId))
    .flatMap((item) => item.paths))];
  const previewPathSet = new Set(previewPaths);
  const premiumPaths = paths.filter((path) => !previewPathSet.has(path));
  const premiumPathCount = premiumPaths.length;

  try {
    let assets: Array<{ questionId: string; kind: "question" | "answer"; urls: Array<string | undefined>; printSizesPt: Array<readonly [number, number] | null>; printSegments: Array<import("@/lib/print-geometry").SourcePrintSegment[] | null>; rasterSizesPx: Array<[number, number] | null>; mcqAnswer?: McqAnswer }> = [];
    // An answers-only export of MCQs can be letters alone, with nothing to sign.
    if (paths.length || authorized.some((item) => item.mcqAnswer)) {
      const [previewUrls, premiumUrls] = paths.length ? await Promise.all([
        signPrivateAssetUrls(previewPaths, 600, previewAssetSignOptions(bank)),
        signPrivateAssetUrls(premiumPaths, 600, premiumAssetSignOptions(bank)),
      ]) : [new Map<string, string>(), new Map<string, string>()];
      const urlByPath = new Map([...previewUrls, ...premiumUrls]);
      // PDFs only ever request question and answer images (see assetRequests above).
      assets = authorized.map((item) => {
        const kind = item.kind === "question" ? "question" : "answer";
        return {
          questionId: requestedIds.get(item.questionId) ?? item.questionId,
          kind,
          urls: item.paths.map((path) => urlByPath.get(path)),
          ...printGeometryForSignedAssets(bank, item.questionId, kind, item.paths),
          ...(item.mcqAnswer ? { mcqAnswer: item.mcqAnswer } : {}),
        };
      });
    }

    // Repeating the same worksheet today (double click, retry, cancelled export) is free.
    const exportKey = pdfExportKey(bank, body.content, questionIds);
    let { data: allowed, error: quotaError } = exportKey
      ? await supabase.rpc("consume_pdf_export_allowance", {
        p_export_key: exportKey,
        p_asset_count: premiumPathCount,
        p_pdf_question_count: questionIds.length,
      })
      : { data: null, error: { code: "PGRST202" } };
    // No server secret, or the migration isn't applied yet (PostgREST PGRST202): charge as before.
    if (quotaError?.code === "PGRST202") {
      ({ data: allowed, error: quotaError } = await supabase.rpc("consume_download_allowance", {
        p_asset_count: premiumPathCount,
        p_pdf_question_count: questionIds.length,
      }));
    }
    if (quotaError) return NextResponse.json({ error: "Could not verify export allowance" }, { status: 503 });
    if (!allowed) return NextResponse.json({ error: await limitMessage(supabase, questionIds.length) }, { status: 429 });

    return NextResponse.json({ expiresIn: 600, assets }, PRIVATE_RESPONSE_INIT);
  } catch {
    return NextResponse.json({ error: "Private assets are temporarily unavailable" }, { status: 503 });
  }
}

export const POST = withFailureReporting("/api/pdf/sign", handlePOST);

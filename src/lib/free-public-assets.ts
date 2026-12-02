import { isPreviewQuestion } from "@/lib/access";
import { ASSET_KINDS, assetPathsForKind, deliveredAssetPaths, deliveredAssetSizes, sizesPxField, type AssetKind } from "@/lib/asset-kinds";
import type { AssetManifest } from "@/lib/asset-manifest";
import type { BankSlug } from "@/lib/banks";
import { explanationAssetSignOptions, isR2OnlyObjectPath, previewAssetSignOptions } from "@/lib/private-asset-providers";
import { FREE_ASSET_INDEX_VERSION, freePublicAssetUrl, type FreeAssetIndex } from "@/lib/free-asset-index";
import type { QuestionRichDetails } from "@/lib/questions";
import { reviewedBlankTailForSignedAsset } from "@/lib/reviewed-blank-tails";

/**
 * Free-year files are copied, unchanged, into the public `pastpaperprep-free` R2 bucket under
 * `images/<private path>` (scripts/copy-free-public-assets.sh) and served from
 * free.pastpaperprep.com. A static per-bank index built with the site points at them, so a
 * visitor opening a free question never wakes a Vercel function. Only questions
 * `isPreviewQuestion` allows may ever appear in the list or the index.
 */
export type FreePublicAsset = { bank: BankSlug; questionId: string; kind: AssetKind; source: "r2" | "supabase"; path: string };

function sourceFor(bank: BankSlug, kind: AssetKind, path: string): "r2" | "supabase" {
  if (isR2OnlyObjectPath(path)) return "r2";
  const options = kind === "explanation" ? explanationAssetSignOptions() : previewAssetSignOptions(bank);
  return options.provider === "r2" ? "r2" : "supabase";
}

/** A private object path that is safe to publish as `images/<path>`: plain segments, an image or explanation. */
const SAFE_ASSET_PATH = /^[a-z0-9][a-z0-9-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)+\.(?:webp|json)$/;
export function isSafeFreeAssetPath(path: string): boolean {
  return SAFE_ASSET_PATH.test(path) && !path.split("/").some((segment) => segment === "." || segment === ".." || segment.includes(".."));
}

/** Every free-year file for one bank, with the private store it is copied from. */
export function listFreePublicAssets(bank: BankSlug, manifest: AssetManifest): FreePublicAsset[] {
  const assets: FreePublicAsset[] = [];
  for (const [questionId, entry] of manifest) {
    if (!isPreviewQuestion(bank, questionId)) continue;
    for (const kind of ASSET_KINDS) {
      for (const path of assetPathsForKind(entry, kind)) {
        if (!isSafeFreeAssetPath(path)) throw new Error(`${bank}: unsafe asset path for ${questionId}`);
        assets.push({ bank, questionId, kind, source: sourceFor(bank, kind, path), path });
      }
    }
  }
  return assets;
}

/** One kind's public links, crops and sizes for a free question, as the static index lists them. */
function publicAssetEntry(bank: BankSlug, questionId: string, kind: AssetKind, paths: readonly string[], sizes: Array<[number, number] | null>) {
  return {
    urls: paths.map(freePublicAssetUrl),
    displayCrops: paths.map((path) => reviewedBlankTailForSignedAsset(bank, questionId, kind, path)),
    ...sizesPxField(sizes),
  };
}

/**
 * The first screen's free question images, built from the loaded questions at prerender so the
 * page HTML carries the LCP image instead of waiting for scripts and the whole-bank index. Same
 * links as public/free-assets/<bank>.json (buildFreeAssetIndex); paid questions never qualify.
 */
export function freeQuestionAssetsForFirstScreen(
  bank: BankSlug,
  questions: ReadonlyArray<{ id: string; questionAssetPaths: readonly string[]; imageSizes?: Array<[number, number] | null> }>,
): FirstScreenFreeAsset[] {
  return questions.flatMap((question) => {
    const paths = question.questionAssetPaths;
    if (!isPreviewQuestion(bank, question.id) || !paths.length || !paths.every(isSafeFreeAssetPath)) return [];
    const sizes = paths.map((_, index) => question.imageSizes?.[index] ?? null);
    return [{ questionId: question.id, kind: "question" as const, ...publicAssetEntry(bank, question.id, "question", paths, sizes) }];
  });
}
export type FirstScreenFreeAsset = { questionId: string; kind: "question"; urls: string[]; displayCrops: Array<VisibleImageCropOrNull>; sizesPx?: Array<[number, number] | null> };
type VisibleImageCropOrNull = ReturnType<typeof reviewedBlankTailForSignedAsset>;

/**
 * The same payload /api/assets/free returns for each free question, with public links instead of
 * signed ones. `details` must already be the free-visitor projection (richDetailsFor with no
 * entitlements); the caller passes it in so this module stays free of the question loader.
 */
export function buildFreeAssetIndex(
  bank: BankSlug,
  manifest: AssetManifest,
  freeDetails: (questionId: string, details: QuestionRichDetails) => QuestionRichDetails,
): FreeAssetIndex {
  const questions: FreeAssetIndex["questions"] = {};
  for (const [questionId, entry] of manifest) {
    if (!isPreviewQuestion(bank, questionId)) continue;
    const question: FreeAssetIndex["questions"][string] = { details: freeDetails(questionId, entry.details) };
    for (const kind of ASSET_KINDS) {
      const paths = deliveredAssetPaths(entry, kind);
      const mcqAnswer = kind === "answer" ? entry.mcqAnswer : undefined;
      // An explicit empty entry is a successful text-only/absent result, not an index miss.
      // Keep omitted entries in older indexes distinguishable so they still use safe fallback.
      question[kind] = {
        ...publicAssetEntry(bank, questionId, kind, paths, deliveredAssetSizes(entry, kind)),
        ...(mcqAnswer ? { mcqAnswer } : {}),
      };
    }
    questions[questionId] = question;
  }
  return { version: FREE_ASSET_INDEX_VERSION, bank, questions };
}

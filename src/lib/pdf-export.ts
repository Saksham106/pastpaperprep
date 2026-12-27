import type { UnifiedQuestion } from "@/lib/questions";
import { MAX_PDF_QUESTIONS } from "@/lib/export-limits";
import { formatMcqAnswer, type McqAnswer } from "@/lib/mcq-answer";
import type { SignedAsset } from "@/lib/signed-assets";
import type { SourcePrintSegment } from "@/lib/print-geometry";
import { fetchVerifiedImageBlob } from "@/lib/verified-asset-bytes";
import { fetchWithAssetRelay, loadWithAssetRelay, signedLinkLapsed } from "@/lib/asset-relay";
import { createPdfImageQueue, type PdfImageRequest } from "@/lib/pdf-image-queue";
import { calculatorBadgeText } from "@/lib/calculator-policy.mjs";
import { verify0606PdfMetadata } from "@/lib/verified-0606-client";
import type { BankSlug } from "@/lib/catalog";
import { pdfCoverSummary, pdfFileName, pdfSourceLabel } from "@/lib/pdf-labels";
import { formatQuestionTopic } from "@/lib/presentation";
import { planBlankTailTrim, planPageWindow, planSideTrim } from "@/lib/pdf-trim";

export { MAX_PDF_QUESTIONS } from "@/lib/export-limits";

export type PdfContent = "questions" | "answers" | "both";
export type PdfAnswerPlacement = "all-answers-last" | "after-each-question";
export type PdfExportQuestion = UnifiedQuestion & {
  questionPrintSizesPt?: Array<[number, number] | null>;
  markschemePrintSizesPt?: Array<[number, number] | null>;
  questionPrintSegments?: Array<SourcePrintSegment[] | null>;
  markschemePrintSegments?: Array<SourcePrintSegment[] | null>;
  questionRasterSizesPx?: Array<[number, number] | null>;
  markschemeRasterSizesPx?: Array<[number, number] | null>;
  /** Verified multiple-choice letter: printed as one short line instead of the mark-scheme crop. */
  mcqAnswer?: McqAnswer;
};

export function attachPdfAssetMetadata(
  questions: UnifiedQuestion[],
  signed: Map<string, SignedAsset>,
): PdfExportQuestion[] {
  return questions.map((question) => {
    const questionAsset = signed.get(`${question.id}:question`);
    const answerAsset = signed.get(`${question.id}:answer`);
    return {
      ...question,
      questionImages: questionAsset?.urls ?? [],
      markschemeImages: answerAsset?.urls ?? [],
      questionPrintSizesPt: questionAsset?.printSizesPt,
      markschemePrintSizesPt: answerAsset?.printSizesPt,
      questionPrintSegments: questionAsset?.printSegments,
      markschemePrintSegments: answerAsset?.printSegments,
      questionRasterSizesPx: questionAsset?.rasterSizesPx,
      markschemeRasterSizesPx: answerAsset?.rasterSizesPx,
      ...(answerAsset?.mcqAnswer ? { mcqAnswer: answerAsset.mcqAnswer } : {}),
    };
  });
}

export type PdfJob<T> = { question: T; kind: "question" | "answer" };
/** The worksheet a PDF is made from: its name heads page 1 and names the file. */
export type PdfCover = { title: string; bankSlug: BankSlug };
type PdfLabel = { heading: string; source: string };
const PDF_TITLE_FONT_URL = "/fonts/YoungSerif-Regular.ttf";
const PDF_TITLE_FONT_FILE = "YoungSerif-Regular.ttf";
// Characters the built-in Helvetica can print (WinAnsi): Latin-1 plus a few typographic marks.
const WIN_ANSI_EXTRA = new Set(Array.from("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ").map((character) => character.codePointAt(0)!));
const isWinAnsi = (code: number) => (code >= 32 && code <= 126) || (code >= 160 && code <= 255) || WIN_ANSI_EXTRA.has(code);

/**
 * Shared case study: how many leading question images each question job leaves out because the case already printed
 * on the page run before it. A case prints once, before the first of a run of consecutive question jobs that share it;
 * any answer job in between ends the run (answers after each question reprint the case so each question stands alone).
 * The on-screen views are unaffected: they keep the case above every question.
 */
export function sharedStimulusSkips<T extends { id: string; bankSlug?: string; stimulusId?: string; stimulusKey?: string; stimulusImageCount?: number }>(jobs: readonly PdfJob<T>[]): Map<string, number> {
  const skips = new Map<string, number>();
  let previous: string | null = null;
  for (const { question, kind } of jobs) {
    if (kind !== "question") { previous = null; continue; }
    // Identity is the content of the case crops (bank + ordered crop hashes, as `stimulusKey`), so byte-identical case
    // books of two variants print once; without it, fall back to the variant-specific id. Variants are never merged.
    const identity = question.stimulusKey || question.stimulusId;
    const key = identity && question.stimulusImageCount ? `${question.bankSlug}:${identity}` : null;
    if (key && key === previous) skips.set(question.id, question.stimulusImageCount!);
    previous = key;
  }
  return skips;
}

export function orderPdfJobs<T>(questions: T[], content: PdfContent, placement: PdfAnswerPlacement): PdfJob<T>[] {
  const questionJobs = questions.map((question): PdfJob<T> => ({ question, kind: "question" }));
  const answerJobs = questions.map((question): PdfJob<T> => ({ question, kind: "answer" }));
  if (content === "questions") return questionJobs;
  if (content === "answers") return answerJobs;
  if (placement === "all-answers-last") return [...questionJobs, ...answerJobs];
  return questions.flatMap((question): PdfJob<T>[] => [
    { question, kind: "question" },
    { question, kind: "answer" },
  ]);
}

export const PDF_SITE_URL = "https://pastpaperprep.com";
export const PDF_BOOK_LOGO_PATH = "M232,48H160a40,40,0,0,0-32,16A40,40,0,0,0,96,48H24a8,8,0,0,0-8,8V200a8,8,0,0,0,8,8H96a24,24,0,0,1,24,24,8,8,0,0,0,16,0,24,24,0,0,1,24-24h72a8,8,0,0,0,8-8V56A8,8,0,0,0,232,48ZM96,192H32V64H96a24,24,0,0,1,24,24V200A39.81,39.81,0,0,0,96,192Zm128,0H160a39.81,39.81,0,0,0-24,8V88a24,24,0,0,1,24-24h64ZM160,88h40a8,8,0,0,1,0,16H160a8,8,0,0,1,0-16Zm48,40a8,8,0,0,1-8,8H160a8,8,0,0,1,0-16h40A8,8,0,0,1,208,128Zm0,32a8,8,0,0,1-8,8H160a8,8,0,0,1,0-16h40A8,8,0,0,1,208,160Z";

export const PDF_BOOK_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><path fill="#15554a" d="${PDF_BOOK_LOGO_PATH}"/></svg>`;
const PDF_BOOK_LOGO_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PDF_BOOK_LOGO_SVG)}`;

export function questionsForPdf(
  matching: UnifiedQuestion[],
  selectedIds: Set<string>,
  selectionIsExplicit: boolean,
  allQuestions: UnifiedQuestion[] = matching,
): UnifiedQuestion[] {
  if (!selectionIsExplicit) return matching.slice(0, MAX_PDF_QUESTIONS);
  const byId = new Map(allQuestions.map((question) => [question.id, question]));
  return [...selectedIds].map((id) => byId.get(id)).filter((question): question is UnifiedQuestion => Boolean(question)).slice(0, MAX_PDF_QUESTIONS);
}

export function pdfFooterText(accountMarker: string) {
  return `PastPaperPrep • Account ${accountMarker} • Personal study only`;
}

export function pdfPageLabel(page: number, total: number) {
  return `Page ${page} of ${total}`;
}

export function paginatePdfText(lines: string[], linesPerPage = 48): string[][] {
  if (!Number.isInteger(linesPerPage) || linesPerPage < 1) {
    throw new Error("linesPerPage must be a positive integer");
  }
  const pages: string[][] = [];
  for (let index = 0; index < lines.length; index += linesPerPage) {
    pages.push(lines.slice(index, index + linesPerPage));
  }
  return pages;
}

export type PdfPageFormat = "a4" | "a3";
export type PdfPageOrientation = "portrait" | "landscape";
export type PdfHeldRow = {
  questionId: string;
  kind: "question" | "answer";
  imageIndex: number;
  reason: "fit-to-page";
  scale: number;
};
export function pdfHeldNotice(rows: readonly PdfHeldRow[]): string {
  return `Downloaded with ${rows.length} fit-to-page image${rows.length === 1 ? "" : "s"} held for print review: ` +
    rows.map((row) => `${row.questionId} ${row.kind} image ${row.imageIndex + 1}`).join("; ");
}
export type WholeImagePlacement = {
  format: PdfPageFormat;
  orientation: PdfPageOrientation;
  pageWidthMm: number;
  pageHeightMm: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  scale: number;
  headerMode: "standard" | "compact";
  heldReason: "fit-to-page" | null;
};

// Worksheets are printed on A4. An A3 page "at source size" comes out at 71% on an A4 printer,
// which is smaller than fitting the same image to A4, so only A4 orientations are offered.
const PDF_PAGES: Array<{ format: PdfPageFormat; orientation: PdfPageOrientation; width: number; height: number }> = [
  { format: "a4", orientation: "portrait", width: 210, height: 297 },
  { format: "a4", orientation: "landscape", width: 297, height: 210 },
];
const PDF_TOP_MM = 22;
const PDF_COMPACT_TOP_MM = 10;
// Fitting a full-page scan to A4 with margins lands around 90%; only clearly smaller output needs review.
const PDF_REVIEW_SCALE = 0.8;
const PDF_LABEL_SHRINK_LIMIT = 0.97;
// Largest reduction used to keep a slightly-too-wide crop on an upright page.
const PDF_UPRIGHT_SHRINK_LIMIT = 0.95;
// The sheet's own "Question N" row above each image. 13pt bold keeps it the strongest number on
// the page, ahead of the exam's original number printed inside the image.
const PDF_LABEL_MM = 7;
const PDF_LABEL_BASELINE_MM = 5.2;
const PDF_LABEL_PT = 13;
const PDF_BOTTOM_MM = 13;
const PDF_SIDE_MM = 8;
const PDF_MCQ_ROW_MM = 8;
const PDF_MCQ_ANSWER_X = 80;
// Answers-last MCQ key: a grid of "Q12  B" cells, five to a row on an upright page.
const PDF_MCQ_GRID_COLUMNS = 5;
const PDF_MCQ_GRID_ROW_MM = 7;
const PDF_FALLBACK_DPI = 150;
const SOURCE_RENDER_DPI = new Set([108, 126, 144]);

/** Generator raster rates are hints, not per-asset source-geometry receipts. */
export function inferredPdfDpiForBank(bank: UnifiedQuestion["bankSlug"]): number {
  if (["igcse-biology-0610", "igcse-chemistry-0620", "igcse-physics-0625",
    "igcse-coordinated-sciences-0654", "igcse-economics-0455", "igcse-computer-science-0478",
    // IB Computer Science crops are rendered at 1.5 px/pt (527 pt wide = 791 px), like 0478.
    "ib-computer-science-hl", "ib-computer-science-sl",
    // IB Business Management crops are rendered the same way (527 pt wide = 791 px).
    "ib-business-management-hl", "ib-business-management-sl", "ib-psychology-hl", "ib-psychology-sl", "ib-history-hl", "ib-history-sl", "ib-ess-hl", "ib-ess-sl", "a-level-maths-9709", "a-level-physics-9702", "a-level-chemistry-9701", "a-level-biology-9700", "a-level-economics-9708", "a-level-computer-science-9618", "a-level-further-maths-9231", "cbse-12-chemistry", "cbse-10-science", "cbse-12-physics", "cbse-12-biology", "cbse-10-maths", "cbse-12-maths", "cbse-12-economics", "cbse-12-accountancy"].includes(bank)) return 108;
  // IB Maths AA HL, AI HL and AI SL crops are rendered at 1.75 px/pt (A4 595 pt wide = 1042 px).
  if (["ib-biology-hl", "ib-biology-sl", "ib-chemistry-hl", "ib-chemistry-sl",
    "ib-physics-hl", "ib-physics-sl", "ib-hl", "ib-ai-hl", "ib-ai-sl"].includes(bank)) return 126;
  // IB Maths AA SL crops are rendered at 2 px/pt (A4 595 pt wide = 1191 px).
  if (bank === "ib-economics-hl" || bank === "ib-economics-sl" || bank === "ib-sl") return 144;
  return PDF_FALLBACK_DPI;
}

/** One indivisible image, never enlarged. Geometry wins; otherwise use a conservative raster size. */
export function planWholePdfImage(
  widthPx: number, heightPx: number, physicalSizePt?: readonly [number, number] | null,
  plainTextOnly = false, fallbackDpi = PDF_FALLBACK_DPI,
): WholeImagePlacement {
  if (!Number.isSafeInteger(widthPx) || widthPx <= 0 || !Number.isSafeInteger(heightPx) || heightPx <= 0) {
    throw new Error("PDF image dimensions must be positive");
  }
  if (physicalSizePt && (physicalSizePt.length !== 2 || physicalSizePt.some((v) => !Number.isFinite(v) || v <= 0))) {
    throw new Error("Signed physical image geometry is invalid");
  }
  if (!Number.isFinite(fallbackDpi) || fallbackDpi <= 0) throw new Error("PDF raster DPI must be positive");
  const inferredWidth = widthPx * 25.4 / fallbackDpi;
  // A rounded full-page raster can exceed A4 width by up to one pixel (0.2 mm at 126 DPI).
  const onePixelMm = 25.4 / fallbackDpi;
  const sourcePageWidth = !physicalSizePt && SOURCE_RENDER_DPI.has(fallbackDpi)
    ? (inferredWidth > 210 && inferredWidth <= 210 + onePixelMm ? 210
      : inferredWidth > 297 && inferredWidth <= 297 + onePixelMm ? 297 : inferredWidth)
    : inferredWidth;
  const width = physicalSizePt ? physicalSizePt[0] * 25.4 / 72 : sourcePageWidth;
  const height = physicalSizePt ? physicalSizePt[1] * 25.4 / 72 : heightPx * 25.4 / fallbackDpi;
  const makePlacement = (page: typeof PDF_PAGES[number], scale: number, heldReason: WholeImagePlacement["heldReason"], headerMode: WholeImagePlacement["headerMode"] = "standard"): WholeImagePlacement => ({
    format: page.format, orientation: page.orientation, pageWidthMm: page.width, pageHeightMm: page.height,
    xMm: (page.width - width * scale) / 2, yMm: headerMode === "compact" ? PDF_COMPACT_TOP_MM : PDF_TOP_MM,
    widthMm: width * scale, heightMm: height * scale, scale, headerMode, heldReason,
  });
  const fits = (page: typeof PDF_PAGES[number], scale: number, top = PDF_TOP_MM) =>
    width * scale <= page.width - 2 * PDF_SIDE_MM + 0.001 &&
    height * scale <= page.height - top - PDF_BOTTOM_MM + 0.001;
  if (!physicalSizePt && SOURCE_RENDER_DPI.has(fallbackDpi)) {
    if (width >= 209.5 && width <= 210) {
      if (height <= 297 - PDF_TOP_MM - PDF_BOTTOM_MM) return makePlacement(PDF_PAGES[0], 1, null);
      if (height <= 297 - PDF_COMPACT_TOP_MM - PDF_BOTTOM_MM) return makePlacement(PDF_PAGES[0], 1, null, "compact");
    }
    if (width >= 296.5 && width <= 297) {
      if (height <= 210 - PDF_TOP_MM - PDF_BOTTOM_MM) return makePlacement(PDF_PAGES[1], 1, null);
      if (height <= 210 - PDF_COMPACT_TOP_MM - PDF_BOTTOM_MM) return makePlacement(PDF_PAGES[1], 1, null, "compact");
    }
  }
  // A visibly plain answer row need not rotate the worksheet just to save 3% width.
  if (plainTextOnly && !physicalSizePt && fallbackDpi === 108 &&
    width > 210 && width <= 210 / 0.95 && height <= 297 - PDF_TOP_MM - PDF_BOTTOM_MM) {
    return makePlacement(PDF_PAGES[0], 210 / width, null);
  }
  // A crop only slightly too wide for an upright page prints upright, a few percent smaller, rather than turning
  // the paper: in a worksheet of upright pages a lone landscape page is the bigger annoyance.
  const upright = PDF_PAGES[0];
  const uprightScale = (upright.width - 2 * PDF_SIDE_MM) / width;
  if (!fits(upright, 1, PDF_COMPACT_TOP_MM) && uprightScale < 1 && uprightScale >= PDF_UPRIGHT_SHRINK_LIMIT) {
    const reason = plainTextOnly ? null : "fit-to-page";
    if (fits(upright, uprightScale)) return makePlacement(upright, uprightScale, reason);
    if (fits(upright, uprightScale, PDF_COMPACT_TOP_MM)) return makePlacement(upright, uprightScale, reason, "compact");
  }
  for (const page of PDF_PAGES) if (fits(page, 1)) return makePlacement(page, 1, null);
  // A slimmer header is better than shrinking a full exam page by a few percent.
  for (const page of PDF_PAGES) if (fits(page, 1, PDF_COMPACT_TOP_MM)) return makePlacement(page, 1, null, "compact");
  if (plainTextOnly) {
    for (const page of PDF_PAGES) if (fits(page, 0.95)) return makePlacement(page, 0.95, null);
  }
  const choices = PDF_PAGES.flatMap((page) => (["standard", "compact"] as const).map((headerMode) => ({
    page, headerMode, scale: Math.min(1, (page.width - 2 * PDF_SIDE_MM) / width,
      (page.height - (headerMode === "compact" ? PDF_COMPACT_TOP_MM : PDF_TOP_MM) - PDF_BOTTOM_MM) / height),
  })));
  // Prefer the standard header unless the compact one prints the image noticeably larger.
  const best = choices.reduce((winner, option) => option.scale > winner.scale + 0.005 ? option : winner);
  return makePlacement(best.page, best.scale, "fit-to-page", best.headerMode);
}

export function darkenPdfPixel(value: number): number {
  const bounded = Math.max(0, Math.min(255, value));
  if (bounded >= 250) return 255;
  return Math.round(255 * Math.pow(bounded / 255, 1.35));
}

function loadImage(source: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const image = new window.Image();
    const settle = () => { image.onload = null; image.onerror = null; signal?.removeEventListener("abort", stop); };
    const stop = () => { settle(); image.src = ""; reject(signal!.reason); };
    signal?.addEventListener("abort", stop, { once: true });
    image.crossOrigin = "anonymous";
    image.onload = () => { settle(); resolve(image); };
    image.onerror = () => { settle(); reject(new Error(`Could not load ${source}`)); };
    image.src = source;
  });
}

/** A signed question or mark-scheme image; one the storage host won't serve is tried through the same-site relay. */
export function loadAssetImage(source: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return loadWithAssetRelay(source, (src) => loadImage(src, signal));
}

async function loadImageBlob(blob: Blob, signal: AbortSignal): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(blob);
  try { return await loadImage(objectUrl, signal); }
  finally { URL.revokeObjectURL(objectUrl); }
}

/** Storage answered that it won't serve this image (missing or expired): trying again can't help. */
class PdfImageRefusedError extends Error {}

/** An image element can't say why it failed, so a retry fetches the image, which can. */
async function refetchAssetImage(source: string, signal: AbortSignal): Promise<HTMLImageElement> {
  let refused = false;
  try {
    const response = await fetchWithAssetRelay(source, { mode: "cors", signal });
    if (response.ok) return await loadImageBlob(await response.blob(), signal);
    refused = response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
  } catch { signal.throwIfAborted(); }
  const message = `Could not load ${source}`;
  throw refused ? new PdfImageRefusedError(message) : new Error(message);
}

async function loadPdfImage({ source, sha256 }: PdfImageRequest, signal: AbortSignal, retry: number): Promise<HTMLImageElement> {
  if (sha256) return loadImageBlob(await fetchVerifiedImageBlob(source, sha256, signal), signal);
  return retry ? refetchAssetImage(source, signal) : loadAssetImage(source, signal);
}

/** Only a lost connection is worth another try; for a reviewed crop, a refusal or a wrong hash is final. */
function canRetryPdfImage(error: unknown, { source, sha256 }: PdfImageRequest): boolean {
  if (signedLinkLapsed(source)) return false;
  return sha256 ? error instanceof TypeError : !(error instanceof PdfImageRefusedError);
}

/**
 * How to load one crop. A crop with hidden parts must be bound to the exact bytes they were reviewed on;
 * null when that binding is incomplete, which the page builder refuses to print.
 */
function pdfImageRequest(
  source: string, physicalSizePt?: readonly [number, number] | null, sourceSegments?: readonly SourcePrintSegment[] | null,
  expectedRaster?: readonly [number, number] | null,
): PdfImageRequest | null {
  const excluded = sourceSegments?.filter((part) => part.include === false) ?? [];
  if (!excluded.length) return { source };
  if (excluded.length === sourceSegments!.length || !physicalSizePt || !expectedRaster ||
    excluded.some((part) => !part.imageSha256 || part.imageSha256 !== excluded[0].imageSha256)) return null;
  return { source, sha256: excluded[0].imageSha256! };
}

/** Every image the jobs will print, in print order. */
function pdfImageRequests(jobs: readonly PdfJob<PdfExportQuestion>[], stimulusSkips: ReadonlyMap<string, number>): PdfImageRequest[] {
  return jobs.flatMap(({ question, kind }) => {
    if (kind === "answer") {
      if (question.mcqAnswer) return [];
      return question.markschemeImages.map((source, index) => pdfImageRequest(source,
        question.markschemePrintSizesPt?.[index], question.markschemePrintSegments?.[index], question.markschemeRasterSizesPx?.[index]));
    }
    return question.questionImages.map((source, index) => pdfImageRequest(source,
      question.questionPrintSizesPt?.[index], question.questionPrintSegments?.[index], question.questionRasterSizesPx?.[index]))
      .slice(skippedStimulusImages(question, stimulusSkips));
  }).filter((request) => request !== null);
}

/** Leading case-study images this question leaves out; its own last image always prints. */
function skippedStimulusImages(question: PdfExportQuestion, stimulusSkips: ReadonlyMap<string, number>): number {
  return Math.max(0, Math.min(stimulusSkips.get(question.id) ?? 0, question.questionImages.length - 1));
}

function imageData(image: HTMLImageElement, format: "image/jpeg" | "image/png" = "image/jpeg"): { data: string; width: number; height: number } {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.drawImage(image, 0, 0);
  return { data: canvas.toDataURL(format, 0.98), width: image.naturalWidth, height: image.naturalHeight };
}

/**
 * Frees a canvas's pixels (about 6 MB a page) at once instead of leaving them to the garbage collector, which falls
 * behind when images arrive close together. Over five 50-question exports the highest peak was 811 MB with this and
 * 1,086 MB without (2026-12-27, 12 images ahead).
 */
function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/** The image's RGBA pixels on a white page, as the worksheet prints it. */
function imagePixels(image: HTMLImageElement): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is unavailable");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  releaseCanvas(canvas);
  return data;
}

type PreparedPdfImage = {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
};

/**
 * Draws rows [sourceY, sourceY + height) and columns [sourceX, sourceX + width) of the raster; verified
 * source-page bounds decide the rows, and only blank side columns are ever left out.
 */
function preparePdfImage(image: HTMLImageElement, height = image.naturalHeight, sourceY = 0, sourceX = 0, width = image.naturalWidth): PreparedPdfImage {
  if (!Number.isSafeInteger(sourceY) || sourceY < 0 || !Number.isSafeInteger(height) || height < 1 ||
    sourceY + height > image.naturalHeight) {
    throw new Error("Reviewed image height is invalid");
  }
  if (!Number.isSafeInteger(sourceX) || sourceX < 0 || !Number.isSafeInteger(width) || width < 1 || sourceX + width > image.naturalWidth) {
    throw new Error("Image width is invalid");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is unavailable");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, -sourceX, -sourceY);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let offset = 0; offset < pixels.data.length; offset += 4) {
    pixels.data[offset] = darkenPdfPixel(pixels.data[offset]);
    pixels.data[offset + 1] = darkenPdfPixel(pixels.data[offset + 1]);
    pixels.data[offset + 2] = darkenPdfPixel(pixels.data[offset + 2]);
  }
  context.putImageData(pixels, 0, 0);
  return { canvas, width: canvas.width, height: canvas.height };
}

export async function downloadQuestionPdf(
  questions: PdfExportQuestion[],
  content: PdfContent,
  onProgress?: (complete: number, total: number) => void,
  accountMarker?: string,
  answerPlacement: PdfAnswerPlacement = "all-answers-last",
  cover?: PdfCover,
  /** False once the export was cancelled or the account changed: no further image is requested. */
  isCurrent?: () => boolean,
): Promise<{ heldRows: PdfHeldRow[] }> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const brandMark = imageData(await loadImage(PDF_BOOK_LOGO_DATA_URI), "image/png");
  const summary = cover ? pdfCoverSummary(questions, cover.bankSlug, content) : null;
  pdf.setProperties({ title: cover?.title ?? "PastPaperPrep worksheet", subject: summary?.eyebrow ?? "Past paper practice questions", author: "PastPaperPrep", creator: "PastPaperPrep" });
  let pages = 0;
  let nextImageY = PDF_TOP_MM;
  let currentSection = content === "answers" ? "Answers" : content === "both" && answerPlacement === "after-each-question" ? "Questions and answers" : "Questions";
  let startAnswerPage = false;
  const pageSpecs: Array<{ format: PdfPageFormat; orientation: PdfPageOrientation; width: number; height: number; headerMode: WholeImagePlacement["headerMode"]; section: string }> = [];
  const heldRows: PdfHeldRow[] = [];
  const total = questions.length;
  // Whether anything besides the title block landed on page 1; if not, page 1 lists the contents.
  let firstPageUsed = false;
  // Pages alone don't prove content: with a cover, page 1 exists before any question is placed.
  let drewContent = false;

  const addPage = (format: PdfPageFormat = "a4", orientation: PdfPageOrientation = "portrait", headerMode: WholeImagePlacement["headerMode"] = "standard") => {
    if (pages > 0) pdf.addPage(format, orientation);
    else if (format !== "a4" || orientation !== "portrait") {
      pdf.addPage(format, orientation);
      pdf.deletePage(1);
    }
    pages += 1;
    const spec = PDF_PAGES.find((candidate) => candidate.format === format && candidate.orientation === orientation)!;
    pageSpecs.push({ ...spec, headerMode, section: currentSection });
    startAnswerPage = false;
    nextImageY = headerMode === "compact" ? PDF_COMPACT_TOP_MM : PDF_TOP_MM;
  };

  // Boxed tag beside the marks: solid for "NO CALCULATOR" so it stands out like the exam's own warning.
  const drawCalculatorBadge = (badge: string, rightMm: number, topMm: number) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    const width = pdf.getTextWidth(badge) + 2.4;
    const x = rightMm - width;
    const solid = badge === "NO CALCULATOR";
    pdf.setLineWidth(0.25);
    pdf.setDrawColor(25, 25, 23);
    pdf.setFillColor(25, 25, 23);
    pdf.roundedRect(x, topMm + 0.4, width, 3.4, 0.6, 0.6, solid ? "FD" : "S");
    if (solid) pdf.setTextColor(255, 255, 255); else pdf.setTextColor(25, 25, 23);
    pdf.text(badge, x + 1.2, topMm + 2.9);
    pdf.setFont("helvetica", "normal");
  };

  // "Question 3" in bold, then where it came from in small grey type.
  // The source is left out when it would run into whatever sits right of maxRight (marks, badge, MCQ answer).
  const drawLabel = (label: PdfLabel, continued: boolean, x: number, baseline: number, maxRight: number, size = PDF_LABEL_PT) => {
    const heading = `${label.heading}${continued ? " (continued)" : ""}`;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(size);
    pdf.setTextColor(29, 36, 48);
    pdf.text(heading, x, baseline);
    if (!continued && label.source) {
      const offset = pdf.getTextWidth(heading) + 2.5;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(107, 118, 114);
      if (x + offset + pdf.getTextWidth(label.source) <= maxRight) pdf.text(label.source, x + offset, baseline);
    }
    pdf.setFont("helvetica", "normal");
  };

  const placeImage = (
    image: PreparedPdfImage, size: readonly [number, number] | null | undefined, plainTextOnly: boolean, fallbackDpi: number,
    questionId: string, kind: "question" | "answer", imageIndex: number, label: PdfLabel, marks: number | null,
    calculator: boolean | null, continued: boolean,
  ) => {
    let placement = planWholePdfImage(image.width, image.height, size, plainTextOnly, fallbackDpi);
    const labelFits = (top: number) => top + PDF_LABEL_MM + placement.heightMm <= placement.pageHeightMm - PDF_BOTTOM_MM + 0.001;
    // Keep the question label: a slimmer header makes room for it before the label is dropped.
    if (!labelFits(placement.yMm) && placement.headerMode === "standard" && labelFits(PDF_COMPACT_TOP_MM)) {
      placement = { ...placement, headerMode: "compact", yMm: PDF_COMPACT_TOP_MM };
    }
    // A full-height exam page can still crowd out the label; an invisible (at most 3%) reduction keeps it.
    const labelScale = (placement.pageHeightMm - PDF_BOTTOM_MM - PDF_COMPACT_TOP_MM - PDF_LABEL_MM) / placement.heightMm;
    if (!labelFits(placement.yMm) && labelScale >= PDF_LABEL_SHRINK_LIMIT) {
      const widthMm = placement.widthMm * labelScale;
      placement = { ...placement, headerMode: "compact", yMm: PDF_COMPACT_TOP_MM, scale: placement.scale * labelScale,
        widthMm, heightMm: placement.heightMm * labelScale, xMm: (placement.pageWidthMm - widthMm) / 2 };
    }
    const current = pageSpecs[pages - 1];
    // An upright image continues a landscape page when it fits there at the same size: turning the paper for it
    // would only start a new page.
    if (current && !startAnswerPage && current.orientation === "landscape" && placement.orientation === "portrait" &&
      current.format === placement.format && placement.widthMm <= current.width - 2 * PDF_SIDE_MM + 0.001 &&
      nextImageY + PDF_LABEL_MM + placement.heightMm <= current.height - PDF_BOTTOM_MM + 0.001) {
      placement = { ...placement, orientation: "landscape", pageWidthMm: current.width, pageHeightMm: current.height,
        xMm: (current.width - placement.widthMm) / 2 };
    }
    // Omit the extra crop label only when it would prevent source-size placement.
    const labelSpace = labelFits(placement.yMm) ? PDF_LABEL_MM : 0;
    if (startAnswerPage || !current || current.format !== placement.format || current.orientation !== placement.orientation ||
      nextImageY + labelSpace + placement.heightMm > current.height - PDF_BOTTOM_MM + 0.001) {
      addPage(placement.format, placement.orientation, placement.headerMode);
    }
    if (labelSpace) {
      const detail = continued || kind === "answer" ? "" : Number.isFinite(marks) && marks !== null ? `${marks} ${marks === 1 ? "mark" : "marks"}` : "";
      const rightEdge = Math.min(placement.pageWidthMm - 8, placement.xMm + placement.widthMm);
      const badge = kind === "question" ? calculatorBadgeText(calculator) : null;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      const detailWidth = detail ? pdf.getTextWidth(detail) + 2 : 0;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      const badgeWidth = badge ? pdf.getTextWidth(badge) + 2.4 + 2 : 0;
      drawLabel(label, continued, Math.max(8, placement.xMm), nextImageY + PDF_LABEL_BASELINE_MM, rightEdge - detailWidth - badgeWidth);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(76, 88, 85);
      if (detail) pdf.text(detail, rightEdge, nextImageY + PDF_LABEL_BASELINE_MM, { align: "right" });
      if (badge) drawCalculatorBadge(badge, rightEdge - detailWidth, nextImageY + PDF_LABEL_BASELINE_MM - 2.9);
      nextImageY += labelSpace;
    }
    if (pages === 1) firstPageUsed = true;
    drewContent = true;
    pdf.addImage(image.canvas.toDataURL("image/jpeg", 0.98), "JPEG",
      placement.xMm, nextImageY, placement.widthMm, placement.heightMm);
    releaseCanvas(image.canvas);
    nextImageY += placement.heightMm + 4;
    if (placement.heldReason && placement.scale < PDF_REVIEW_SCALE) {
      heldRows.push({ questionId, kind, imageIndex, reason: placement.heldReason, scale: placement.scale });
    }
  };

  // One compact line per MCQ answer, e.g. "Q1 2025 Feb/March · Paper 12 · Q1   Answer  B", with any official note below.
  const placeMcqAnswer = (answer: McqAnswer, label: PdfLabel) => {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    const noteLines: string[] = answer.note ? pdf.splitTextToSize(answer.note, 210 - PDF_SIDE_MM - PDF_MCQ_ANSWER_X) : [];
    const height = PDF_MCQ_ROW_MM + noteLines.length * 3.2;
    const current = pageSpecs[pages - 1];
    if (startAnswerPage || !current || nextImageY + height > current.height - PDF_BOTTOM_MM + 0.001) addPage();
    const baseline = nextImageY + 5;
    if (pages === 1) firstPageUsed = true;
    drewContent = true;
    drawLabel(label, false, PDF_SIDE_MM, baseline, PDF_MCQ_ANSWER_X - 2, 11);
    pdf.setFontSize(8);
    pdf.setTextColor(76, 88, 85);
    pdf.text("Answer", PDF_MCQ_ANSWER_X, baseline);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(21, 52, 48);
    pdf.text(formatMcqAnswer(answer.answers), PDF_MCQ_ANSWER_X + 13, baseline + 0.3);
    if (noteLines.length) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(76, 88, 85);
      pdf.text(noteLines, PDF_MCQ_ANSWER_X, baseline + 3.6, { lineHeightFactor: 1.3 });
    }
    pdf.setFont("helvetica", "normal");
    nextImageY += height;
  };

  // Answers at the end: consecutive MCQ letters print as one compact grid, with any official notes listed under it.
  const pendingKey: Array<{ position: number; answer: McqAnswer }> = [];
  const flushMcqKey = () => {
    if (!pendingKey.length) return;
    const rows: Array<typeof pendingKey> = [];
    for (let index = 0; index < pendingKey.length; index += PDF_MCQ_GRID_COLUMNS) rows.push(pendingKey.slice(index, index + PDF_MCQ_GRID_COLUMNS));
    const notes = pendingKey.filter((entry) => entry.answer.note);
    pendingKey.length = 0;
    const roomFor = (height: number) => {
      const current = pageSpecs[pages - 1];
      if (startAnswerPage || !current || nextImageY + height > current.height - PDF_BOTTOM_MM + 0.001) addPage();
      if (pages === 1) firstPageUsed = true;
      drewContent = true;
      return pageSpecs[pages - 1];
    };
    for (const row of rows) {
      const page = roomFor(PDF_MCQ_GRID_ROW_MM);
      const cell = (page.width - 2 * PDF_SIDE_MM) / PDF_MCQ_GRID_COLUMNS;
      const baseline = nextImageY + 5;
      for (const [column, { position, answer }] of row.entries()) {
        const x = PDF_SIDE_MM + column * cell;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.setTextColor(29, 36, 48);
        pdf.text(`Q${position}`, x, baseline);
        pdf.setFontSize(11);
        pdf.setTextColor(21, 52, 48);
        pdf.text(formatMcqAnswer(answer.answers), x + 11, baseline + 0.3);
      }
      pdf.setFont("helvetica", "normal");
      nextImageY += PDF_MCQ_GRID_ROW_MM;
    }
    if (notes.length) nextImageY += 2;
    for (const { position, answer } of notes) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      const width = (pageSpecs[pages - 1]?.width ?? 210) - 2 * PDF_SIDE_MM;
      const lines: string[] = pdf.splitTextToSize(`Q${position}: ${answer.note}`, width);
      roomFor(lines.length * 3.2 + 1.5);
      pdf.setTextColor(76, 88, 85);
      pdf.text(lines, PDF_SIDE_MM, nextImageY + 3, { lineHeightFactor: 1.3 });
      nextImageY += lines.length * 3.2 + 1.5;
    }
  };

  const addImagePage = async (
    bankSlug: UnifiedQuestion["bankSlug"], questionId: string, kind: "question" | "answer", imageIndex: number, source: string,
    label: PdfLabel, marks: number | null, calculator: boolean | null,
    physicalSizePt?: readonly [number, number] | null,
    sourceSegments?: readonly SourcePrintSegment[] | null,
    expectedRaster?: readonly [number, number] | null,
    /** True for the first crop actually printed for a question (a shared case's skipped crops do not count); default: image 0. */
    startsQuestion: boolean = imageIndex === 0,
    /** Blank tail below the content: multiple-choice question crops also lose the exam page's footer line; mark schemes
     * keep every line (a closing line there can be an instruction) and lose only the white. */
    tailTrim: "off" | "blank" | "blank-and-footer" = "off",
  ) => {
    const excluded = sourceSegments?.filter((part) => part.include === false) ?? [];
    const request = pdfImageRequest(source, physicalSizePt, sourceSegments, expectedRaster);
    if (!request) throw new Error("Reviewed furniture exclusion lacks a bound source image hash");
    const loaded = await images.take(request);
    if (expectedRaster && (loaded.naturalWidth !== expectedRaster[0] || loaded.naturalHeight !== expectedRaster[1])) {
      throw new Error("Signed image raster dimensions differ from verified source geometry");
    }
    const segments = sourceSegments && physicalSizePt && expectedRaster ? sourceSegments : null;
    if (segments) {
      let cursor = 0;
      let physicalTotal = 0;
      for (const part of segments) {
        if (part.sourceY !== cursor || !Number.isSafeInteger(part.sourceHeight) || part.sourceHeight <= 0 ||
          !Number.isFinite(part.physicalHeightPt) || part.physicalHeightPt <= 0) {
          throw new Error("Verified source segments do not cover the original raster");
        }
        cursor += part.sourceHeight;
        physicalTotal += part.physicalHeightPt;
      }
      if (cursor !== loaded.naturalHeight || Math.abs(physicalTotal - physicalSizePt![1]) > 0.1) {
        throw new Error("Verified source segments disagree with image geometry");
      }
    } else if (excluded.length) {
      throw new Error("Reviewed furniture exclusion lacks a bound source image hash");
    }
    const fallbackDpi = inferredPdfDpiForBank(bankSlug);
    const kept = segments?.filter((part) => part.include !== false) ?? [];
    // Hidden pages only at the end can be dropped by shortening the raster; anywhere else needs page placement.
    const firstHidden = segments?.findIndex((part) => part.include === false) ?? -1;
    const hiddenOnlyAtEnd = firstHidden === -1 || segments!.slice(firstHidden).every((part) => part.include === false);
    let visibleHeight = firstHidden === -1 ? loaded.naturalHeight : segments![firstHidden].sourceY;
    let wholeSize: readonly [number, number] | null | undefined = segments
      ? [physicalSizePt![0], kept.reduce((sum, part) => sum + part.physicalHeightPt, 0)]
      : physicalSizePt;
    // Multi-page (segmented) crops keep their verified page geometry untouched. Both trims keep the print scale:
    // the physical size shrinks by exactly the rows or columns removed.
    let sourceX = 0;
    let visibleWidth = loaded.naturalWidth;
    const shortAnswerRow = kind === "answer" && !wholeSize && fallbackDpi === 108 &&
      visibleHeight <= 48 && loaded.naturalWidth >= 890;
    if (!segments) {
      const pxPerMm = physicalSizePt ? loaded.naturalWidth / (physicalSizePt[0] * 25.4 / 72) : fallbackDpi / 25.4;
      let pixels: Uint8ClampedArray | null = null;
      if (tailTrim !== "off") {
        pixels = imagePixels(loaded);
        const trim = planBlankTailTrim(pixels, loaded.naturalWidth, loaded.naturalHeight, pxPerMm, { dropFooter: tailTrim === "blank-and-footer" });
        if (trim) {
          if (physicalSizePt) wholeSize = [physicalSizePt[0], physicalSizePt[1] * trim.keepHeightPx / loaded.naturalHeight];
          visibleHeight = trim.keepHeightPx;
        }
      }
      // A crop a little wider than an upright page, but with blank side columns, prints upright at full size
      // instead of turning the page or shrinking.
      const asIs = planWholePdfImage(loaded.naturalWidth, visibleHeight, wholeSize, shortAnswerRow, fallbackDpi);
      if (asIs.orientation === "landscape" || asIs.scale < 1) {
        pixels ??= imagePixels(loaded);
        // A full page rendered on a wider canvas (2020–21 November IB Maths) keeps an A4-wide window around its ink,
        // so it prints upright at full size like the rest of the paper.
        const side = planSideTrim(pixels, loaded.naturalWidth, visibleHeight, pxPerMm, PDF_PAGES[0].width - 2 * PDF_SIDE_MM) ??
          (!wholeSize && SOURCE_RENDER_DPI.has(fallbackDpi)
            ? planPageWindow(pixels, loaded.naturalWidth, visibleHeight, pxPerMm, Math.round(PDF_PAGES[0].width * pxPerMm))
            : null);
        if (side) {
          const narrowSize: typeof wholeSize = wholeSize ? [wholeSize[0] * side.widthPx / loaded.naturalWidth, wholeSize[1]] : wholeSize;
          const narrow = planWholePdfImage(side.widthPx, visibleHeight, narrowSize, false, fallbackDpi);
          if (narrow.orientation === "portrait" && narrow.scale >= asIs.scale && !narrow.heldReason) {
            sourceX = side.sourceX;
            visibleWidth = side.widthPx;
            wholeSize = narrowSize;
          }
        }
      }
    }
    const whole = planWholePdfImage(visibleWidth, visibleHeight, wholeSize, shortAnswerRow, fallbackDpi);
    if (hiddenOnlyAtEnd && (!segments || kept.length === 1 || (whole.scale === 1 && !whole.heldReason))) {
      placeImage(preparePdfImage(loaded, visibleHeight, 0, sourceX, visibleWidth), wholeSize, shortAnswerRow, fallbackDpi,
        questionId, kind, imageIndex, label, marks, calculator, !startsQuestion);
      return;
    }
    // Too tall for one A4 page at print size: break only where the exam paper itself breaks,
    // so every source page keeps its printed size and no diagram is ever cut.
    for (const [partIndex, part] of kept.entries()) {
      placeImage(preparePdfImage(loaded, part.sourceHeight, part.sourceY), [physicalSizePt![0], part.physicalHeightPt],
        false, fallbackDpi, questionId, kind, imageIndex, label, marks, calculator, !startsQuestion || partIndex > 0);
    }
  };

  // Registers Young Serif and returns its glyph map, or null. jsPDF swallows a bad font file inside
  // addFont, so a usable font is proven by its parsed metadata, not by addFont returning.
  const loadTitleFont = async (): Promise<Record<number, number> | null> => {
    try {
      const response = await fetch(PDF_TITLE_FONT_URL);
      if (!response.ok) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      pdf.addFileToVFS(PDF_TITLE_FONT_FILE, btoa(binary));
      pdf.addFont(PDF_TITLE_FONT_FILE, "YoungSerif", "normal");
      const registered = pdf.getFontList()["YoungSerif"] ? pdf.setFont("YoungSerif", "normal").getFont() as { metadata?: { Unicode?: unknown; cmap?: { unicode?: { codeMap?: Record<number, number> } } } } : null;
      pdf.setFont("helvetica", "bold");
      const codeMap = registered?.metadata?.Unicode ? registered.metadata.cmap?.unicode?.codeMap : undefined;
      return codeMap ?? null;
    } catch {
      pdf.setFont("helvetica", "bold");
      return null; // The title falls back; a missing or broken font never blocks a download.
    }
  };

  // Titles the embedded fonts cannot spell (Greek, Chinese, emoji…) are drawn by the browser, which
  // can render any script, and placed as an image so no character is lost.
  const drawRasterTitle = (title: string, top: number): number => {
    const pxPerMm = 12;
    const fontPx = 20 * 25.4 / 72 * pxPerMm;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-young-serif").trim();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    const font = `${fontPx}px ${family ? `${family}, ` : ""}"Young Serif", Georgia, serif`;
    context.font = font;
    const maxWidth = COVER_WIDTH * pxPerMm;
    const lines: string[] = [];
    let line = "";
    for (const word of title.split(/(\s+)/)) {
      // Break inside a word only when it is wider than the line (scripts written without spaces).
      for (const piece of context.measureText(word).width > maxWidth ? Array.from(word) : [word]) {
        const next = line + piece;
        if (line.trim() && context.measureText(next).width > maxWidth) { lines.push(line.trimEnd()); line = piece.trimStart(); }
        else line = next;
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
    if (lines.length > 2) {
      let last = lines[1];
      while (last && context.measureText(`${last}…`).width > maxWidth) last = Array.from(last).slice(0, -1).join("");
      lines.splice(1, lines.length - 1, `${last.trimEnd()}…`);
    }
    const lineHeight = fontPx * 1.15;
    canvas.width = Math.ceil(maxWidth);
    canvas.height = Math.ceil(lineHeight * lines.length + fontPx * 0.3);
    context.font = font;
    context.fillStyle = "#1d2430";
    context.textBaseline = "alphabetic";
    lines.forEach((text, index) => context.fillText(text, 0, fontPx + index * lineHeight));
    // `top` is the first baseline; the image starts one ascent above it.
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", COVER_X, top - fontPx / pxPerMm, canvas.width / pxPerMm, canvas.height / pxPerMm);
    return lines.length;
  };

  const COVER_X = 12;
  const COVER_WIDTH = 186;
  // Page 1 heading: subject, worksheet name, size, topics and a name/score line, then a rule.
  const drawTitleBlock = async (title: string, details: NonNullable<typeof summary>): Promise<number> => {
    let y = PDF_TOP_MM + 6;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(127, 41, 58);
    pdf.text(details.eyebrow, COVER_X, y);
    y += 9;
    const glyphs = await loadTitleFont();
    const codes = Array.from(title).map((character) => character.codePointAt(0)!);
    const serif = glyphs && codes.every((code) => code === 32 || Boolean(glyphs[code]));
    let lineCount: number;
    if (serif || codes.every(isWinAnsi)) {
      pdf.setFont(serif ? "YoungSerif" : "helvetica", serif ? "normal" : "bold");
      pdf.setFontSize(20);
      pdf.setTextColor(29, 36, 48);
      let lines: string[] = pdf.splitTextToSize(title, COVER_WIDTH);
      if (lines.length > 2) lines = [lines[0], `${lines[1].slice(0, -1).trimEnd()}…`];
      pdf.text(lines, COVER_X, y, { lineHeightFactor: 1.15 });
      lineCount = lines.length;
    } else lineCount = drawRasterTitle(title, y);
    y += (lineCount - 1) * 8.1 + 6.5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(76, 88, 85);
    pdf.text(details.meta, COVER_X, y);
    y += 3;
    if (details.chips.length) {
      pdf.setFontSize(7.5);
      let chipX = COVER_X;
      for (const chip of details.chips) {
        const width = pdf.getTextWidth(chip) + 4;
        if (chipX + width > COVER_X + COVER_WIDTH) { chipX = COVER_X; y += 6.5; }
        pdf.setFillColor(238, 241, 247);
        pdf.roundedRect(chipX, y, width, 5, 1.5, 1.5, "F");
        pdf.setTextColor(40, 54, 84);
        pdf.text(chip, chipX + 2, y + 3.5);
        chipX += width + 2;
      }
      y += 5;
    }
    y += 7;
    if (details.showScore) {
      pdf.setFontSize(8);
      pdf.setTextColor(76, 88, 85);
      pdf.setDrawColor(138, 148, 143);
      pdf.setLineWidth(0.2);
      pdf.text("Name", COVER_X, y);
      pdf.line(COVER_X + 10, y + 0.8, COVER_X + 72, y + 0.8);
      pdf.text("Date", COVER_X + 80, y);
      pdf.line(COVER_X + 89, y + 0.8, COVER_X + 125, y + 0.8);
      pdf.text("Score", COVER_X + 133, y);
      pdf.line(COVER_X + 143, y + 0.8, COVER_X + 166, y + 0.8);
      if (details.totalMarks !== null) pdf.text(`/ ${details.totalMarks}`, COVER_X + 168, y);
      y += 5;
    }
    pdf.setDrawColor(29, 36, 48);
    pdf.setLineWidth(0.3);
    pdf.line(COVER_X, y, COVER_X + COVER_WIDTH, y);
    pdf.setLineWidth(0.2);
    return y + 5;
  };

  // Used when Question 1 is too tall to share page 1: list every question so the page still helps.
  const drawContents = (top: number) => {
    const rowMm = 5.2;
    const lastBaseline = 297 - PDF_BOTTOM_MM - 6;
    let y = top + 2;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(76, 88, 85);
    pdf.text("Contents", COVER_X, y);
    y += 6;
    const capacity = Math.floor((lastBaseline - y) / rowMm) + 1;
    const shown = questions.length > capacity ? capacity - 1 : questions.length;
    for (const [index, question] of questions.slice(0, shown).entries()) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(29, 36, 48);
      pdf.text(String(index + 1), COVER_X, y);
      pdf.setFont("helvetica", "normal");
      const topic = question.primaryTopic ? formatQuestionTopic(question.bankSlug, question.primaryTopic) : "";
      if (topic) pdf.text(pdf.splitTextToSize(topic, 72)[0], COVER_X + 9, y);
      pdf.setFontSize(7);
      pdf.setTextColor(107, 118, 114);
      pdf.text(pdfSourceLabel(question), COVER_X + 84, y);
      if (Number.isInteger(question.marks)) pdf.text(`${question.marks} ${question.marks === 1 ? "mark" : "marks"}`, COVER_X + COVER_WIDTH, y, { align: "right" });
      y += rowMm;
    }
    if (shown < questions.length) {
      pdf.setFontSize(7);
      pdf.setTextColor(107, 118, 114);
      pdf.text(`+ ${questions.length - shown} more`, COVER_X + 9, y);
    }
  };

  let coverBottom = 0;
  if (cover && summary) {
    addPage();
    coverBottom = await drawTitleBlock(cover.title, summary);
    nextImageY = coverBottom;
  }

  const positions = new Map(questions.map((question, index) => [question, index + 1]));
  let completed = 0;
  const jobs = orderPdfJobs(questions, content, answerPlacement);
  const stimulusSkips = sharedStimulusSkips(jobs);
  const images = createPdfImageQueue({ requests: pdfImageRequests(jobs, stimulusSkips), load: loadPdfImage, canRetry: canRetryPdfImage, isCurrent });
  const printJob = async ({ question, kind }: PdfJob<PdfExportQuestion>) => {
    if (!(kind === "answer" && question.mcqAnswer)) flushMcqKey();
    if (content === "both" && answerPlacement === "all-answers-last" && kind === "answer" && currentSection !== "Answers") {
      currentSection = "Answers";
      startAnswerPage = true;
    }
    const position = positions.get(question)!;
    // With answers after each question, every answer starts a new page, so it never sits in view of its own question.
    // The next question follows on that page: its own answer is again a page turn away.
    if (content === "both" && answerPlacement === "after-each-question" && kind === "answer") startAnswerPage = true;
    const label: PdfLabel = { heading: kind === "question" ? `Question ${position}` : `Question ${position} · Mark scheme`, source: pdfSourceLabel(question) };
    if (kind === "question") {
      if (!question.questionImages.length) throw new Error(`Question image is missing for ${question.id}`);
      const skipped = skippedStimulusImages(question, stimulusSkips);
      let firstRendered = true;
      for (const [index, source] of question.questionImages.entries()) {
        if (index < skipped) continue;
        const startsQuestion = firstRendered;
        firstRendered = false;
        if (question.bankSlug === "igcse-additional" && question.questionPrintSizesPt?.[index] &&
          question.questionPrintSegments?.[index] && question.questionRasterSizesPx?.[index]) {
          await verify0606PdfMetadata(question, "question", index);
        }
        await addImagePage(question.bankSlug, question.id, "question", index, source, label, question.marks, question.calculator ?? null,
          question.questionPrintSizesPt?.[index], question.questionPrintSegments?.[index], question.questionRasterSizesPx?.[index], startsQuestion,
          question.multipleChoice ? "blank-and-footer" : "off");
      }
    } else if (question.mcqAnswer) {
      if (content === "both" && answerPlacement === "after-each-question") placeMcqAnswer(question.mcqAnswer, { ...label, heading: `Q${position}` });
      else pendingKey.push({ position, answer: question.mcqAnswer });
    } else {
      if (question.markschemeImages.length) {
        for (const [index, source] of question.markschemeImages.entries()) {
          if (question.bankSlug === "igcse-additional" && question.markschemePrintSizesPt?.[index] &&
            question.markschemePrintSegments?.[index] && question.markschemeRasterSizesPx?.[index]) {
            await verify0606PdfMetadata(question, "answer", index);
          }
          await addImagePage(question.bankSlug, question.id, "answer", index, source, label, question.marks, null,
            question.markschemePrintSizesPt?.[index], question.markschemePrintSegments?.[index], question.markschemeRasterSizesPx?.[index],
            index === 0, "blank");
        }
      } else if (question.solution) {
        if (question.bankSlug === "igcse-additional") {
          throw new Error(`Official answer image is missing for ${question.id}`);
        }
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        const solutionPages = paginatePdfText(pdf.splitTextToSize(question.solution, 182));
        drewContent = solutionPages.length > 0 || drewContent;
        for (const [solutionPage, lines] of solutionPages.entries()) {
          addPage();
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(12);
          pdf.setTextColor(21, 52, 48);
          pdf.text(`${label.heading}${solutionPage > 0 ? " (continued)" : ""}`, 14, 24);
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(10);
          pdf.setTextColor(35, 45, 43);
          pdf.text(lines, 14, 34, { lineHeightFactor: 1.25 });
          nextImageY = 284;
        }
      }
    }
    if (kind === "answer" || content === "questions") onProgress?.(++completed, total);
  };
  try { for (const job of jobs) await printJob(job); }
  finally { images.close(); }

  flushMcqKey();
  if (pages === 0 || !drewContent) throw new Error("There is nothing to export");
  if (cover && !firstPageUsed) {
    pdf.setPage(1);
    drawContents(coverBottom);
  }
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    const spec = pageSpecs[page - 1];
    const right = spec.width - 8;
    const footerLine = spec.height - 12;
    const footerTextY = spec.height - 7;
    if (spec.headerMode === "compact") {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(21, 52, 48);
      pdf.text(`PastPaperPrep / ${spec.section}`, 8, 6);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(42, 74, 145);
      pdf.textWithLink("pastpaperprep.com", right, 6, { align: "right", url: PDF_SITE_URL });
      pdf.setDrawColor(190, 204, 200);
      pdf.line(8, 8, right, 8);
    } else {
      pdf.addImage(brandMark.data, "PNG", 8, 7.5, 10, 10);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(21, 52, 48);
      pdf.text("PastPaperPrep", 22, 14.3);
      pdf.text(spec.section, 65, 14.3);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(42, 74, 145);
      pdf.textWithLink("pastpaperprep.com", right, 14.3, { align: "right", url: PDF_SITE_URL });
      pdf.setDrawColor(190, 204, 200);
      pdf.line(8, 19, right, 19);
    }
    pdf.line(8, footerLine, right, footerLine);
    pdf.setFontSize(7);
    pdf.setTextColor(76, 88, 85);
    if (accountMarker) pdf.text(pdfFooterText(accountMarker), 8, footerTextY);
    pdf.text(pdfPageLabel(page, pages), right, footerTextY, { align: "right" });
  }
  pdf.save(cover ? pdfFileName(cover.bankSlug, cover.title) : "pastpaperprep-questions.pdf");
  return { heldRows };
}

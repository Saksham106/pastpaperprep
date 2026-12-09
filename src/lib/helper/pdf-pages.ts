import "server-only";

import { HELPER_MAX_PDF_PAGES, type HelperFile } from "@/lib/helper/files";

/** How long one PDF may take to open before it counts as unreadable. */
export const PDF_READ_MS = 3_000;

/** Shown when the server can't open PDFs at all (pdf.js failed to load). */
export const PDF_UNAVAILABLE = "PDFs can't be opened right now. Attach photos of the pages instead.";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let loading: Promise<PdfJs> | null = null;

/**
 * pdf.js, loaded the first time a message carries a PDF, never with the route: if it can't load, only that PDF is
 * refused and the rest of Pepper keeps working.
 *
 * pdf.js builds a DOMMatrix as it loads (for drawing). Node has none, and pdf.js borrows one from the native
 * @napi-rs/canvas package, which the serverless bundle doesn't carry ("DOMMatrix is not defined" took down every
 * Pepper message on 2026-12-08). Counting pages never draws, so a bare stand-in is enough to let it load.
 */
export function loadPdfJs(): Promise<PdfJs> {
  loading ??= (async () => {
    const scope = globalThis as { DOMMatrix?: unknown; pdfjsWorker?: unknown };
    // It stays for the life of the server instance; nothing else on the server checks for DOMMatrix.
    scope.DOMMatrix ??= class DOMMatrix {
      a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
    };
    // The fake worker runs pdf.js on this thread; importing it here (rather than letting pdf.js load it by path)
    // keeps it in the traced server bundle.
    const [worker, pdfjs] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.worker.mjs"), import("pdfjs-dist/legacy/build/pdf.mjs")]);
    scope.pdfjsWorker ??= worker;
    return pdfjs;
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/**
 * Exact pages, read from the PDF's page tree by the same pdf.js the browser uses to check before upload. Null when the
 * file isn't a readable PDF (broken, password-protected) or takes longer than `timeoutMs` to open. Only the document
 * header and page tree are read: no fonts, images or scripts. The caller bounds the size (HELPER_MAX_FILES_CHARS).
 */
export async function countPdfPages(bytes: Uint8Array, timeoutMs = PDF_READ_MS): Promise<number | null> {
  let getDocument: PdfJs["getDocument"];
  try {
    ({ getDocument } = await loadPdfJs());
  } catch (error) {
    console.error("pdf.js failed to load", error);
    return null;
  }
  // pdf.js takes ownership of (detaches) the buffer it's given, so it gets a copy.
  const task = getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    disableAutoFetch: true,
    disableStream: true,
    stopAtErrors: true,
    verbosity: 0,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    const document = await Promise.race([task.promise, timeout]);
    return document ? document.numPages : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    void task.destroy().catch(() => undefined);
  }
}

/**
 * The message's PDFs against the page limit, opened one at a time and stopping at the first problem. Null when they're
 * fine; otherwise the reason to show the student.
 */
export async function pdfPagesProblem(files: readonly HelperFile[], timeoutMs = PDF_READ_MS): Promise<string | null> {
  let total = 0;
  const pdfs = files.filter((file) => file.kind === "pdf");
  if (!pdfs.length) return null;
  try {
    await loadPdfJs();
  } catch (error) {
    // Our fault, not the file's: re-saving it wouldn't help.
    console.error("pdf.js failed to load", error);
    return PDF_UNAVAILABLE;
  }
  for (const file of pdfs) {
    const pages = await countPdfPages(Buffer.from(file.data, "base64"), timeoutMs);
    if (pages === null) return `"${file.name}" couldn't be read. Try saving it as a PDF again, or attach photos of the pages.`;
    total += pages;
    if (total > HELPER_MAX_PDF_PAGES) {
      return pdfs.length > 1
        ? `Those PDFs have more than ${HELPER_MAX_PDF_PAGES} pages together. Pepper reads up to ${HELPER_MAX_PDF_PAGES} per message.`
        : `"${file.name}" has ${pages} pages. Pepper reads up to ${HELPER_MAX_PDF_PAGES} per message, so attach the pages you need.`;
    }
  }
  return null;
}

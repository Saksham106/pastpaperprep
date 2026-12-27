// Browser side of the study helper: photo resizing and request errors. The stream itself is site-events.ts.
import type { HelperCredits } from "@/lib/helper/credits";
import { HELPER_IMAGE_MAX_EDGE } from "@/lib/helper/config";
import { cleanFileName, HELPER_MAX_FILES, HELPER_MAX_FILES_CHARS, HELPER_MAX_PDF_PAGES, type HelperFileKind } from "@/lib/helper/files";
import { loadPaperPdfLibrary } from "@/lib/paper-pdf-library";
import { PDFJS_WORKER_URL } from "@/lib/pdfjs-assets";

export class HelperRequestError extends Error {
  /**
   * On a 429, the balance the server reported, so the panel can say when credits come back. `signIn`: a signed-out
   * visitor who has to sign in to go on (used up, or guest messages unavailable).
   */
  constructor(message: string, readonly status: number, readonly credits: HelperCredits | null = null, readonly signIn = false) {
    super(message);
  }
}

/** Downscales a photo to a JPEG data URL (longest edge HELPER_IMAGE_MAX_EDGE), so uploads stay small on mobile data. */
export async function photoToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new HelperRequestError("Choose a photo (JPEG, PNG or HEIC).", 400);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new HelperRequestError("That photo couldn't be read. Try another one.", 400);
  const scale = Math.min(1, HELPER_IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new HelperRequestError("That photo couldn't be read. Try another one.", 400);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

/** A file waiting in the composer: its name, kind and data URL (photos already shrunk), plus PDF pages. */
export type PendingFile = { name: string; kind: HelperFileKind; dataUrl: string; pages?: number };

const read = <T extends string | ArrayBuffer>(file: File, as: "dataUrl" | "buffer") => new Promise<T>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => (reader.result !== null ? resolve(reader.result as T) : reject(new Error("unreadable")));
  reader.onerror = () => reject(new Error("unreadable"));
  if (as === "dataUrl") reader.readAsDataURL(file);
  else reader.readAsArrayBuffer(file);
});
const readDataUrl = (file: File) => read<string>(file, "dataUrl");

/** Exact pages, read with the PDF viewer the site already ships; null when the file isn't a readable PDF. */
async function pdfPages(file: File): Promise<number | null> {
  try {
    const pdfjs = await loadPaperPdfLibrary();
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    const task = pdfjs.getDocument({ data: new Uint8Array(await read<ArrayBuffer>(file, "buffer")) });
    const document = await task.promise;
    const pages = document.numPages;
    await task.destroy();
    return pages;
  } catch {
    return null;
  }
}

const charsOf = (files: readonly PendingFile[]) => files.reduce((sum, file) => sum + file.dataUrl.length, 0);
const pagesOf = (files: readonly PendingFile[]) => files.reduce((sum, file) => sum + (file.pages ?? 0), 0);

/**
 * Reads files the student picked, dropped or pasted, and adds them to what's already waiting. Photos are shrunk like
 * the marking photo; PDFs go as they are. Throws a HelperRequestError with a plain reason when one can't be added.
 */
export async function addPendingFiles(existing: readonly PendingFile[], picked: readonly File[]): Promise<PendingFile[]> {
  const files = [...existing];
  for (const file of picked) {
    if (files.length >= HELPER_MAX_FILES) throw new HelperRequestError(`You can attach up to ${HELPER_MAX_FILES} files to one message.`, 400);
    const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!pdf && !file.type.startsWith("image/")) throw new HelperRequestError("Attach photos or PDFs.", 400);
    let next: PendingFile;
    if (pdf) {
      // The server takes about 3 MB of files per message: a whole past paper fits.
      if (file.size * 4 / 3 > HELPER_MAX_FILES_CHARS) throw new HelperRequestError(`"${cleanFileName(file.name, "pdf")}" is too big. Attach a PDF under 3 MB.`, 400);
      const pages = await pdfPages(file);
      if (pages === null) throw new HelperRequestError(`"${cleanFileName(file.name, "pdf")}" couldn't be read. Try another PDF.`, 400);
      if (pagesOf(files) + pages > HELPER_MAX_PDF_PAGES) throw new HelperRequestError(`PDFs can have up to ${HELPER_MAX_PDF_PAGES} pages in total per message. Split it, or attach the pages you need.`, 400);
      next = { name: cleanFileName(file.name, "pdf"), kind: "pdf", dataUrl: (await readDataUrl(file)).replace(/^data:[^;,]*;/, "data:application/pdf;"), pages };
    } else {
      next = { name: cleanFileName(file.name || "photo.jpg", "image"), kind: "image", dataUrl: await photoToDataUrl(file) };
    }
    if (charsOf(files) + next.dataUrl.length > HELPER_MAX_FILES_CHARS) throw new HelperRequestError("Those files are too big together. Send fewer, or smaller ones.", 400);
    files.push(next);
  }
  return files;
}

// Files a signed-in student attaches to a message (the + button, drag and drop, paste): photos and PDFs, in any chat.
// Shared by the browser (limits and labels) and the server (which checks everything again).

/** Most files on one message. */
export const HELPER_MAX_FILES = 3;
/**
 * Data-URL characters across one message's files (about 3 MB of file). Vercel takes request bodies up to 4.5 MB, and the
 * conversation's text rides along, so this leaves room.
 */
export const HELPER_MAX_FILES_CHARS = 4_000_000;
/** Pages across one message's PDFs: a whole past paper fits, a textbook doesn't. */
export const HELPER_MAX_PDF_PAGES = 30;
/** Longest file name kept (shown on the chip and told to Pepper). */
export const HELPER_MAX_FILE_NAME = 80;

export type HelperFileKind = "image" | "pdf";
/** A file as the server passes it to the model. */
export type HelperFile =
  | { kind: "image"; name: string; mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string }
  | { kind: "pdf"; name: string; mediaType: "application/pdf"; data: string };

/** What earlier turns keep of their files: names only (the files themselves are sent once). */
export type HelperFileNote = { kind: HelperFileKind; name: string };

/** A file name safe to show and to tell Pepper: no paths or control characters, trimmed to a sensible length. */
export function cleanFileName(name: unknown, kind: HelperFileKind): string {
  const base = typeof name === "string" ? name.split(/[\\/]/).pop() ?? "" : "";
  const clean = base.replace(/[\u0000-\u001f\u007f<>[\]`*_|]/g, " ").replace(/\s+/g, " ").trim().slice(0, HELPER_MAX_FILE_NAME);
  return clean || (kind === "pdf" ? "document.pdf" : "photo.jpg");
}

/** Added to an earlier student turn that carried files: files are sent only with their own message. */
export function helperFilesNote(files: readonly HelperFileNote[]): string {
  const names = files.map((file) => file.kind === "pdf" ? `the PDF "${file.name}"` : `a photo ("${file.name}")`);
  return `[I attached ${names.join(", ")} with this message.]`;
}

/**
 * Best-effort page count read from the PDF's bytes: each page object is marked "/Type /Page". PDFs that pack their
 * objects into compressed streams hide the marker and count as 0; the size cap and the model's own page limit bound
 * those. The browser counts exactly before upload.
 */
export function roughPdfPages(bytes: Uint8Array): number {
  let text = "";
  for (let index = 0; index < bytes.length; index += 1) text += String.fromCharCode(bytes[index]);
  return text.match(/\/Type\s*\/Page(?![A-Za-z])/g)?.length ?? 0;
}

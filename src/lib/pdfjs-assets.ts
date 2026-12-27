/**
 * Where the browser loads PDF.js from. next.config.ts serves these two URLs as immutable for a year, so the folder name
 * is a hash of both files (first 16 hex digits of the sha256 of pdf.min.mjs followed by pdf.worker.min.mjs). When the
 * files change, rename the folder in public/pdfjs and update this hash; paper-pdf-library.test.ts checks that they match.
 */
export const PDFJS_ASSETS_HASH = "07e11e72d907cb69";
export const PDFJS_LIBRARY_URL = `/pdfjs/${PDFJS_ASSETS_HASH}/pdf.min.mjs`;
export const PDFJS_WORKER_URL = `/pdfjs/${PDFJS_ASSETS_HASH}/pdf.worker.min.mjs`;

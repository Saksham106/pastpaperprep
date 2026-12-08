// pdf.js ships no types for its worker entry; the server only hands the module to pdf.js (see lib/helper/pdf-pages.ts).
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { HELPER_MAX_PDF_PAGES, type HelperFile } from "@/lib/helper/files";
import { countPdfPages, pdfPagesProblem } from "@/lib/helper/pdf-pages";
import { blankPdf } from "../../../test/pdf-fixture";

const file = (bytes: Buffer, name = "notes.pdf"): HelperFile => ({ kind: "pdf", name, mediaType: "application/pdf", data: bytes.toString("base64") });

describe("PDF pages on the server", () => {
  // 2026-12-08: a top-level pdf.js import crashed /api/helper on Vercel ("DOMMatrix is not defined"), so every
  // Pepper message failed. pdf.js must load only when a message has a PDF, and must not need a real DOMMatrix.
  it("never loads pdf.js with the route", () => {
    for (const path of ["src/lib/helper/pdf-pages.ts", "src/app/api/helper/route.ts"]) {
      expect(readFileSync(path, "utf8")).not.toMatch(/^import[^;]*["']pdfjs-dist/m);
    }
  });

  it("loads pdf.js without a real DOMMatrix (none on the server)", async () => {
    expect(await countPdfPages(blankPdf(2))).toBe(2);
    expect(typeof (globalThis as { DOMMatrix?: unknown }).DOMMatrix).toBe("function");
  });

  it("counts the real page tree, not page-like text inside the pages", async () => {
    expect(await countPdfPages(blankPdf(3))).toBe(3);
    expect(await countPdfPages(blankPdf(1, "/Type /Page ".repeat(40)))).toBe(1);
  });

  it("treats a broken file as unreadable", async () => {
    expect(await countPdfPages(Buffer.from("%PDF-1.7\nnot really a pdf"))).toBeNull();
  });

  it("says which limit a message broke", async () => {
    expect(await pdfPagesProblem([file(blankPdf(HELPER_MAX_PDF_PAGES))])).toBeNull();
    expect(await pdfPagesProblem([file(blankPdf(HELPER_MAX_PDF_PAGES + 1), "book.pdf")])).toBe(`"book.pdf" has ${HELPER_MAX_PDF_PAGES + 1} pages. Pepper reads up to ${HELPER_MAX_PDF_PAGES} per message, so attach the pages you need.`);
    expect(await pdfPagesProblem([file(blankPdf(20)), file(blankPdf(20))])).toContain("more than 30 pages together");
    expect(await pdfPagesProblem([file(Buffer.from("%PDF-1.7\nbroken"), "scan.pdf")])).toContain('"scan.pdf" couldn\'t be read');
  });

  it("leaves photos alone", async () => {
    expect(await pdfPagesProblem([{ kind: "image", name: "a.jpg", mediaType: "image/jpeg", data: "AAAA" }])).toBeNull();
  });
});

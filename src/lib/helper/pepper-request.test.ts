import { describe, expect, it } from "vitest";

import { HELPER_MAX_FILES_CHARS, HELPER_MAX_PDF_PAGES } from "@/lib/helper/files";
import { parsePepperRequest } from "@/lib/helper/pepper-request";

const body = { page: "/banks/igcse", messages: [{ role: "user", text: "Help" }] };

describe("parsePepperRequest analytics id", () => {
  it("keeps a well-formed browser analytics id and drops anything else", () => {
    expect(parsePepperRequest({ ...body, analyticsId: "0192f6a4-1c2b-7d3e-8f40-123456789abc" })?.analyticsId).toBe("0192f6a4-1c2b-7d3e-8f40-123456789abc");
    for (const bad of ["account:u1", "student@example.com", "0192f6a4", 42, null]) {
      const parsed = parsePepperRequest({ ...body, analyticsId: bad });
      expect(parsed, String(bad)).not.toBeNull();
      expect(parsed).not.toHaveProperty("analyticsId");
    }
  });
});

describe("parsePepperRequest on-screen questions", () => {
  it("keeps valid, unique ids up to the cap, only when no question is attached", () => {
    const ids = ["q1", "q1", "bad id", 7, ...Array.from({ length: 10 }, (_, index) => `q${index + 2}`)];
    expect(parsePepperRequest({ ...body, visible: ids })?.visible).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"]);
    expect(parsePepperRequest({ ...body, visible: ["q1"], question: { bank: "igcse", questionId: "q9" } })).not.toHaveProperty("visible");
    expect(parsePepperRequest({ ...body, visible: "q1" })).not.toHaveProperty("visible");
  });
});

describe("parsePepperRequest files", () => {
  const pdf = (pages: number) => `data:application/pdf;base64,${Buffer.from(`%PDF-1.7\n1 0 obj << /Type /Pages /Count ${pages} >>\n${"<< /Type /Page >>\n".repeat(pages)}`).toString("base64")}`;
  const photo = "data:image/jpeg;base64,/9j/4AAQ";

  it("takes photos and PDFs in any chat, with or without words", () => {
    const parsed = parsePepperRequest({ ...body, messages: [{ role: "user", text: "" }], files: [{ name: "C:\\work\\graph.jpg", dataUrl: photo }, { name: "Paper 2.pdf", dataUrl: pdf(12) }] });
    expect(parsed?.files).toEqual([
      { kind: "image", name: "graph.jpg", mediaType: "image/jpeg", data: "/9j/4AAQ" },
      { kind: "pdf", name: "Paper 2.pdf", mediaType: "application/pdf", data: pdf(12).split(",")[1] },
    ]);
  });

  it("refuses too many, too big, fake or mixed-with-marking files rather than trimming them", () => {
    const one = { name: "a.jpg", dataUrl: photo };
    expect(parsePepperRequest({ ...body, files: [one, one, one, one] })).toBeNull();
    expect(parsePepperRequest({ ...body, files: [{ name: "big.jpg", dataUrl: `data:image/jpeg;base64,${"A".repeat(HELPER_MAX_FILES_CHARS)}` }] })).toBeNull();
    // Pages are the route's job (pdf-pages.ts): the parser only checks the file is a PDF at all.
    expect(parsePepperRequest({ ...body, files: [{ name: "long.pdf", dataUrl: pdf(HELPER_MAX_PDF_PAGES + 1) }] })?.files).toHaveLength(1);
    expect(parsePepperRequest({ ...body, files: [{ name: "x.pdf", dataUrl: `data:application/pdf;base64,${Buffer.from("<html>").toString("base64")}` }] })).toBeNull();
    expect(parsePepperRequest({ ...body, files: [{ name: "x.gif", dataUrl: "data:image/gif;base64,R0lG" }] })).toBeNull();
    expect(parsePepperRequest({ ...body, files: [] })).toBeNull();
    expect(parsePepperRequest({ ...body, question: { bank: "igcse", questionId: "q1" }, image: photo, files: [one] })).toBeNull();
  });
});

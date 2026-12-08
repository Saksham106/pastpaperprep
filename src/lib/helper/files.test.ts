import { describe, expect, it } from "vitest";

import { cleanFileName, helperFilesNote } from "@/lib/helper/files";

describe("helper files", () => {
  it("keeps file names short and plain", () => {
    expect(cleanFileName("C:\\Users\\me\\Paper 2 *final*.pdf", "pdf")).toBe("Paper 2 final .pdf");
    expect(cleanFileName("", "image")).toBe("photo.jpg");
    expect(cleanFileName(undefined, "pdf")).toBe("document.pdf");
    expect(cleanFileName("x".repeat(200), "pdf")).toHaveLength(80);
  });

  it("notes earlier files by kind and name", () => {
    expect(helperFilesNote([{ kind: "image", name: "graph.jpg" }, { kind: "pdf", name: "notes.pdf" }])).toBe('[I attached a photo ("graph.jpg"), the PDF "notes.pdf" with this message.]');
  });
});

import { describe, expect, it } from "vitest";

import { parseBlocks, parseInline, safeHref, splitRow } from "@/lib/helper/reply-format";

describe("reply blocks", () => {
  it("draws the moments-of-inertia table a student saw as raw pipes", () => {
    const reply = "## Moments of inertia\n| Object | $I$ |\n|---|---|\n| Point mass | $mr^2$ |\n| Solid disc / cylinder | $\\tfrac12MR^2$ |\n\n- Parallel axis theorem: $I = I_{cm} + Md^2$";
    expect(parseBlocks(reply)).toEqual([
      { kind: "heading", level: 3, text: "Moments of inertia" },
      { kind: "table", align: [null, null], header: ["Object", "$I$"], rows: [["Point mass", "$mr^2$"], ["Solid disc / cylinder", "$\\tfrac12MR^2$"]] },
      { kind: "list", ordered: false, start: 1, items: [{ text: "Parallel axis theorem: $I = I_{cm} + Md^2$", children: [] }] },
    ]);
  });

  it("keeps pipes inside maths in one cell, reads alignment, and pads short rows", () => {
    expect(splitRow("| $|x-2| < 3$ | `a|b` | c \\| d |")).toEqual(["$|x-2| < 3$", "`a|b`", "c \\| d"]);
    const [table] = parseBlocks("| Graph | Gradient | Area |\n|:--|:-:|--:|\n| $\\omega$–$t$ | $\\alpha$ |");
    expect(table).toEqual({ kind: "table", align: ["left", "center", "right"], header: ["Graph", "Gradient", "Area"], rows: [["$\\omega$–$t$", "$\\alpha$", ""]] });
  });

  it("keeps prices in their own cells, and a formula's pipes inside its cell", () => {
    const [table] = parseBlocks("| Plan | Monthly | Yearly |\n|---|---|---|\n| One subject | $5 | $10 |\n| Range | $|x| < 3$ | $4.99|\n");
    expect(table).toEqual({ kind: "table", align: [null, null, null], header: ["Plan", "Monthly", "Yearly"], rows: [["One subject", "\\$5", "\\$10"], ["Range", "$|x| < 3$", "\\$4.99"]] });
  });

  it("shows a table that is still streaming as text until its separator arrives", () => {
    expect(parseBlocks("| Graph | Gradient |")).toEqual([{ kind: "p", text: "| Graph | Gradient |" }]);
  });

  it("nests lists by indentation and keeps a numbered list's start", () => {
    const reply = "3. Convert to revolutions.\n4. Check:\n   - radians, not degrees\n   - divide by $2\\pi$\n5. Done";
    expect(parseBlocks(reply)).toEqual([{
      kind: "list", ordered: true, start: 3, items: [
        { text: "Convert to revolutions.", children: [] },
        { text: "Check:", children: [{ kind: "list", ordered: false, start: 1, items: [{ text: "radians, not degrees", children: [] }, { text: "divide by $2\\pi$", children: [] }] }] },
        { text: "Done", children: [] },
      ],
    }]);
  });

  it("joins a wrapped line to its item, and keeps a list going across a blank line", () => {
    expect(parseBlocks("- first item\n  carries on\n\n- second")).toEqual([
      { kind: "list", ordered: false, start: 1, items: [{ text: "first item carries on", children: [] }, { text: "second", children: [] }] },
    ]);
  });

  it("keeps mark points, display maths, quotes, code and rules", () => {
    expect(parseBlocks("✓ B1 right\n✗ M1 missing\n\n$$\nx^2\n$$\n> Tip: show units\n\n```\nprint(1)\n```\n---")).toEqual([
      { kind: "list", ordered: false, start: 1, items: [{ text: "✓ B1 right", children: [] }, { text: "✗ M1 missing", children: [] }] },
      { kind: "math", text: "x^2" },
      { kind: "quote", blocks: [{ kind: "p", text: "Tip: show units" }] },
      { kind: "code", text: "print(1)" },
      { kind: "hr" },
    ]);
  });

  it("maps # to the panel's heading sizes", () => {
    expect(parseBlocks("# Graphs revision\n### Energy graphs").map((block) => block.kind === "heading" && block.level)).toEqual([2, 4]);
  });
});

describe("inline formatting", () => {
  it("reads bold, italic, code and links, but never inside maths", () => {
    expect(parseInline("**MP1:** use *average* `v`, see [the bank](/banks/igcse) and $a_1 * b_2 = x_{max}$")).toEqual([
      { kind: "strong", children: [{ kind: "text", text: "MP1:" }] },
      { kind: "text", text: " use " },
      { kind: "em", children: [{ kind: "text", text: "average" }] },
      { kind: "text", text: " " },
      { kind: "code", text: "v" },
      { kind: "text", text: ", see " },
      { kind: "link", href: "/banks/igcse", children: [{ kind: "text", text: "the bank" }] },
      { kind: "text", text: " and $a_1 * b_2 = x_{max}$" },
    ]);
  });

  it("leaves snake_case, 2*3*4 and lone stars as text", () => {
    expect(parseInline("use snake_case_names and 2*3*4 or a * b")).toEqual([{ kind: "text", text: "use snake_case_names and 2*3*4 or a * b" }]);
  });

  it("keeps escaped dollars for the maths renderer and an unclosed ** as text while streaming", () => {
    expect(parseInline("costs \\$6 and **half")).toEqual([{ kind: "text", text: "costs \\$6 and **half" }]);
  });

  it("only links to this site, https and mail", () => {
    expect(safeHref("/past-papers")).toBe("/past-papers");
    expect(safeHref("https://www.ibo.org/x")).toBe("https://www.ibo.org/x");
    expect(safeHref("mailto:hello@pastpaperprep.com")).toBe("mailto:hello@pastpaperprep.com");
    for (const bad of ["javascript:alert(1)", "//evil.example", "http://plain.example", "data:text/html,x"]) expect(safeHref(bad), bad).toBeNull();
    expect(parseInline("[click](javascript:alert(1))")).toEqual([{ kind: "text", text: "[click](javascript:alert(1))" }]);
  });
});

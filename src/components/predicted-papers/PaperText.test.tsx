import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { PaperText } from "./PaperText";

// Free papers are checked field by field in render-check.test.tsx.

describe("PaperText", () => {
  test("renders paragraphs, display maths, tables and bold", () => {
    const html = renderToStaticMarkup(<PaperText text={"Solve **both**.\n$$x^2 = 4$$\n| $x$ | 1 |\n|---|---|\n| $y$ | 2 |"} />);
    expect(html).toContain("<strong>");
    expect(html).toContain('class="katex-display"');
    expect(html).toContain('<table class="pp-data-table">');
    expect(html).not.toContain("$");
  });

  test("loads the KaTeX stylesheet (without it every formula shows twice: rendered glyphs and MathML)", () => {
    expect(readFileSync(path.join(process.cwd(), "src/app/predicted-papers/[subject]/[paper]/page.tsx"), "utf8")).toContain('import "katex/dist/katex.min.css";');
  });

  test("a price with a dollar sign renders as text", () => {
    expect(renderToStaticMarkup(<PaperText text="It costs $5 each." />)).toContain("It costs $5 each.");
  });
});

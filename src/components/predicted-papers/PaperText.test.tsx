import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import type { PredictedPaper } from "@/lib/predicted-papers/types";
import { PaperText } from "./PaperText";

const DIR = path.join(process.cwd(), "src/data/predicted-papers");
const freePapers = readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory())
  .flatMap((d) => readdirSync(path.join(DIR, d.name)).filter((f) => f.endsWith(".json")).map((f) => path.join(DIR, d.name, f)));

describe("PaperText", () => {
  test("renders paragraphs, display maths, tables and bold", () => {
    const html = renderToStaticMarkup(<PaperText text={"Solve **both**.\n$$x^2 = 4$$\n| $x$ | 1 |\n|---|---|\n| $y$ | 2 |"} />);
    expect(html).toContain("<strong>");
    expect(html).toContain('class="katex-display"');
    expect(html).toContain('<table class="pp-data-table">');
    expect(html).not.toContain("$");
  });

  test("a price with a dollar sign renders as text", () => {
    expect(renderToStaticMarkup(<PaperText text="It costs $5 each." />)).toContain("It costs $5 each.");
  });

  test.each(freePapers)("every text field of %s renders", (file) => {
    const paper = JSON.parse(readFileSync(file, "utf8")) as PredictedPaper;
    const texts = paper.questions.flatMap((q) => [q.stem, q.workedSolution, ...q.parts.map((p) => p.text), ...q.markScheme.flatMap((r) => [r.answer, r.guidance])]);
    for (const text of texts) {
      const html = renderToStaticMarkup(<PaperText text={text} />);
      expect(html, text).not.toMatch(/\u0000|katex-error/);
      // Raw TeX outside KaTeX's own annotation means a formula was shown as text.
      expect(html.replace(/<annotation[^>]*>[\s\S]*?<\/annotation>/g, ""), text).not.toMatch(/\\(text|frac|times|sqrt|mathrm|div|pi|circ|left|right)\b/);
    }
  });
});

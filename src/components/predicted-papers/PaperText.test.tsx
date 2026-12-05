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

  test("a price with a dollar sign renders as text", () => {
    expect(renderToStaticMarkup(<PaperText text="It costs $5 each." />)).toContain("It costs $5 each.");
  });
});

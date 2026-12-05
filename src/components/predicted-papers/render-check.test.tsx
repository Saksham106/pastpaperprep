import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import type { PredictedPaper } from "@/lib/predicted-papers/types";
import { renderProblems } from "./render-check";

const paperWith = (stem: string) => ({ questions: [{ number: 1, stem, parts: [], markScheme: [], workedSolution: "" }] }) as unknown as PredictedPaper;

const DIR = path.join(process.cwd(), "src/data/predicted-papers");
const freePapers = readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory())
  .flatMap((d) => readdirSync(path.join(DIR, d.name)).filter((f) => f.endsWith(".json")).map((f) => path.join(DIR, d.name, f)));

describe("renderProblems", () => {
  test("clean text, prices and tables pass", async () => {
    expect(await renderProblems(paperWith("It costs $5 each. Solve $5x - c = ax + 3a$.\n| $x$ | 1 |\n|---|---|\n| $y$ | 2 |"))).toEqual([]);
  });

  test("a formula KaTeX cannot parse is reported, never thrown", async () => {
    expect(await renderProblems(paperWith("Find $\\frac{1}{2$."))).toEqual([expect.stringMatching(/^q1 stem: (throws|KaTeX error)/)]);
  });

  test("maths left as text (a stray $) is reported", async () => {
    expect(await renderProblems(paperWith("Total $2x$ and $3y"))).toEqual([expect.stringMatching(/^q1 stem: shows ".*\$3y.*" as text$/)]);
  });

  test.each(freePapers)("%s renders with no problems", async (file) => {
    expect(await renderProblems(JSON.parse(readFileSync(file, "utf8")) as PredictedPaper)).toEqual([]);
  });
});

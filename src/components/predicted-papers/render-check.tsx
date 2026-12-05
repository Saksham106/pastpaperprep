import { renderToStaticMarkup } from "react-dom/server";
import { loadTexRenderer } from "@/components/course-notes/MathHtml";
import type { PredictedPaper } from "@/lib/predicted-papers/types";
import { PaperText } from "./PaperText";

/** Every student-facing text field of a paper: stems, parts, mark-scheme rows and worked solutions. */
export function paperTexts(paper: Pick<PredictedPaper, "questions">): { where: string; text: string }[] {
  return paper.questions.flatMap((q) => [
    { where: `q${q.number} stem`, text: q.stem },
    ...q.parts.map((p) => ({ where: `q${q.number}${p.label} text`, text: p.text })),
    ...q.markScheme.flatMap((r) => [{ where: `q${q.number}${r.part} scheme answer`, text: r.answer }, { where: `q${q.number}${r.part} scheme guidance`, text: r.guidance }]),
    { where: `q${q.number} worked solution`, text: q.workedSolution },
  ]);
}

const RAW_TEX = /\\(text|frac|dfrac|times|sqrt|mathrm|div|pi|circ|left|right|cos|sin|tan|ln|int|angle)\b/;
/** A `$` left in the plain text, other than a price ("$5", "$12.50."), means maths was shown as text ("$2x^2 - 5x"). */
const VISIBLE_DOLLAR = /\$(?!\d[\d,.]*(?![\d,.A-Za-z^_{]))/;

/** The page's text outside rendered maths: KaTeX's own markup (nested spans) removed, tags turned into spaces. */
function plainText(html: string): string {
  let out = "";
  let i = 0;
  while (i < html.length) {
    const start = html.indexOf('<span class="katex', i);
    if (start === -1) { out += html.slice(i); break; }
    out += html.slice(i, start);
    let depth = 0;
    let j = start;
    do {
      const open = html.indexOf("<span", j + 1);
      const close = html.indexOf("</span>", j + 1);
      if (close === -1) { j = html.length; break; }
      if (open !== -1 && open < close) { depth += 1; j = open; } else { depth -= 1; j = close; }
    } while (depth >= 0);
    i = j + "</span>".length;
  }
  return out.replace(/<[^>]+>/g, " ");
}

/**
 * Renders every text field the way the paper page does and lists what would break: a throw (which takes down the
 * whole page), a KaTeX error, raw TeX shown as text, or a leftover `$`. Empty means the paper is safe to serve.
 * Waits for KaTeX first, as the page has it when rendering on the server.
 */
export async function renderProblems(paper: Pick<PredictedPaper, "questions">): Promise<string[]> {
  await loadTexRenderer();
  const problems: string[] = [];
  for (const { where, text } of paperTexts(paper)) {
    let html: string;
    try {
      html = renderToStaticMarkup(<PaperText text={text} />);
    } catch (error) {
      problems.push(`${where}: throws (${error instanceof Error ? error.message.split("\n")[0] : String(error)})`);
      continue;
    }
    if (html.includes("katex-error")) { problems.push(`${where}: KaTeX error`); continue; }
    const visible = plainText(html);
    const raw = RAW_TEX.exec(visible) ?? VISIBLE_DOLLAR.exec(visible);
    if (raw) problems.push(`${where}: shows "${visible.slice(Math.max(0, raw.index - 20), raw.index + 30)}" as text`);
  }
  return problems;
}

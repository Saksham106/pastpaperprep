// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { CORE_GRADES, ibDiplomaResult, type CoreGrade, type IbSubject } from "@/lib/grade-calculator/ib";
import { IB_POINTS_EMBED_SNIPPET, ibPointsEmbedHtml } from "@/lib/grade-calculator/embed-html";

type EmbedResult = { subjectPoints: number; bonus: number; total: number; awarded: boolean; failed: string[] };

type EmbedWindow = Window & { __ibPointsResult: (s: IbSubject[], e: CoreGrade, t: CoreGrade, c: boolean) => EmbedResult };

/** Loads the embed's markup into the test document and runs its inline script, as a browser would. */
function loadEmbed() {
  const html = ibPointsEmbedHtml();
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.head.innerHTML = parsed.head.innerHTML;
  document.body.innerHTML = parsed.body.innerHTML;
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  (0, eval)(script);
  return { window: window as unknown as EmbedWindow };
}

describe("IB points embed", () => {
  it("renders the starting total with no site chrome and a link back", () => {
    const { window } = loadEmbed();
    const doc = window.document;
    expect(doc.getElementById("total")!.textContent).toBe(String(ibDiplomaResult({ subjects: [{ level: "HL", grade: 6 }, { level: "HL", grade: 5 }, { level: "HL", grade: 5 }, { level: "SL", grade: 6 }, { level: "SL", grade: 6 }, { level: "SL", grade: 5 }], ee: "B", tok: "C", cas: true }).total));
    expect(doc.querySelector('meta[name="robots"]')!.getAttribute("content")).toBe("noindex, follow");
    expect(doc.querySelector('footer a')!.getAttribute("href")).toBe("https://pastpaperprep.com/grade-calculator");
    expect(doc.querySelectorAll("script[src], link[rel=stylesheet]")).toHaveLength(0);
  });

  it("applies the same rules as the main calculator", () => {
    const { window } = loadEmbed();
    let seed = 7;
    const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (let run = 0; run < 400; run += 1) {
      const hlCount = 1 + Math.floor(random() * 6);
      const subjects: IbSubject[] = Array.from({ length: 6 }, (_, index) => ({ level: index < hlCount ? "HL" : "SL", grade: 1 + Math.floor(random() * 7) }));
      const ee = CORE_GRADES[Math.floor(random() * 5)], tok = CORE_GRADES[Math.floor(random() * 5)], cas = random() > 0.1;
      const lib = ibDiplomaResult({ subjects, ee, tok, cas });
      const embed = window.__ibPointsResult(subjects, ee, tok, cas);
      expect({ ...embed, failed: undefined }).toEqual({ subjectPoints: lib.subjectPoints, bonus: lib.bonus, total: lib.total, awarded: lib.awarded, failed: undefined });
      expect(embed.failed).toEqual(lib.checks.filter((check) => !check.ok).map((check) => check.label));
    }
  });

  it("gives sites a snippet with a plain link, not just a frame", () => {
    expect(IB_POINTS_EMBED_SNIPPET).toContain('src="https://pastpaperprep.com/embed/ib-points"');
    expect(IB_POINTS_EMBED_SNIPPET).toMatch(/<a href="https:\/\/pastpaperprep\.com\/grade-calculator">/);
  });
});

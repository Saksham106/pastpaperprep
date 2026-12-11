import { describe, expect, it } from "vitest";
import { factCue, factParts, formulaLines, formulaProse, practiseLabel, sheetTex, splitFormula } from "./cheatsheet";

describe("cheat-sheet row helpers", () => {
  it("says question for one and questions otherwise on the Practise link", () => {
    expect(practiseLabel("5.3", 1)).toBe("Practise 5.3 · 1 question →");
    expect(practiseLabel("5.3", 12)).toBe("Practise 5.3 · 12 questions →");
  });

  it("splits a fact into one part per 'Term: meaning' sentence", () => {
    expect(factParts("Element: one kind of atom. Compound: elements bonded in a fixed ratio.")).toEqual([
      { lead: "Element", text: "one kind of atom." },
      { lead: "Compound", text: "elements bonded in a fixed ratio." },
    ]);
  });

  it("never splits inside maths or links, and leaves a fact without a lead whole", () => {
    expect(factParts("Ratio is $a: b$. Scale it up.")).toEqual([{ text: "Ratio is $a: b$. Scale it up." }]);
    expect(factParts("Gradient: see $m = 2$. Then [[x|Intercept: c]] matters.")).toEqual([{ lead: "Gradient", text: "see $m = 2$. Then [[x|Intercept: c]] matters." }]);
  });

  it("keeps the first words of a longer fact as the Test me cue", () => {
    expect(factCue("The ALU does arithmetic and logic for the CPU.")).toEqual({ cue: "The ALU does arithmetic", rest: "and logic for the CPU." });
    expect(factCue("Too short to hide.")).toBeNull();
    expect(factCue("Use $x^2$ for the area of a square.")).toBeNull();
  });

  it("splits a formula at its one top-level equals sign, word formulas and brackets included", () => {
    expect(splitFormula("\\Delta=b^2-4ac")).toEqual({ lhs: "\\Delta", rhs: "b^2-4ac" });
    expect(splitFormula("\\text{speed} = \\frac{\\text{distance}}{\\text{time}}")).toEqual({ lhs: "\\text{speed}", rhs: "\\frac{\\text{distance}}{\\text{time}}" });
    expect(splitFormula("V = P\\left(1 + \\frac{r}{100}\\right)^{n}")).toEqual({ lhs: "V", rhs: "P\\left(1 + \\frac{r}{100}\\right)^{n}" });
    expect(splitFormula("f\\left(x = 1\\right) = 2")).toEqual({ lhs: "f\\left(x = 1\\right)", rhs: "2" });
    // \leftarrow and \rightarrow are arrows, not brackets.
    expect(splitFormula("a \\leftarrow b = c")).toEqual({ lhs: "a \\leftarrow b", rhs: "c" });
    expect(splitFormula("\\frac{a=b}{c}")).toBeNull();
    expect(splitFormula("a=b=c")).toBeNull();
    expect(splitFormula("\\ce{2H2 + O2 -> 2H2O}")).toBeNull();
    expect(splitFormula("\\begin{array}{l} a = b \\end{array}")).toBeNull();
  });

  it("uses display style unless the formula spells out long words", () => {
    expect(sheetTex("A=\\pi r^2")).toBe("\\displaystyle A=\\pi r^2");
    const wordy = "A_\\text{r} = \\frac{\\sum (\\text{relative isotopic mass} \\times \\text{percentage abundance})}{100}";
    expect(sheetTex(wordy)).toBe(wordy);
  });
});

describe("formulas that must wrap in a column or on paper", () => {
  it("turns a wordy formula into text with inline maths, clause by clause", () => {
    expect(formulaProse("y = \\frac{ax + b}{cx^{2} + dx + e}: \\quad \\text{cancel common factors, then vertical asymptotes where the simplified bottom is } 0, \\quad \\text{horizontal asymptote } y = 0")).toBe(
      "$y = \\frac{ax + b}{cx^{2} + dx + e}$: cancel common factors, then vertical asymptotes where the simplified bottom is $0$, horizontal asymptote $y = 0$",
    );
    expect(formulaProse("\\text{compound interest: value} = P\\left(1 + \\frac{r}{100}\\right)^{n} \\quad (P \\text{ invested, } r\\% \\text{ per year, } n \\text{ years})")).toBe(
      "compound interest: value $= P\\left(1 + \\frac{r}{100}\\right)^{n}$ ($P$ invested, $r\\%$ per year, $n$ years)",
    );
    // A short note after \quad would push an equation wide too.
    expect(formulaProse("\\ce{2M(s) + 2H2O(l) -> 2MOH(aq) + H2(g)} \\quad \\text{(M is a group 1 metal)}")).toBe("$\\ce{2M(s) + 2H2O(l) -> 2MOH(aq) + H2(g)}$ (M is a group 1 metal)");
  });

  it("keeps subscripted words, word fractions, tables and short formulas as maths", () => {
    expect(formulaProse("\\text{Marshall–Lerner condition: } \\lvert \\text{PED}_{X} \\rvert + \\lvert \\text{PED}_{M} \\rvert > 1")).toBe(
      "Marshall–Lerner condition: $\\lvert \\text{PED}_{X} \\rvert + \\lvert \\text{PED}_{M} \\rvert > 1$",
    );
    expect(formulaProse("\\overline{E}_\\text{k} = \\frac{3}{2}k_\\text{B}T \\quad \\text{(mean random kinetic energy per particle)}")).toBe(
      "$\\overline{E}_\\text{k} = \\frac{3}{2}k_\\text{B}T$ (mean random kinetic energy per particle)",
    );
    expect(formulaProse("\\frac{\\text{absolute uncertainty in the reading}}{\\text{measured value}}")).toBeNull();
    expect(formulaProse("\\begin{array}{ll} \\text{at most } k & \\mathrm{P}(X \\le k) \\end{array}")).toBeNull();
    expect(formulaProse("A = \\pi r^2")).toBeNull();
    // Words in an optional argument belong to the arrow: pulling them out would leave "\xrightarrow[" (IGCSE Biology 6.1.1).
    expect(
      formulaProse("\\text{photosynthesis: }\\; \\text{carbon dioxide} + \\text{water} \\xrightarrow[\\text{chlorophyll}]{\\text{light}} \\text{glucose} + \\text{oxygen}"),
    ).toBeNull();
  });

  it("splits a gathered block into lines, joining only a legend sentence wrapped by hand", () => {
    expect(formulaLines("\\begin{gathered}\\text{GDP} = C + I \\\\ C\\text{: consumption; } I\\text{: investment, by firms on} \\\\ \\text{capital goods}\\end{gathered}")).toEqual([
      "\\text{GDP} = C + I",
      "C\\text{: consumption; } I\\text{: investment, by firms on} \\ \\text{capital goods}",
    ]);
    // A new statement after an equation stays its own line.
    expect(formulaLines("\\begin{gathered}\\text{GNI} = \\text{GDP} + \\text{net income} \\\\ \\text{net income} = \\text{earned abroad}\\end{gathered}")).toEqual([
      "\\text{GNI} = \\text{GDP} + \\text{net income}",
      "\\text{net income} = \\text{earned abroad}",
    ]);
    expect(formulaLines("\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}")).toBeNull();
    expect(formulaLines("a = b")).toBeNull();
  });
});

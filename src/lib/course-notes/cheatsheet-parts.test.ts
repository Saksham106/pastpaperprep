import { describe, expect, it } from "vitest";
import { factCue, factParts, sheetTex, splitFormula } from "./cheatsheet";

describe("cheat-sheet row helpers", () => {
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

  it("splits a formula at its one top-level equals sign", () => {
    expect(splitFormula("\\Delta=b^2-4ac")).toEqual({ lhs: "\\Delta", rhs: "b^2-4ac" });
    expect(splitFormula("\\frac{a=b}{c}")).toBeNull();
    expect(splitFormula("a=b=c")).toBeNull();
    expect(splitFormula("n = \\frac{m}{M}\\text{ mol}")).toBeNull();
    expect(splitFormula("\\ce{2H2 + O2 -> 2H2O}")).toBeNull();
  });

  it("uses display style unless the formula spells out long words", () => {
    expect(sheetTex("A=\\pi r^2")).toBe("\\displaystyle A=\\pi r^2");
    const wordy = "A_\\text{r} = \\frac{\\sum (\\text{relative isotopic mass} \\times \\text{percentage abundance})}{100}";
    expect(sheetTex(wordy)).toBe(wordy);
  });
});

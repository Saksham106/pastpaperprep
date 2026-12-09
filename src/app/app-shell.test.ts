import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/app-shell.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The body of the first block whose prelude starts with `prelude`, matching braces. */
function block(text: string, prelude: string): string {
  const at = text.indexOf(prelude);
  if (at < 0) return "";
  const open = text.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}" && --depth === 0) return text.slice(open + 1, i);
  }
  return "";
}

describe("app shell on iPad", () => {
  // iOS 26 WebKit misplaces fixed elements' tap areas after the toolbar changes, so nav taps hit the neighbour.
  const ios = block(block(css, "@supports (-webkit-touch-callout: none)"), "@media (min-width: 768px)");

  it("keeps the sidebar in the page flow on iOS instead of fixed", () => {
    expect(ios).toMatch(/\.app-sidebar\s*\{[^}]*position:\s*absolute/);
  });

  it("anchors the account menu to its button, not the viewport", () => {
    expect(ios).toMatch(/\.app-account-menu\s*\{[^}]*position:\s*absolute/);
  });

  it("does not clip the account menu on the collapsed rail, and the nav still scrolls", () => {
    expect(ios).toMatch(/\.app-sidebar\[data-rail\]\s*\{[^}]*overflow:\s*visible/);
    expect(ios).toMatch(/\.app-sidebar \.app-nav\s*\{[^}]*overflow-y:\s*auto/);
  });

  it("leaves the sidebar fixed everywhere else", () => {
    expect(css).toMatch(/\.site-frame\[data-app\] \.app-sidebar \{\s*position: fixed;/);
  });
});

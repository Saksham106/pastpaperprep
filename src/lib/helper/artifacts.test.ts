import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  ARTIFACT_FAILED, ARTIFACT_LIGHT_THEME, ARTIFACT_MAX_HEIGHT, ARTIFACT_MIN_HEIGHT, artifactDocument, artifactHeight, checkArtifact,
  artifactThemeMessage, HELPER_ARTIFACT_LIMITS, helperArtifactsNote, MERMAID_MAX_SVG, MERMAID_SCRIPT, mermaidConfig, mermaidRendererDocument, parseArtifact,
  parseRendered, type HelperArtifact,
} from "@/lib/helper/artifacts";

const SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 10 10\"><circle cx=\"5\" cy=\"5\" r=\"4\" fill=\"var(--accent)\"/></svg>";
const options = { origin: "https://pastpaperprep.com", token: "abc123" };
const policyOf = (document: string) => document.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? "";

describe("checking a visual", () => {
  it("accepts the three kinds and tidies the title", () => {
    expect(checkArtifact({ kind: "svg", title: "  A   circle ", content: ` ${SVG} ` })).toEqual({ artifact: { kind: "svg", title: "A circle", content: SVG } });
    expect(parseArtifact({ kind: "mermaid", title: "Flow", content: "flowchart TD\n A --> B" })).toMatchObject({ kind: "mermaid" });
    expect(parseArtifact({ kind: "html", title: "Slider", content: "<input type=range>" })).toMatchObject({ kind: "html" });
  });

  it("refuses other kinds, empty parts, oversize content and broken SVG", () => {
    expect(checkArtifact({ kind: "png", title: "x", content: "y" })).toHaveProperty("error");
    expect(checkArtifact({ kind: "svg", title: "", content: SVG })).toHaveProperty("error");
    expect(checkArtifact({ kind: "html", title: "x", content: "   " })).toHaveProperty("error");
    expect(checkArtifact({ kind: "mermaid", title: "x", content: "a".repeat(HELPER_ARTIFACT_LIMITS.mermaid + 1) })).toMatchObject({ error: expect.stringContaining("too long") });
    expect(checkArtifact({ kind: "svg", title: "x", content: "<div>not svg</div>" })).toHaveProperty("error");
    expect(checkArtifact({ kind: "svg", title: "x", content: "<svg viewBox=\"0 0 1 1\">" })).toHaveProperty("error");
    expect(checkArtifact({ kind: "html", title: "x", content: "<meta http-equiv=\"refresh\" content=\"0;url=https://example.com\">" })).toHaveProperty("error");
    expect(parseArtifact(null)).toBeNull();
    expect(parseArtifact(["svg"])).toBeNull();
  });

  it("tells later messages what was shown, by title only", () => {
    expect(helperArtifactsNote([{ kind: "svg", title: "y = x²" }, { kind: "mermaid", title: "Photosynthesis" }]))
      .toBe("[Showed a svg visual \"y = x²\", a mermaid visual \"Photosynthesis\"]");
  });
});

describe("the sandboxed frame's page", () => {
  it("lets an HTML visual run its own scripts but blocks every network request", () => {
    const document = artifactDocument({ kind: "html", title: "Slider", content: "<input id=k type=range><script>k.oninput=()=>{}</script>" }, options);
    const policy = policyOf(document);
    expect(policy).toContain("script-src 'unsafe-inline'");
    for (const rule of ["default-src 'none'", "connect-src 'none'", "img-src data: blob:", "form-action 'none'", "frame-src 'none'", "base-uri 'none'"]) expect(policy).toContain(rule);
    expect(policy).not.toMatch(/https?:/);
    expect(document).toContain("<script>k.oninput");
  });

  it("runs no script of an SVG's own: only ours, by nonce", () => {
    const document = artifactDocument({ kind: "svg", title: "x", content: "<svg viewBox=\"0 0 1 1\"><script>alert(1)</script></svg>" }, options);
    expect(policyOf(document)).toContain("script-src 'nonce-abc123'");
    expect(policyOf(document)).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(document).toContain("<script nonce=\"abc123\">");
    expect(document).toContain("<div class=\"pp-svg\"><svg");
  });

  it("shows a drawn Mermaid diagram as plain SVG, and says so when it didn't draw", () => {
    const artifact: HelperArtifact = { kind: "mermaid", title: "Flow", content: "flowchart TD\n A --> B" };
    expect(artifactDocument(artifact, { ...options, svg: SVG })).toContain(`<div class="pp-svg">${SVG}</div>`);
    const failed = artifactDocument(artifact, { ...options, svg: null });
    expect(failed).toContain(ARTIFACT_FAILED);
    expect(failed).not.toContain("flowchart TD");
    expect(policyOf(failed)).toContain("'nonce-abc123'");
  });

  it("sends its height only to the site, under its token", () => {
    const document = artifactDocument({ kind: "svg", title: "x", content: SVG }, options);
    expect(document).toContain("o=\"https://pastpaperprep.com\"");
    expect(document).toContain("t=\"abc123\"");
  });

  it("uses the site's colours, and falls back when a value could break out of the stylesheet", () => {
    const dark = artifactDocument({ kind: "svg", title: "x", content: SVG }, { ...options, theme: { ...ARTIFACT_LIGHT_THEME, dark: true, ink: "#f0efe9", accent: "red;}</style><script>alert(1)</script>" } });
    expect(dark).toContain("color-scheme:dark");
    expect(dark).toContain("--ink:#f0efe9");
    expect(dark).toContain("--accent:#7da2ff");
    expect(dark).not.toContain("alert(1)");
    expect(mermaidConfig()).toMatchObject({ securityLevel: "strict", startOnLoad: false });
  });
});

describe("height messages", () => {
  it("takes only messages with the frame's token, clamped to sensible bounds", () => {
    expect(artifactHeight({ pepperArtifact: "abc", height: 301.2 }, "abc")).toBe(302);
    expect(artifactHeight({ pepperArtifact: "abc", height: 5 }, "abc")).toBe(ARTIFACT_MIN_HEIGHT);
    expect(artifactHeight({ pepperArtifact: "abc", height: 99_999 }, "abc")).toBe(ARTIFACT_MAX_HEIGHT);
    expect(artifactHeight({ pepperArtifact: "other", height: 300 }, "abc")).toBeNull();
    expect(artifactHeight({ pepperArtifact: "abc", height: Number.NaN }, "abc")).toBeNull();
    expect(artifactHeight("300", "abc")).toBeNull();
  });
});

describe("theme changes", () => {
  it("send the frame the site's new colours under its token, cleaned like the stylesheet", () => {
    const message = artifactThemeMessage({ ...ARTIFACT_LIGHT_THEME, dark: true, ink: "#eee", accent: "red;}</style>" }, "abc");
    expect(message).toMatchObject({ pepperTheme: "abc", dark: true, vars: { "--ink": "#eee", "--accent": "#7da2ff" } });
    // The frame takes them only from the page around it, under its token, and keeps whatever the student changed.
    const document = artifactDocument({ kind: "html", title: "x", content: "<input type=range>" }, options);
    expect(document).toContain("e.source!==parent||!d||d.pepperTheme!==t");
    expect(document).toContain("s.setProperty(k,d.vars[k])");
  });
});

describe("the Mermaid renderer frame", () => {
  const library = readFileSync(path.join(process.cwd(), "public", MERMAID_SCRIPT), "utf8");

  it("can carry the library inline: nothing in it ends or opens a script element", () => {
    expect(library.length).toBeGreaterThan(1_000_000);
    expect(/<\/script/i.test(library)).toBe(false);
    expect(/<script/i.test(library)).toBe(false);
  });

  it("runs only the library and our glue, by nonce, with no network", () => {
    const document = mermaidRendererDocument("window.mermaid={};", options);
    const policy = policyOf(document);
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'nonce-abc123'");
    expect(policy).toContain("connect-src 'none'");
    expect(policy).not.toContain("unsafe-inline'; script");
    expect(document.match(/<script nonce="abc123">/g)).toHaveLength(2);
    // Takes work only from the site page, and answers only to it.
    expect(document).toContain("e.source!==parent");
    expect(document).toContain("parent.postMessage(m,o)");
    expect(document).toContain("o=\"https://pastpaperprep.com\"");
  });

  it("hands back only SVG under its token", () => {
    expect(parseRendered({ pepperRendered: "abc", ready: true }, "abc")).toEqual({ ready: true });
    expect(parseRendered({ pepperRendered: "abc", id: "p1", svg: SVG }, "abc")).toEqual({ id: "p1", svg: SVG });
    expect(parseRendered({ pepperRendered: "abc", id: "p1", svg: null }, "abc")).toEqual({ id: "p1", svg: null });
    expect(parseRendered({ pepperRendered: "abc", id: "p1", svg: "<img src=x onerror=alert(1)>" }, "abc")).toEqual({ id: "p1", svg: null });
    expect(parseRendered({ pepperRendered: "abc", id: "p1", svg: `<svg>${"x".repeat(MERMAID_MAX_SVG)}</svg>` }, "abc")).toEqual({ id: "p1", svg: null });
    expect(parseRendered({ pepperRendered: "other", id: "p1", svg: SVG }, "abc")).toBeNull();
    expect(parseRendered("ready", "abc")).toBeNull();
  });
});

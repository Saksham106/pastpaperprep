import { describe, expect, it } from "vitest";

import {
  ARTIFACT_FAILED, ARTIFACT_LIGHT_THEME, ARTIFACT_MAX_HEIGHT, ARTIFACT_MIN_HEIGHT, artifactDocument, artifactHeight, checkArtifact,
  HELPER_ARTIFACT_LIMITS, helperArtifactsNote, mermaidConfig, parseArtifact, type HelperArtifact,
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

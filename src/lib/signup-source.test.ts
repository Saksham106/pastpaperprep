import { afterEach, describe, expect, it } from "vitest";
import { coarseLanding, firstTouchFrom, parseSignupSource, readFirstTouch, rememberFirstTouch } from "@/lib/signup-source";

const at = new Date("2026-12-01T10:00:00Z");

describe("signup source", () => {
  afterEach(() => { window.sessionStorage.clear(); window.history.replaceState({}, "", "/"); });

  it("keeps only the referring host, allowlisted labels and a coarse landing route", () => {
    expect(firstTouchFrom("https://pastpaperprep.com/banks/ib-hl?utm_source=chatgpt.com&utm_campaign=student-4821&q=secret#x", "https://www.google.com/search?q=ib+past+papers", at)).toEqual({
      referrer: "google.com",
      utm_source: "chatgpt.com",
      landing: "/banks/ib-hl",
      at: "2026-12-01T10:00:00.000Z",
    });
    expect(firstTouchFrom("https://pastpaperprep.com/?utm_source=jane-doe-42&utm_medium=mcp", "", at)).toEqual({ utm_source: "other", utm_medium: "mcp", landing: "/", at: at.toISOString() });
  });

  it("never stores identifier-like path segments", () => {
    expect(coarseLanding("/invite/ABC123-secret")).toBe("/invite");
    expect(coarseLanding("/r/student-referral-code")).toBe("/r");
    expect(coarseLanding("/auth/confirm/token")).toBe("/auth");
    expect(coarseLanding("/some/unknown/path")).toBe("/other");
    expect(coarseLanding("/banks/ib-hl/topics/calculus")).toBe("/banks/ib-hl/topics");
    expect(coarseLanding("/articles/Some_Weird%20Slug")).toBe("/articles");
    expect(coarseLanding("/past-papers/igcse-maths-0580/2026?x=1")).toBe("/past-papers/igcse-maths-0580/2026");
    expect(coarseLanding("https://evil.example/x")).toBeUndefined();
  });

  it("treats our own pages and missing referrers as direct", () => {
    expect(firstTouchFrom("https://pastpaperprep.com/pricing", "https://pastpaperprep.com/", at)).toEqual({ landing: "/pricing", at: at.toISOString() });
    expect(firstTouchFrom("https://pastpaperprep.com/", "", at)).toEqual({ landing: "/", at: at.toISOString() });
  });

  it("remembers the first page of the tab session, not later ones, and announces the first capture", () => {
    let announced = 0;
    window.addEventListener("ppp:first-touch", () => { announced += 1; });
    rememberFirstTouch();
    const first = readFirstTouch();
    expect(parseSignupSource(first)?.landing).toBe("/");
    window.history.pushState({}, "", "/pricing?utm_source=later");
    rememberFirstTouch();
    expect(readFirstTouch()).toBe(first);
    expect(announced).toBe(1);
  });

  it("drops malformed, oversized or hostile input on the server", () => {
    expect(parseSignupSource("")).toBeNull();
    expect(parseSignupSource("not json")).toBeNull();
    expect(parseSignupSource("[]")).toBeNull();
    expect(parseSignupSource(JSON.stringify({ landing: "https://evil.example/x", at: at.toISOString() }))).toBeNull();
    expect(parseSignupSource(JSON.stringify({ landing: "/x", at: "yesterday" }))).toBeNull();
    expect(parseSignupSource("x".repeat(1001))).toBeNull();
    expect(parseSignupSource(JSON.stringify({
      landing: "/invite/a1b2c3?email=a@b.com",
      at: at.toISOString(),
      referrer: "https://www.Bing.com/search?q=private",
      utm_source: "<script>Copilot</script>",
      utm_medium: "MCP",
      utm_campaign: "student-4821",
      email: "student@example.com",
    }))).toEqual({
      landing: "/invite",
      at: at.toISOString(),
      referrer: "bing.com",
      utm_source: "other",
      utm_medium: "mcp",
    });
  });

  it("never records our own site as the referrer", () => {
    expect(parseSignupSource(JSON.stringify({ landing: "/", at: at.toISOString(), referrer: "free.pastpaperprep.com" }))).toEqual({ landing: "/", at: at.toISOString() });
  });
});

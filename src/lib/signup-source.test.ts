import { afterEach, describe, expect, it } from "vitest";
import { firstTouchFrom, parseSignupSource, readFirstTouch, rememberFirstTouch } from "@/lib/signup-source";

const at = new Date("2026-12-01T10:00:00Z");

describe("signup source", () => {
  afterEach(() => window.sessionStorage.clear());

  it("keeps only the referring host, campaign tags and the landing path", () => {
    expect(firstTouchFrom("https://pastpaperprep.com/banks/ib-hl?utm_source=chatgpt.com&q=secret#x", "https://www.google.com/search?q=ib+past+papers", at)).toEqual({
      referrer: "google.com",
      utm_source: "chatgpt.com",
      landing: "/banks/ib-hl",
      at: "2026-12-01T10:00:00.000Z",
    });
  });

  it("treats our own pages and missing referrers as direct", () => {
    expect(firstTouchFrom("https://pastpaperprep.com/pricing", "https://pastpaperprep.com/", at)).toEqual({ landing: "/pricing", at: at.toISOString() });
    expect(firstTouchFrom("https://pastpaperprep.com/", "", at)).toEqual({ landing: "/", at: at.toISOString() });
  });

  it("remembers the first page of the tab session, not later ones", () => {
    rememberFirstTouch();
    const first = readFirstTouch();
    expect(parseSignupSource(first)?.landing).toBe(window.location.pathname);
    window.history.pushState({}, "", "/pricing?utm_source=later");
    rememberFirstTouch();
    expect(readFirstTouch()).toBe(first);
  });

  it("drops malformed, oversized or hostile input on the server", () => {
    expect(parseSignupSource("")).toBeNull();
    expect(parseSignupSource("not json")).toBeNull();
    expect(parseSignupSource("[]")).toBeNull();
    expect(parseSignupSource(JSON.stringify({ landing: "https://evil.example/x", at: at.toISOString() }))).toBeNull();
    expect(parseSignupSource(JSON.stringify({ landing: "/x", at: "yesterday" }))).toBeNull();
    expect(parseSignupSource("x".repeat(1001))).toBeNull();
    expect(parseSignupSource(JSON.stringify({
      landing: "/banks/igcse?email=a@b.com",
      at: at.toISOString(),
      referrer: "https://www.Bing.com/search?q=private",
      utm_source: "<script>Copilot</script>",
      utm_campaign: "x".repeat(200),
      email: "student@example.com",
    }))).toEqual({
      landing: "/banks/igcse",
      at: at.toISOString(),
      referrer: "bing.com",
      utm_source: "scriptcopilot/script",
      utm_campaign: "x".repeat(64),
    });
  });

  it("never records our own site as the referrer", () => {
    expect(parseSignupSource(JSON.stringify({ landing: "/", at: at.toISOString(), referrer: "free.pastpaperprep.com" }))).toEqual({ landing: "/", at: at.toISOString() });
  });
});

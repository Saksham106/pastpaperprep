import { describe, expect, it } from "vitest";

import { blockedHost, collectSources, HELPER_MAX_SOURCES, helperSourcesNote, parseSource, PEPPER_BLOCKED_DOMAINS } from "@/lib/helper/web-search";

describe("web search sources", () => {
  it("blocks other revision sites and their subdomains, and nothing else", () => {
    expect(blockedHost("savemyexams.com")).toBe(true);
    expect(blockedHost("www.SaveMyExams.com.")).toBe(true);
    expect(blockedHost("pastpapers.papacambridge.com")).toBe(true);
    expect(blockedHost("cambridgeinternational.org")).toBe(false);
    expect(blockedHost("notsavemyexams.com")).toBe(false);
    expect(PEPPER_BLOCKED_DOMAINS.every((domain) => domain === domain.toLowerCase() && !domain.startsWith("www."))).toBe(true);
  });

  it("keeps only plain web links to allowed sites, with a tidy title", () => {
    expect(parseSource({ url: "https://www.cambridgeinternational.org/exam-timetable", title: "  Exam   timetables " }))
      .toEqual({ url: "https://www.cambridgeinternational.org/exam-timetable", title: "Exam timetables" });
    expect(parseSource({ url: "https://www.ibo.org/news" })).toEqual({ url: "https://www.ibo.org/news", title: "ibo.org" });
    expect(parseSource({ url: "javascript:alert(1)", title: "x" })).toBeNull();
    expect(parseSource({ url: "https://user:pass@example.com/", title: "x" })).toBeNull();
    expect(parseSource({ url: "https://www.znotes.org/igcse", title: "Notes" })).toBeNull();
    expect(parseSource({ url: "not a url" })).toBeNull();
    expect(parseSource(null)).toBeNull();
  });

  it("lists each page once, in the order first cited, up to the cap", () => {
    const pages = Array.from({ length: 8 }, (_, index) => ({ url: `https://example${index}.org/`, title: `Page ${index}` }));
    const sources = collectSources([pages[1], pages[0], pages[1], { url: "https://savemyexams.com/x" }, ...pages]);
    expect(sources.map((source) => source.title)).toEqual(["Page 1", "Page 0", "Page 2", "Page 3", "Page 4"]);
    expect(sources).toHaveLength(HELPER_MAX_SOURCES);
  });

  it("tells later messages which sites were cited", () => {
    expect(helperSourcesNote([{ url: "https://www.ibo.org/a", title: "A" }, { url: "https://ibo.org/b", title: "B" }, { url: "https://www.gov.uk/c", title: "C" }]))
      .toBe("[Sources I cited: ibo.org, gov.uk]");
    expect(helperSourcesNote([])).toBe("");
  });
});

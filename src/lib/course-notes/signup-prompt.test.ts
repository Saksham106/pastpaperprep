import { describe, expect, it } from "vitest";
import {
  CLICK_TTL_MS,
  emptyRest,
  emptyVisit,
  fitsMargin,
  FIRST_PAGE_DELAY_MS,
  LATER_PAGE_DELAY_MS,
  parseClick,
  parseRest,
  parseVisit,
  planPrompt,
  recordDismiss,
  recordPage,
  recordShown,
  REST_MS,
  scrolledFarEnough,
} from "./signup-prompt";

const now = 1_000_000_000;
const visitOn = (...paths: string[]) => paths.reduce(recordPage, emptyVisit());

describe("notes sign-up prompt rules", () => {
  it("shows the corner card on the first lesson after 45 s", () => {
    expect(planPrompt(visitOn("/a"), emptyRest(), "/a", now)).toEqual({ variant: "card", delayMs: FIRST_PAGE_DELAY_MS, page: 1 });
  });

  it("shows the centred pop-up once, on the second lesson, sooner", () => {
    let visit = recordShown(visitOn("/a"), "/a", "card");
    visit = recordPage(visit, "/b");
    expect(planPrompt(visit, emptyRest(), "/b", now)).toEqual({ variant: "dialog", delayMs: LATER_PAGE_DELAY_MS, page: 2 });
    visit = recordPage(recordShown(visit, "/b", "dialog"), "/c");
    expect(planPrompt(visit, emptyRest(), "/c", now)).toEqual({ variant: "card", delayMs: LATER_PAGE_DELAY_MS, page: 3 });
  });

  it("still uses the pop-up on a later lesson when the second lesson ended before it showed", () => {
    const visit = visitOn("/a", "/b", "/c");
    expect(planPrompt(visit, emptyRest(), "/c", now)?.variant).toBe("dialog");
  });

  it("never prompts twice on one page, and stops after three a visit", () => {
    let visit = recordShown(visitOn("/a"), "/a", "card");
    expect(planPrompt(visit, emptyRest(), "/a", now)).toBeNull();
    visit = recordShown(recordShown(visitOn("/a", "/b", "/c", "/d"), "/a", "card"), "/b", "dialog");
    visit = recordShown(visit, "/c", "card");
    expect(planPrompt(visit, emptyRest(), "/d", now)).toBeNull();
  });

  it("stops for the visit once the reader clicks through", () => {
    expect(planPrompt({ ...visitOn("/a"), clicked: true }, emptyRest(), "/a", now)).toBeNull();
  });

  it("rests for three days after three dismissals in a row", () => {
    let rest = recordDismiss(recordDismiss(emptyRest(), now), now);
    expect(rest).toEqual({ dismissals: 2, restUntil: 0 });
    expect(planPrompt(visitOn("/a"), rest, "/a", now)).not.toBeNull();
    rest = recordDismiss(rest, now);
    expect(rest).toEqual({ dismissals: 0, restUntil: now + REST_MS });
    expect(planPrompt(visitOn("/a"), rest, "/a", now + REST_MS - 1)).toBeNull();
    expect(planPrompt(visitOn("/a"), rest, "/a", now + REST_MS + 1)).not.toBeNull();
  });

  it("counts a page once per visit", () => {
    expect(visitOn("/a", "/b", "/a").pages).toEqual(["/a", "/b"]);
  });

  it("reads half-way down from the scroll position, and never on a page that does not scroll", () => {
    expect(scrolledFarEnough(500, 1000, 2000)).toBe(true);
    expect(scrolledFarEnough(499, 1000, 2000)).toBe(false);
    expect(scrolledFarEnough(0, 1000, 900)).toBe(false);
  });

  it("parses stored state defensively", () => {
    expect(parseVisit("not json")).toEqual(emptyVisit());
    expect(parseVisit(JSON.stringify({ pages: ["/a", 3], shown: "x", dialogShown: 1 }))).toEqual({ pages: ["/a"], shown: [], dialogShown: false, clicked: false });
    expect(parseRest(JSON.stringify({ dismissals: -2, restUntil: "soon" }))).toEqual(emptyRest());
    expect(parseRest(null)).toEqual(emptyRest());
  });

  it("matches a click only while it is fresh and well formed", () => {
    const click = { variant: "card", action: "signup", course: "ib-chemistry", at: now };
    expect(parseClick(JSON.stringify(click), now + 1000)).toEqual(click);
    expect(parseClick(JSON.stringify(click), now + CLICK_TTL_MS + 1)).toBeNull();
    expect(parseClick(JSON.stringify({ ...click, course: "<script>" }), now)).toBeNull();
    expect(parseClick(JSON.stringify({ ...click, variant: "banner" }), now)).toBeNull();
  });

  it("floats the card only when the margin beside the notes holds it with room to spare", () => {
    expect(fitsMargin(1440, 1080)).toBe(true);
    expect(fitsMargin(1366, 1080)).toBe(false);
    expect(fitsMargin(390, 390)).toBe(false);
  });
});

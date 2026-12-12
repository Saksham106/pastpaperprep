import { describe, expect, it } from "vitest";
import { currentBank, currentPlace, isAppPage, isWorkspacePage } from "@/lib/app-shell";

describe("app shell routes", () => {
  it("keeps the public top bar on marketing pages", () => {
    for (const path of ["/", "/pricing", "/articles/igcse-maths", "/igcse", "/ib", "/login", "/about", "/grade-calculator", "/ambassador", "/dashboards", "/bankstatement", null, undefined, ""]) {
      expect(isAppPage(path)).toBe(false);
    }
  });

  it("gives the sidebar to app pages", () => {
    for (const path of ["/dashboard", "/practice", "/banks/igcse", "/past-papers", "/past-papers/igcse/m24-p22", "/predicted-papers", "/revision-notes/ib-hl", "/worksheets", "/worksheets/build", "/progress", "/ambassador/hub", "/account", "/account/security", "/subscription/success"]) {
      expect(isAppPage(path)).toBe(true);
    }
  });

  it("starts as the rail only where questions need the width", () => {
    expect(isWorkspacePage("/banks/igcse")).toBe(true);
    expect(isWorkspacePage("/worksheets/build")).toBe(true);
    expect(isWorkspacePage("/worksheets")).toBe(false);
    expect(isWorkspacePage("/past-papers/igcse-maths-0580/2016-may-june-22")).toBe(true);
    expect(isWorkspacePage("/past-papers/igcse-maths-0580/2016")).toBe(false);
    expect(isWorkspacePage("/past-papers/igcse-maths-0580/paper-2")).toBe(false);
    expect(isWorkspacePage("/past-papers/igcse-maths-0580")).toBe(false);
    expect(isWorkspacePage("/dashboard")).toBe(false);
  });

  it("marks one place current", () => {
    expect(currentPlace("/dashboard")).toBe("home");
    expect(currentPlace("/practice")).toBe("practice");
    expect(currentPlace("/banks/igcse/exam-style")).toBe("practice");
    expect(currentPlace("/past-papers/igcse")).toBe("papers");
    expect(currentPlace("/predicted-papers")).toBe("papers");
    expect(currentPlace("/revision-notes")).toBe("notes");
    expect(currentPlace("/progress")).toBe("progress");
    expect(currentPlace("/worksheets/build")).toBe("worksheets");
    expect(currentPlace("/ambassador/hub")).toBe("ambassador");
    expect(currentPlace("/ambassador")).toBeNull();
    expect(currentPlace("/account/security")).toBe("account");
    expect(currentPlace("/pricing")).toBeNull();
  });

  it("reads the bank from a bank path", () => {
    expect(currentBank("/banks/ib-hl")).toBe("ib-hl");
    expect(currentBank("/banks/ib-hl/exam-style")).toBe("ib-hl");
    expect(currentBank("/past-papers/ib-hl")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { parsePepperRequest } from "@/lib/helper/pepper-request";

const body = { page: "/banks/igcse", messages: [{ role: "user", text: "Help" }] };

describe("parsePepperRequest analytics id", () => {
  it("keeps a well-formed browser analytics id and drops anything else", () => {
    expect(parsePepperRequest({ ...body, analyticsId: "0192f6a4-1c2b-7d3e-8f40-123456789abc" })?.analyticsId).toBe("0192f6a4-1c2b-7d3e-8f40-123456789abc");
    for (const bad of ["account:u1", "student@example.com", "0192f6a4", 42, null]) {
      const parsed = parsePepperRequest({ ...body, analyticsId: bad });
      expect(parsed, String(bad)).not.toBeNull();
      expect(parsed).not.toHaveProperty("analyticsId");
    }
  });
});

describe("parsePepperRequest on-screen questions", () => {
  it("keeps valid, unique ids up to the cap, only when no question is attached", () => {
    const ids = ["q1", "q1", "bad id", 7, ...Array.from({ length: 10 }, (_, index) => `q${index + 2}`)];
    expect(parsePepperRequest({ ...body, visible: ids })?.visible).toEqual(["q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8"]);
    expect(parsePepperRequest({ ...body, visible: ["q1"], question: { bank: "igcse", questionId: "q9" } })).not.toHaveProperty("visible");
    expect(parsePepperRequest({ ...body, visible: "q1" })).not.toHaveProperty("visible");
  });
});

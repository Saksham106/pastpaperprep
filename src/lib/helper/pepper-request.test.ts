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

import { describe, expect, it } from "vitest";
import { ambassadorExamYears, ambassadorStepForField, isAmbassadorStatus, parseAmbassadorApplication } from "./ambassador";

const valid = {
  fullName: "  Asha   Rao ",
  school: "Example International School",
  country: "India",
  board: "ib",
  yearGroup: "DP1",
  finalExamsYear: "2028",
  pitch: "I run the maths club and our year has a big WhatsApp group.",
  guardianOk: "on",
};

const form = (overrides: Record<string, string | null> = {}) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...valid, ...overrides })) if (value !== null) data.set(key, value);
  return data;
};

describe("parseAmbassadorApplication", () => {
  it("returns cleaned values for a complete application", () => {
    expect(parseAmbassadorApplication(form())).toEqual({
      ok: true,
      value: {
        fullName: "Asha Rao",
        school: "Example International School",
        country: "India",
        board: "ib",
        yearGroup: "DP1",
        finalExamsYear: 2028,
        pitch: valid.pitch,
        guardianOk: true,
      },
    });
  });

  it.each([
    ["fullName", " ", /name/],
    ["school", "", /school/],
    ["country", null, /country/],
    ["board", "edexcel", /course/],
    ["yearGroup", "", /year or grade/],
    ["finalExamsYear", "2025", /final exams/],
    ["finalExamsYear", "2028.5", /final exams/],
    ["pitch", "too short", /more/],
    ["pitch", "x".repeat(601), /under 600/],
    ["guardianOk", null, /age/],
  ])("rejects %s = %j", (field, value, message) => {
    const result = parseAmbassadorApplication(form({ [field]: value }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toMatch(message);
      expect(result.field).toBe(field);
    }
  });

  it("ignores any user id the browser sends", () => {
    const result = parseAmbassadorApplication(form({ userId: "00000000-0000-0000-0000-000000000009" }));
    expect(result.ok && Object.keys(result.value)).not.toContain("userId");
  });
});

describe("ambassadorExamYears", () => {
  it("starts at the current year and stays inside the database range", () => {
    expect(ambassadorExamYears(new Date("2026-12-01T00:00:00Z"))).toEqual([2026, 2027, 2028, 2029, 2030, 2031, 2032]);
    expect(ambassadorExamYears(new Date("2030-01-01T00:00:00Z"))).toEqual([2030, 2031, 2032, 2033, 2034]);
  });
});

describe("isAmbassadorStatus", () => {
  it("accepts only known statuses", () => {
    expect(["pending", "accepted", "declined"].every(isAmbassadorStatus)).toBe(true);
    expect(isAmbassadorStatus("approved")).toBe(false);
    expect(isAmbassadorStatus(null)).toBe(false);
  });
});

describe("ambassadorStepForField", () => {
  it("sends step 1 fields to step 1 and everything else to step 2", () => {
    for (const field of ["fullName", "school", "country", "board", "yearGroup", "finalExamsYear"] as const) expect(ambassadorStepForField(field)).toBe(1);
    expect(ambassadorStepForField("pitch")).toBe(2);
    expect(ambassadorStepForField("guardianOk")).toBe(2);
    expect(ambassadorStepForField(undefined)).toBe(2);
  });
});

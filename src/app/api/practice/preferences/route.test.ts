import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, getClaims, from, upsert } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getClaims: vi.fn(),
  from: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { POST } from "@/app/api/practice/preferences/route";
import { parsePreferenceUpdate } from "@/lib/practice-preferences";

const request = (body: unknown, raw?: string) => new Request("https://pastpaperprep.com/api/practice/preferences", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: raw ?? JSON.stringify(body),
});
const NOW = new Date("2026-12-01T10:00:00Z");

describe("parsePreferenceUpdate", () => {
  it("accepts only allowlisted keys with the right types", () => {
    expect(parsePreferenceUpdate({ examMonth: "2027-05" }, NOW)).toEqual({ exam_month: "2027-05-01", exam_prompt_answered_at: NOW.toISOString() });
    expect(parsePreferenceUpdate({ examMonth: null }, NOW)).toEqual({ exam_month: null, exam_prompt_answered_at: NOW.toISOString() });
    expect(parsePreferenceUpdate({ examPrompt: "dismissed" }, NOW)).toEqual({ exam_prompt_answered_at: NOW.toISOString() });
    expect(parsePreferenceUpdate({ streaks: false, suggestions: true }, NOW)).toEqual({ streaks_enabled: false, suggestions_enabled: true });
  });

  it("rejects everything else", () => {
    for (const body of [null, [], "x", 3, {}, { userId: "someone" }, { streaks: "no" }, { examMonth: "2027-5" }, { examMonth: "2031-01" },
      { examMonth: "2026-11" }, { examPrompt: "later" }, { examMonth: "2027-05", user_id: "other" }]) {
      expect(parsePreferenceUpdate(body, NOW)).toBeNull();
    }
  });
});

describe("POST /api/practice/preferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getClaims.mockResolvedValue({ data: { claims: { sub: "user-id" } } });
    upsert.mockResolvedValue({ error: null });
    from.mockImplementation((table: string) => {
      if (table === "practice_preferences") return { upsert };
      throw new Error(`Unexpected table ${table}`);
    });
    createClient.mockResolvedValue({ auth: { getClaims }, from });
  });

  it("writes the signed-in account's row only", async () => {
    const response = await POST(request({ streaks: false }));
    expect(response.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith({ user_id: "user-id", streaks_enabled: false }, { onConflict: "user_id" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns 400 before any database call for malformed input, and 401 when signed out", async () => {
    for (const body of [null, [1], { user_id: "other", streaks: true }]) {
      expect((await POST(request(body))).status).toBe(400);
    }
    expect((await POST(request(undefined, "{not json"))).status).toBe(400);
    expect(createClient).not.toHaveBeenCalled();
    getClaims.mockResolvedValueOnce({ data: { claims: {} } });
    expect((await POST(request({ suggestions: false }))).status).toBe(401);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("reports a failed write instead of claiming success", async () => {
    upsert.mockResolvedValueOnce({ error: { message: "relation does not exist" } });
    const response = await POST(request({ examPrompt: "dismissed" }));
    expect(response.status).toBe(503);
  });
});

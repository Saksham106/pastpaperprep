import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient, revalidatePath } = vi.hoisted(() => ({ createClient: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
import { submitAmbassadorApplication } from "./actions";

const rpc = vi.fn();
const idle = { status: "idle" } as const;
const userId = "00000000-0000-4000-8000-000000000001";

function form(overrides: Record<string, string> = {}) {
  const data = new FormData();
  const values = { fullName: "Asha Rao", school: "Example School", country: "India", board: "cbse", yearGroup: "Class 12", finalExamsYear: "2027", cohortSize: "over_100", pitch: "Our class group chat has 200 students in it.", guardianOk: "on", ...overrides };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("submitAmbassadorApplication", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: "submitted", error: null });
    revalidatePath.mockReset();
    createClient.mockReset().mockResolvedValue({ auth: { getClaims: async () => ({ data: { claims: { sub: userId } } }) }, rpc });
  });

  it("sends only the parsed answers; the account comes from the session in the database", async () => {
    const result = await submitAmbassadorApplication(idle, form({ userId: "00000000-0000-4000-8000-000000000009", status: "accepted" }));
    expect(result).toEqual({ status: "submitted" });
    expect(rpc).toHaveBeenCalledWith("submit_ambassador_application", {
      p_full_name: "Asha Rao",
      p_school: "Example School",
      p_country: "India",
      p_board: "cbse",
      p_year_group: "Class 12",
      p_final_exams_year: 2027,
      p_cohort_size: "over_100",
      p_pitch: "Our class group chat has 200 students in it.",
      p_guardian_ok: true,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/ambassador");
  });

  it("refuses signed-out visitors before touching the database", async () => {
    createClient.mockResolvedValue({ auth: { getClaims: async () => ({ data: { claims: null } }) }, rpc });
    expect(await submitAmbassadorApplication(idle, form())).toMatchObject({ status: "error", message: "Sign in to apply.", values: { fullName: "Asha Rao", pitch: "Our class group chat has 200 students in it.", guardianOk: true } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns the validation message without calling the database", async () => {
    const result = await submitAmbassadorApplication(idle, form({ guardianOk: "" }));
    expect(result).toMatchObject({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an existing application without saving again", async () => {
    rpc.mockResolvedValue({ data: "already_applied", error: null });
    expect(await submitAmbassadorApplication(idle, form())).toEqual({ status: "already_applied" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("fails closed on database errors and unexpected replies", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "invalid" } });
    expect(await submitAmbassadorApplication(idle, form())).toMatchObject({ status: "error", message: "Check your answers and try again.", values: { school: "Example School" } });
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    expect(await submitAmbassadorApplication(idle, form())).toMatchObject({ status: "error" });
    rpc.mockResolvedValue({ data: "ok", error: null });
    expect(await submitAmbassadorApplication(idle, form())).toMatchObject({ status: "error" });
  });
});

describe("typed answers after an error", () => {
  it("are returned capped in length, so a huge field can't bloat the reply", async () => {
    createClient.mockResolvedValue({ auth: { getClaims: async () => ({ data: { claims: { sub: userId } } }) }, rpc });
    const result = await submitAmbassadorApplication(idle, form({ school: "s".repeat(5000), guardianOk: "" }));
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.values?.school).toHaveLength(120);
      expect(result.values?.guardianOk).toBe(false);
    }
  });
});

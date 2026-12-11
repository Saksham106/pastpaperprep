import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("./actions", () => ({ submitAmbassadorApplication: vi.fn() }));
import AmbassadorPage, { metadata } from "./page";

const rpc = vi.fn();
const signedIn = () => createClient.mockResolvedValue({ auth: { getClaims: async () => ({ data: { claims: { sub: "00000000-0000-4000-8000-000000000001" } } }) }, rpc });

describe("ambassador page", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: null, error: null });
    createClient.mockReset().mockResolvedValue({ auth: { getClaims: async () => ({ data: { claims: null } }) }, rpc });
  });

  it("explains the role and asks signed-out visitors to sign in", async () => {
    const html = renderToStaticMarkup(await AmbassadorPage());
    expect(html).toContain("PastPaperPrep ambassador");
    expect(html).toContain("Two spots per school");
    expect(html).toContain("Free subjects, up to All Access");
    expect(html).toContain("A path to our internship program");
    expect(html).toContain('href="#apply"');
    expect(html).toContain('id="apply"');
    expect(html).toContain('href="/login?next=/ambassador"');
    expect(html).toContain("hello@pastpaperprep.com");
    expect(html).not.toContain("<form");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("shows the form to a signed-in student who hasn't applied", async () => {
    signedIn();
    const html = renderToStaticMarkup(await AmbassadorPage());
    expect(rpc).toHaveBeenCalledWith("my_ambassador_application_status");
    expect(html).toContain("<form");
    for (const name of ["fullName", "school", "country", "board", "yearGroup", "finalExamsYear", "pitch", "guardianOk"]) {
      expect(html).toContain(`name="${name}"`);
    }
  });

  it.each([
    ["pending", "Application received"],
    ["accepted", "You’re an ambassador"],
    ["declined", "Thanks for applying"],
  ])("shows the %s status instead of the form", async (status, copy) => {
    signedIn();
    rpc.mockResolvedValue({ data: status, error: null });
    const html = renderToStaticMarkup(await AmbassadorPage());
    expect(html).toContain(copy);
    expect(html).not.toContain("<form");
  });

  it("stays out of search results", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});

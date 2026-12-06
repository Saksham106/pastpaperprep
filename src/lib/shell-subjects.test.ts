import { describe, expect, it } from "vitest";
import type { AccessEntitlement } from "@/lib/access";
import type { Bank, BankSlug } from "@/lib/banks";
import { displayName, isShellState, pickSubjects, recentBanks, shellStateFor } from "@/lib/shell-subjects";

const bank = (slug: string, shortName: string, subject: string) => ({ slug, shortName, subject }) as unknown as Bank;
const available = [
  bank("igcse", "Mathematics 0580", "Mathematics 0580"),
  bank("ib-hl", "IB Math AA HL", "Mathematics AA HL"),
  bank("ib-chemistry-hl", "Chemistry HL", "Chemistry HL"),
  bank("igcse-physics", "Physics 0625", "Physics 0625"),
];
const slugs = (list: { slug: string }[]) => list.map(({ slug }) => slug);
const active = (productId: string): AccessEntitlement => ({ productId, status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null } as unknown as AccessEntitlement);

describe("pickSubjects", () => {
  it("puts practised banks first, then included ones, without repeats or unknown banks", () => {
    const picked = pickSubjects({ recent: ["ib-chemistry-hl", "retired-bank", "igcse"], included: ["igcse", "ib-hl"] as BankSlug[], allAccess: false, available });
    expect(slugs(picked)).toEqual(["ib-chemistry-hl", "igcse", "ib-hl"]);
    expect(picked[0]).toEqual({ slug: "ib-chemistry-hl", name: "Chemistry HL", tone: "chemistry" });
  });

  it("adds nothing from an All Access plan and caps the list", () => {
    expect(slugs(pickSubjects({ recent: ["igcse"], included: slugs(available) as BankSlug[], allAccess: true, available }))).toEqual(["igcse"]);
    expect(pickSubjects({ recent: slugs(available), included: [], allAccess: false, available, limit: 2 })).toHaveLength(2);
  });
});

describe("shellStateFor", () => {
  it("is free with no entitlements and paid with one", () => {
    expect(shellStateFor({ recent: [], entitlements: [], available, name: null })).toEqual({ subjects: [], plan: "free", allAccess: false, name: null });
    const paid = shellStateFor({ recent: [], entitlements: [active("bank_igcse")], available, name: "Maya" });
    expect(paid.plan).toBe("paid");
    expect(paid.allAccess).toBe(false);
    expect(shellStateFor({ recent: [], entitlements: [active("bundle_all")], available, name: null }).allAccess).toBe(true);
  });

  it("lists a parent pass's banks without making the account paid", () => {
    const pass = { ...active("bundle_all"), source: "parent_pass" } as AccessEntitlement;
    const state = shellStateFor({ recent: ["igcse-physics"], entitlements: [], pass, available, name: null });
    expect(state.plan).toBe("free");
    expect(state.allAccess).toBe(false);
    // A bundle_all pass opens everything, so only practised banks are listed.
    expect(slugs(state.subjects)).toEqual(["igcse-physics"]);
  });
});

describe("recentBanks", () => {
  const client = (result: unknown) => {
    const calls: unknown[][] = [];
    const chain = {
      from: (...args: unknown[]) => (calls.push(["from", ...args]), chain),
      select: (...args: unknown[]) => (calls.push(["select", ...args]), chain),
      eq: (...args: unknown[]) => (calls.push(["eq", ...args]), chain),
      order: (...args: unknown[]) => (calls.push(["order", ...args]), chain),
      limit: (...args: unknown[]) => (calls.push(["limit", ...args]), Promise.resolve(result)),
    };
    return { chain, calls };
  };

  it("reads the newest reveals for the student and dedupes banks in order", async () => {
    const { chain, calls } = client({ data: [{ bank_slug: "igcse" }, { bank_slug: "ib-hl" }, { bank_slug: "igcse" }], error: null });
    expect(await recentBanks(chain, "user-1")).toEqual(["igcse", "ib-hl"]);
    expect(calls).toContainEqual(["eq", "user_id", "user-1"]);
    expect(calls).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(calls).toContainEqual(["limit", 300]);
  });

  it("is empty on a failed read", async () => {
    expect(await recentBanks(client({ data: null, error: new Error("db") }).chain, "user-1")).toEqual([]);
    expect(await recentBanks({ from: () => { throw new Error("boom"); } }, "user-1")).toEqual([]);
  });
});

describe("displayName and isShellState", () => {
  it("prefers a first name, then the email's local part", () => {
    expect(displayName({ user_metadata: { full_name: "Maya Khan" }, email: "m@x.org" })).toBe("Maya");
    expect(displayName({ email: "maya.k@school.org" })).toBe("maya.k");
    expect(displayName({})).toBeNull();
  });

  it("accepts only the shape the API returns", () => {
    expect(isShellState({ subjects: [{ slug: "igcse", name: "Maths", tone: "math" }], plan: "paid", allAccess: false, name: null })).toBe(true);
    expect(isShellState({ subjects: [], plan: "gold", name: null })).toBe(false);
    // State cached before allAccess existed reads afresh.
    expect(isShellState({ subjects: [], plan: "paid", name: null })).toBe(false);
    expect(isShellState(null)).toBe(false);
  });
});

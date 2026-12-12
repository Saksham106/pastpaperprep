import { describe, expect, it } from "vitest";
import type { AccessEntitlement } from "@/lib/access";
import type { Bank, BankSlug } from "@/lib/banks";
import { displayName, isAmbassador, isShellState, pickSubjects, recentBanks, shellStateFor } from "@/lib/shell-subjects";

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
  const base = { recent: [], available, name: null, planEditable: false, pepper: true };

  it("is free with no entitlements and paid with one", () => {
    expect(shellStateFor({ ...base, entitlements: [] })).toEqual({ subjects: [], plan: "free", offer: "upgrade", name: null });
    expect(shellStateFor({ ...base, entitlements: [active("bank_igcse")], name: "Maya" }).plan).toBe("paid");
  });

  it("offers only what the plan can buy", () => {
    const offer = (productId: string, opts: { planEditable?: boolean | "pass"; pepper?: boolean } = {}) =>
      shellStateFor({ ...base, ...opts, entitlements: [active(productId)] }).offer;
    // A subscription without every bank: the pricing editor adds one.
    expect(offer("bank_igcse", { planEditable: true })).toBe("add_subject");
    // An exam pass that takes more subjects: add to it on /pricing. A grant (or a pass that can't change now): support.
    const pass = { ...active("exam_pass_banks"), selectedBankIds: ["igcse"], expiresAt: "2099-01-01T00:00:00Z" } as AccessEntitlement;
    expect(shellStateFor({ ...base, entitlements: [pass] }).offer).toBe("ask_subject");
    expect(shellStateFor({ ...base, planEditable: "pass", entitlements: [pass] }).offer).toBe("add_to_pass");
    expect(offer("bank_igcse")).toBe("ask_subject");
    // Every bank already: Pepper credit packs, when Pepper is on.
    expect(offer("bundle_all", { planEditable: true })).toBe("pepper_credits");
    expect(offer("bundle_all", { pepper: false })).toBeNull();
  });

  it("lists a parent pass's banks without making the account paid", () => {
    const pass = { ...active("bundle_all"), source: "parent_pass" } as AccessEntitlement;
    const state = shellStateFor({ ...base, recent: ["igcse-physics"], entitlements: [], pass });
    expect(state.plan).toBe("free");
    expect(state.offer).toBe("upgrade");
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
    expect(isShellState({ subjects: [{ slug: "igcse", name: "Maths", tone: "math" }], plan: "paid", offer: "add_subject", name: null })).toBe(true);
    expect(isShellState({ subjects: [], plan: "paid", offer: null, name: null })).toBe(true);
    expect(isShellState({ subjects: [], plan: "gold", offer: null, name: null })).toBe(false);
    expect(isShellState({ subjects: [], plan: "paid", offer: "discount", name: null })).toBe(false);
    // State cached before the offer existed (with the old allAccess flag) reads afresh.
    expect(isShellState({ subjects: [], plan: "paid", allAccess: false, name: null })).toBe(false);
    expect(isShellState(null)).toBe(false);
    expect(isShellState({ subjects: [], plan: "free", offer: "upgrade", name: null, ambassador: true })).toBe(true);
    expect(isShellState({ subjects: [], plan: "free", offer: "upgrade", name: null, ambassador: "yes" })).toBe(false);
  });
});

describe("ambassador flag", () => {
  const rpc = (answer: { data: unknown; error: unknown } | Error) => ({ rpc: async () => { if (answer instanceof Error) throw answer; return answer; } });
  it("is true only for an accepted application; any failure is false", async () => {
    expect(await isAmbassador(rpc({ data: "accepted", error: null }))).toBe(true);
    for (const answer of [{ data: "pending", error: null }, { data: null, error: null }, { data: "accepted", error: { message: "x" } }, new Error("down")]) {
      expect(await isAmbassador(rpc(answer))).toBe(false);
    }
  });

  it("appears in the shell state only for ambassadors", () => {
    const common = { recent: [], entitlements: [], available: [], name: null, planEditable: false, pepper: false };
    expect(shellStateFor({ ...common, ambassador: true }).ambassador).toBe(true);
    expect(shellStateFor(common)).not.toHaveProperty("ambassador");
  });
});

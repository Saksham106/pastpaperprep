import { afterEach, describe, expect, it, vi } from "vitest";
import { pickLikelyBanks, readRecentBanks, rememberRecentBank, RECENT_BANKS_KEY } from "./recent-banks";

afterEach(() => { window.localStorage.clear(); vi.restoreAllMocks(); });

describe("recent banks", () => {
  it("keeps the newest three, newest first, without duplicates", () => {
    for (const slug of ["igcse", "ib-sl", "ib-hl", "igcse", "ib-physics-hl"]) rememberRecentBank(slug);
    expect(readRecentBanks()).toEqual(["ib-physics-hl", "igcse", "ib-hl"]);
  });

  it("reads nothing from broken, foreign or unsafe values", () => {
    for (const raw of ["{not json", "{\"a\":1}", "\"igcse\"", "[1, null, \"<script>\", \"ib-sl\"]"]) {
      window.localStorage.setItem(RECENT_BANKS_KEY, raw);
      expect(readRecentBanks(), raw).toEqual(raw.includes("ib-sl") ? ["ib-sl"] : []);
    }
  });

  it("survives storage that throws (private mode)", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    expect(readRecentBanks()).toEqual([]);
    expect(() => rememberRecentBank("igcse")).not.toThrow();
  });
});

describe("pickLikelyBanks", () => {
  const present = ["igcse", "ib-sl", "ib-hl", "ib-physics-hl", "ib-chemistry-sl", "ib-chemistry-hl", "igcse-biology-0610"];

  it("takes recent banks first, then included, only those on the page, capped", () => {
    const picked = pickLikelyBanks({ present, recent: ["gone-bank", "ib-sl"], included: ["ib-hl", "ib-sl", "ib-physics-hl", "ib-chemistry-sl", "ib-chemistry-hl"], cap: 4 });
    expect([...picked]).toEqual(["ib-sl", "ib-hl", "ib-physics-hl", "ib-chemistry-sl"]);
  });

  it("caps an All Access student at four", () => {
    expect(pickLikelyBanks({ present, recent: [], included: present, cap: 4 }).size).toBe(4);
  });

  it("uses the popular list only with no personal history", () => {
    expect([...pickLikelyBanks({ present, recent: [], popular: ["igcse", "missing", "igcse-biology-0610"], cap: 4 })]).toEqual(["igcse", "igcse-biology-0610"]);
    expect([...pickLikelyBanks({ present, recent: ["ib-sl"], popular: ["igcse"], cap: 4 })]).toEqual(["ib-sl"]);
  });
});

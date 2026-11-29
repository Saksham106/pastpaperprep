import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import scienceJson from "@/data/production/cbse-10-science.json";
import mathsJson from "@/data/production/cbse-12-maths.json";
import { CBSE_BANKS } from "@/lib/cbse";
import { HELD_BANKS } from "@/lib/held-banks.mjs";
import { assertActivatable, expiredWaivers, todayUtc } from "@/lib/waiver-expiry.mjs";

const ROOT = process.cwd();
type Runtime = { gateWaivers?: { gate: string; expires: string; papers?: string[] }[] };
const runtimes: Record<string, Runtime> = { "cbse-10-science": scienceJson as Runtime, "cbse-12-maths": mathsJson as Runtime };
const read = (bank: string) => runtimes[bank] ?? (JSON.parse(readFileSync(join(ROOT, "src/data/production", `${bank}.json`), "utf8")) as Runtime);
const script = (...args: string[]) => {
  try {
    return { code: 0, out: execFileSync(process.execPath, ["scripts/check-bank-activation.mjs", ...args], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (error) {
    const failed = error as { status: number; stdout: string; stderr: string };
    return { code: failed.status, out: failed.stdout + failed.stderr };
  }
};

describe("gate-waiver expiry", () => {
  it("fails CI when a live bank was built under an expired waiver", () => {
    const live = CBSE_BANKS.filter((bank) => !HELD_BANKS.includes(bank));
    expect(() => assertActivatable(live, read, todayUtc())).not.toThrow();
  });

  it("records the expiry of every waiver the banks were built under", () => {
    expect(scienceJson.gateWaivers.map((waiver) => [waiver.gate, waiver.expires])).toEqual([["cbse.segmentation_clean", "2026-12-15"]]);
    expect(mathsJson.gateWaivers.map((waiver) => [waiver.gate, waiver.expires])).toEqual([["cbse.segmentation_clean", "2026-12-15"], ["cbse.pages_alternate", "2026-12-15"]]);
    for (const bank of CBSE_BANKS) for (const waiver of read(bank).gateWaivers ?? []) expect(waiver.expires, bank).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("blocks un-holding a bank on and after its waiver's expiry date, naming the bank, gate and date", () => {
    expect(() => assertActivatable(["cbse-10-science", "cbse-12-maths"], read, "2026-12-14")).not.toThrow();
    expect(expiredWaivers("cbse-12-maths", read("cbse-12-maths"), "2026-12-15").map((entry) => entry.gate)).toEqual(["cbse.segmentation_clean", "cbse.pages_alternate"]);
    expect(() => assertActivatable(["cbse-10-science"], read, "2026-12-15")).toThrow("cbse-10-science: waiver cbse.segmentation_clean (13 papers) expired on 2026-12-15");
    expect(() => assertActivatable(["cbse-12-maths"], read, "2027-01-02")).toThrow(/cbse-12-maths: waiver cbse\.pages_alternate \(3 papers\) expired on 2026-12-15/);
    // Banks built without a waiver never expire.
    expect(() => assertActivatable(["cbse-10-maths", "cbse-12-physics", "cbse-12-chemistry", "cbse-12-biology"], read, "2030-01-01")).not.toThrow();
  });

  it("runs as the un-hold step's script, which lists every expiry", () => {
    const before = script("--bank", "cbse-12-maths", "--date", "2026-12-14");
    expect(before.code).toBe(0);
    expect(before.out).toContain("cbse-12-maths: cbse.pages_alternate on 3 papers, expires 2026-12-15");
    const after = script("--bank", "cbse-12-maths", "--bank", "cbse-10-science", "--date", "2026-12-16");
    expect(after.code).toBe(1);
    expect(after.out).toContain("cbse-12-maths: waiver cbse.segmentation_clean (6 papers) expired on 2026-12-15");
    expect(after.out).toContain("cbse-10-science: waiver cbse.segmentation_clean (13 papers) expired on 2026-12-15");
    // The default check covers every live bank: all six are live, so it fails after the expiry too.
    const live = script("--date", "2026-12-16");
    expect(live.code).toBe(CBSE_BANKS.some((bank) => !HELD_BANKS.includes(bank)) ? 1 : 0);
  });

  it("is never part of the production build", () => {
    const scripts = (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
    for (const name of ["prebuild", "build", "postbuild"]) expect(scripts[name] ?? "", name).not.toMatch(/activation|waiver/);
    expect(readFileSync(join(ROOT, "scripts/next-build.mjs"), "utf8")).not.toMatch(/activation|waiver/);
  });
});

#!/usr/bin/env node
/**
 * Run before switching a held bank on (the un-hold step), and in CI through src/lib/waiver-expiry.test.ts: fails when a
 * bank was built under a gate waiver that has expired, naming the bank, gate and date. Not part of `npm run build`, so an
 * expiry date never breaks a production build or deploy.
 *
 *   node scripts/check-bank-activation.mjs                      every live bank built under waivers (CBSE runtimes)
 *   node scripts/check-bank-activation.mjs --bank cbse-12-maths the bank(s) about to be un-held
 *   node scripts/check-bank-activation.mjs --date 2027-06-30    as of another day (default: today, UTC)
 * It also lists every waiver with its expiry, so renewals are visible ahead of time, and requires a published guide for each
 * bank it checks (scripts/check-bank-guides.mts; --skip-guides only checks waivers).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { HELD_BANKS } from "../src/lib/held-banks.mjs";
import { describeExpired, expiredWaivers, todayUtc } from "../src/lib/waiver-expiry.mjs";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const option = (name) => args.flatMap((arg, index) => (arg === name ? [args[index + 1]] : []));
const today = option("--date")[0] ?? todayUtc();
const production = path.join(root, "src/data/production");
// Only the CBSE builder records gate waivers in a runtime.
const built = readdirSync(production).filter((file) => /^cbse-.+\.json$/.test(file)).map((file) => file.slice(0, -5)).sort();
const requested = option("--bank");
for (const bank of requested) if (!built.includes(bank)) throw new Error(`Unknown bank ${bank}`);
const checked = requested.length ? requested : built.filter((bank) => !HELD_BANKS.includes(bank));

const runtime = (bank) => JSON.parse(readFileSync(path.join(production, `${bank}.json`), "utf8"));
for (const bank of built) for (const waiver of runtime(bank).gateWaivers ?? []) {
  console.log(`${bank}: ${waiver.gate} on ${waiver.papers?.length ?? 0} papers, expires ${waiver.expires}${HELD_BANKS.includes(bank) ? " (held)" : ""}`);
}
const expired = checked.flatMap((bank) => expiredWaivers(bank, runtime(bank), today));
if (expired.length) {
  console.error(describeExpired(expired).join("\n"));
  process.exitCode = 1;
} else {
  console.log(`OK as of ${today}: ${checked.length ? checked.join(", ") : "no live bank built under a waiver"}.`);
}
// Each bank also needs a published guide linking to it (scripts/check-bank-guides.mts, which reads the TypeScript guides).
if (checked.length && !args.includes("--skip-guides")) {
  const guides = spawnSync(path.join(root, "node_modules/.bin/tsx"), [path.join(root, "scripts/check-bank-guides.mts"), ...checked], { cwd: root, encoding: "utf8" });
  process.stdout.write(guides.stdout ?? "");
  process.stderr.write(guides.stderr ?? "");
  if (guides.status !== 0) process.exitCode = 1;
}

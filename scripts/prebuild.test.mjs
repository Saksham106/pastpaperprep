// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CHAINS, FIRST, runChains } from "./prebuild.mjs";

test("runs every generator once, each after the one whose output it reads", () => {
  const all = [...FIRST, ...CHAINS.flat()];
  expect([...all].sort()).toEqual(["generate:asset-manifest", "generate:bank-index", "generate:free-asset-index", "generate:free-explanations", "generate:search-index"]);
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
  for (const script of all) expect(scripts[script], script).toBeTruthy();
  expect(scripts.prebuild).toBe("node scripts/prebuild.mjs");
  expect(CHAINS).toContainEqual(["generate:asset-manifest", "generate:free-asset-index", "generate:free-explanations"]);
});

test("a failed generator stops its own chain and fails the prebuild", async () => {
  const ran = [];
  const run = async (script) => { ran.push(script); if (script === "b") throw new Error("b failed"); };
  await expect(runChains([["a", "b", "c"], ["d"]], run)).rejects.toThrow("b failed");
  expect(ran.sort()).toEqual(["a", "b", "d"]);
});

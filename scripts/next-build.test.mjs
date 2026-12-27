// @vitest-environment node
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { MAIN_HEAP_MB, TSC_HEAP_MB, WORKER_HEAP_MB, buildSteps, budgetFailure, compileEnv, withoutBuildComplete, heapOptions, stepGroups, treeMemory, waitForRewrite } from "./next-build.mjs";

test("gives the main process and the page workers separate heap limits where the runtime accepts both", () => {
  expect(heapOptions(() => true)).toEqual([`--max-old-space-size=${MAIN_HEAP_MB}`, `--max-heap-size=${WORKER_HEAP_MB}`]);
});

test("keeps only the main limit where NODE_OPTIONS rejects --max-heap-size (Node 22)", () => {
  expect(heapOptions(() => false)).toEqual([`--max-old-space-size=${MAIN_HEAP_MB}`]);
});

test("two full worker heaps plus the idle main process fit Vercel's 8 GB build machine", () => {
  // The main process peaks while compiling, before the workers start; during page generation it holds ~100 MB.
  // 1 GB covers it plus native (non-heap) memory, leaving 1 GB for the machine itself.
  expect(2 * WORKER_HEAP_MB + 1024).toBeLessThanOrEqual(7 * 1024);
  expect(MAIN_HEAP_MB).toBeLessThanOrEqual(7 * 1024);
});

test("sums memory over the build's process tree only", () => {
  const ps = [
    "  1     0  9000 init",
    " 10     1  1024 /usr/bin/node",
    " 11    10  2048 node",
    " 12    10  3072 next-server (v16)",
    " 13    11   512 esbuild",
    " 99     1  8192 other",
  ].join("\n");
  expect(treeMemory(ps, 10)).toEqual({ totalMb: 7, largestMb: 3, processes: 4, detail: "3 next-server (v16), 2 node, 1 node, 1 esbuild" });
  expect(treeMemory(ps, 404)).toEqual({ totalMb: 0, largestMb: 0, processes: 0, detail: "" });
  // Older ps output without a command column still sums.
  expect(treeMemory(" 10 1 1024\n 11 10 2048", 10)).toMatchObject({ totalMb: 3, processes: 2 });
});

test("with extra CI page workers, counts only the two largest, as many as Vercel runs", () => {
  const ps = [" 10 1 1024 node", " 11 10 2048 next-build", " 12 11 4096 w", " 13 11 3072 w", " 14 11 5120 w", " 15 11 1024 w"].join("\n");
  expect(treeMemory(ps, 10).totalMb).toBe(16);
  expect(treeMemory(ps, 10, 2)).toMatchObject({ totalMb: 12, processes: 4, detail: "5 w, 4 w, 2 next-build, 1 node" });
  // Two workers or fewer: nothing is left out.
  expect(treeMemory(" 10 1 1024 node\n 11 10 2048 w\n 12 10 3072 w", 10, 2).totalMb).toBe(6);
});

test("fails only when a budget is set and the peak is over it", () => {
  expect(budgetFailure(7000, 0)).toBeNull();
  expect(budgetFailure(7000, 7168)).toBeNull();
  expect(budgetFailure(7200, 7168)).toMatch(/7200 MB is over the 7168 MB budget/);
});

test("the build script goes through the heap-aware wrapper", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  expect(pkg.scripts.build).toBe("node scripts/next-build.mjs");
});

test("compiles, type-checks and generates pages in three separate processes, in that order", () => {
  // Each step's memory returns to the machine before the next starts (see the top of next-build.mjs).
  const steps = buildSteps("next", "tsc", ["--debug"]);
  expect(steps.map((step) => step.label)).toEqual(["compile", "typecheck", "generate"]);
  expect(steps[0].args).toEqual(["next", "build", "--experimental-build-mode=compile", "--debug"]);
  expect(steps[2].args).toEqual(["next", "build", "--experimental-build-mode=generate", "--debug"]);
  // Compile and generate modes skip Next's own type check, so the wrapper must run it.
  expect(steps[1].args).toEqual([`--max-old-space-size=${TSC_HEAP_MB}`, "tsc", "--noEmit"]);
  expect(TSC_HEAP_MB).toBeLessThanOrEqual(7 * 1024);
});

test("type-checks beside page generation only when asked, and always after compiling", () => {
  const labels = (parallel) => stepGroups(buildSteps("next", "tsc"), parallel).map((group) => group.map((step) => step.label));
  expect(labels(false)).toEqual([["compile"], ["typecheck"], ["generate"]]);
  expect(labels(true)).toEqual([["compile"], ["typecheck", "generate"]]);
});

test("the side-by-side type check waits until page generation has rewritten the route types", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "route-types-")), "root-params.d.ts");
  writeFileSync(file, "old");
  utimesSync(file, new Date(1000), new Date(1000));
  let ready = false;
  const wait = waitForRewrite(file, Date.now(), () => false, 50).then(() => { ready = true; });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(ready).toBe(false);
  writeFileSync(file, "new");
  await wait;
  expect(ready).toBe(true);
  // A writer that exits without rewriting them doesn't leave the type check waiting for ever.
  await waitForRewrite(file, Date.now() + 60_000, () => true, 50);
});

test("on Vercel, the compile step keeps the adapter's config changes but not its build-complete hook", () => {
  const vercel = { name: "Vercel", modifyConfig: (config) => ({ ...config, touched: true }), onBuildComplete: () => {} };
  const compile = withoutBuildComplete(vercel);
  expect(compile.name).toBe("Vercel");
  expect(compile.onBuildComplete).toBeUndefined();
  expect(compile.modifyConfig({ a: 1 })).toEqual({ a: 1, touched: true });
  expect(vercel.onBuildComplete).toBeTypeOf("function");
  expect(compileEnv({ NEXT_ADAPTER_PATH: "/vercel/adapter.js", X: "1" }, "/repo/scripts/compile-adapter.mjs"))
    .toEqual({ NEXT_ADAPTER_PATH: "/repo/scripts/compile-adapter.mjs", PPP_REAL_ADAPTER_PATH: "/vercel/adapter.js", X: "1" });
  // Off Vercel (CI, local) there is no adapter and the env is unchanged.
  const env = { X: "1" };
  expect(compileEnv(env, "/repo/scripts/compile-adapter.mjs")).toBe(env);
});

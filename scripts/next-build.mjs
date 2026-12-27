#!/usr/bin/env node
// Runs `next build` inside the memory of Vercel's build machine (8 GB, two page workers), in three processes:
//   1. `next build --experimental-build-mode=compile`  Turbopack compiles everything (~5 GB, mostly native memory)
//   2. `tsc --noEmit`                                   the type check `next build` would run (~3.5 GB)
//   3. `next build --experimental-build-mode=generate` page data and static pages (two workers, ~5.4 GB)
// Each step exits before the next starts, so its memory goes back to the machine. Run as one `next build`, the
// main process sometimes kept Turbopack's ~4.6 GB through page generation, on top of both workers: release #691
// (7,258 pages) peaked at 7.7–8.8 GB in CI. Split, the same build peaked at 6.0 GB (diagnostic PR #692,
// 2026-12-20). Compile and generate modes skip Next's own type check, which is why step 2 runs it. On Vercel the
// compile step uses scripts/compile-adapter.mjs: Vercel's adapter without its build-complete hook, which needs the
// finished output and runs at the end of step 3.
//
// CI's runner has the memory to spare, so there NEXT_BUILD_PARALLEL_TYPECHECK=1 runs steps 2 and 3 side by side. Memory is
// still sampled per step, so the budget below compares the same number as Vercel's one-after-another build.
// CI pull requests also set NEXT_BUILD_WORKERS=4 (read by next.config.ts): Next hands each worker one fixed run of pages,
// so with two, one sits idle while the other finishes the slow pages. The sampled memory then counts only the two largest
// workers, which is what Vercel runs. Pushes to main build with Vercel's two workers and measure the peak directly.
//
// Two heap limits travel in NODE_OPTIONS:
// - --max-old-space-size (MAIN_HEAP_MB) for the main build process. When both flags are set, V8 uses this one.
// - --max-heap-size (WORKER_HEAP_MB) for Next's static-generation workers. Next strips --max-old-space-size
//   from those workers (node_modules/next/dist/lib/worker.js), so this is the limit they run with.
// Node 24+ (Vercel, CI) accepts --max-heap-size in NODE_OPTIONS. Node 22 rejects it there, so local builds on 22
// keep only the main limit and the workers use Node's default.
//
// Why the worker limit is small: V8 grows a heap lazily up to its limit. With 6 GB per worker (#92, set when the
// workers imported the whole question corpus), the main process plus two workers could ask for 18 GB on an 8 GB
// machine. Vercel killed a worker for that on 2026-12-09 and a build froze for the same reason on 2026-12-08.
// With these limits, garbage is collected before the machine runs out, and a page set that truly needs more fails
// with a heap error in CI as well as on Vercel. Measured 2026-12-09 with the production page set (5,598 pages) and
// every process capped at 3 GB: workers peaked at 1.6 GB each, the main process at 2.2 GB (while compiling, ~100 MB
// during page generation), the whole build at 3.0 GB, and it took 144 s. Uncapped, the same build peaked at 5.8 GB.
//
// The wrapper also samples the build's memory (RSS of every build process) and prints the peak, so every build log
// shows how close it came. With NEXT_BUILD_MEMORY_BUDGET_MB set (CI), a peak above that budget fails the build.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { lstatSync, statSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const MAIN_HEAP_MB = 4096;
export const WORKER_HEAP_MB = 2560;
// The type check runs alone (step 2), so it can have more room than the main build process.
export const TSC_HEAP_MB = 6144;
const SAMPLE_MS = 2000;
/** Page workers on Vercel's build machine (`cpus` in next.config.ts). */
export const VERCEL_WORKERS = 2;

// `next build` is always a production build, regardless of client flags or NODE_ENV.
// Reject the whole local-fixture path (including symlinks) without deleting user data.
function assertNoPublicExplanationFixtures() {
  try {
    lstatSync(join(process.cwd(), "public", "dev-explanations"));
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  throw new Error("next-build: public/dev-explanations must be moved outside public before a production build; local fixtures are not deleted automatically.");
}

export function heapOptions(accepts = acceptsInNodeOptions) {
  const main = `--max-old-space-size=${MAIN_HEAP_MB}`;
  const worker = `--max-heap-size=${WORKER_HEAP_MB}`;
  return accepts(worker) ? [main, worker] : [main];
}

function acceptsInNodeOptions(option) {
  const probe = spawnSync(process.execPath, ["-e", ""], {
    env: { ...process.env, NODE_OPTIONS: option },
    stdio: "ignore",
  });
  return probe.status === 0;
}

// Sums the resident memory of rootPid and every process below it, from `ps -A -o pid=,ppid=,rss=,comm=` output (RSS in
// KB). `detail` lists each process's MB and command, largest first, so a peak can be traced to the process behind it.
// `extraWorkers` page workers beyond Vercel's two are left out: the largest childless processes after the first two.
export function treeMemory(psOutput, rootPid, extraWorkers = 0) {
  const children = new Map();
  const rss = new Map();
  const names = new Map();
  for (const line of psOutput.split("\n")) {
    const [pidText, ppidText, kbText, ...command] = line.trim().split(/\s+/);
    const [pid, ppid, kb] = [pidText, ppidText, kbText].map(Number);
    if (!Number.isFinite(pid) || !Number.isFinite(ppid) || !Number.isFinite(kb)) continue;
    rss.set(pid, kb);
    names.set(pid, command.join(" ").split("/").pop() || "?");
    if (!children.has(ppid)) children.set(ppid, []);
    children.get(ppid).push(pid);
  }
  let totalKb = 0;
  let largestKb = 0;
  let processes = 0;
  const parts = [];
  const tree = rss.has(rootPid) ? [rootPid] : [];
  for (const pid of tree) tree.push(...(children.get(pid) ?? []));
  const leaves = tree.filter((pid) => pid !== rootPid && !children.has(pid)).sort((a, b) => rss.get(b) - rss.get(a));
  const leftOut = new Set(leaves.slice(VERCEL_WORKERS, VERCEL_WORKERS + extraWorkers));
  for (const pid of tree) {
    if (leftOut.has(pid)) continue;
    const kb = rss.get(pid) ?? 0;
    totalKb += kb;
    largestKb = Math.max(largestKb, kb);
    processes += 1;
    parts.push([kb, names.get(pid)]);
  }
  const detail = parts.sort((a, b) => b[0] - a[0]).map(([kb, name]) => `${Math.round(kb / 1024)} ${name}`).join(", ");
  return { totalMb: Math.round(totalKb / 1024), largestMb: Math.round(largestKb / 1024), processes, detail };
}

export function budgetFailure(peakMb, budgetMb) {
  if (!budgetMb || peakMb <= budgetMb) return null;
  return `next-build: peak memory ${peakMb} MB is over the ${budgetMb} MB budget (Vercel's build machine has 8 GB). Lower the build's memory before merging (see scripts/next-build.mjs).`;
}

function sampleTree(rootPid, extraWorkers) {
  try {
    return treeMemory(execFileSync("ps", ["-A", "-o", "pid=,ppid=,rss=,comm="], { encoding: "utf8" }), rootPid, extraWorkers);
  } catch {
    return null;
  }
}

/** An adapter without its onBuildComplete hook, for the compile step (scripts/compile-adapter.mjs). */
export function withoutBuildComplete(adapter) {
  const copy = { ...adapter, name: adapter.name };
  if (typeof adapter.modifyConfig === "function") copy.modifyConfig = (...args) => adapter.modifyConfig(...args);
  delete copy.onBuildComplete;
  return copy;
}

/** Env for the compile step: on Vercel, its adapter minus onBuildComplete, which only the generate step may run. */
export function compileEnv(env, compileAdapterPath) {
  if (!env.NEXT_ADAPTER_PATH) return env;
  return { ...env, NEXT_ADAPTER_PATH: compileAdapterPath, PPP_REAL_ADAPTER_PATH: env.NEXT_ADAPTER_PATH };
}

/** The build's three steps, each run as its own process (see the top of this file). */
export function buildSteps(nextBin, tscBin, extraArgs = []) {
  return [
    { label: "compile", args: [nextBin, "build", "--experimental-build-mode=compile", ...extraArgs], heap: "next" },
    { label: "typecheck", args: [`--max-old-space-size=${TSC_HEAP_MB}`, tscBin, "--noEmit"], heap: "none" },
    { label: "generate", args: [nextBin, "build", "--experimental-build-mode=generate", ...extraArgs], heap: "next" },
  ];
}

/** The steps in the order they run; steps in one group run side by side. Compile always finishes first: it writes the
 * output page generation needs. */
export function stepGroups(steps, parallelTypecheck) {
  const [compile, ...rest] = steps;
  return parallelTypecheck ? [[compile], rest] : steps.map((step) => [step]);
}

// `next build` writes these in this order as it starts, in generate mode too (next/dist/build/index.js,
// "generate-route-types"), so once the last is new they all are.
const LAST_ROUTE_TYPES_FILE = join(process.cwd(), ".next", "types", "root-params.d.ts");

/** Resolves once `file` has been rewritten since `since` (ms) and left alone for a moment, or when `ended` says the
 * writer has exited: the type check must not read route types while page generation is rewriting them. */
export async function waitForRewrite(file, since, ended, settleMs = 1000) {
  while (!ended()) {
    const written = statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (written >= since && Date.now() - written >= settleMs) return;
    await sleep(100);
  }
}

// Runs one step, sampling its process tree into `peak`; resolves with the exit code.
function runStep(step, env, peak) {
  const extraWorkers = step.label === "generate" ? Math.max(0, (Number(process.env.NEXT_BUILD_WORKERS) || VERCEL_WORKERS) - VERCEL_WORKERS) : 0;
  return new Promise((resolve) => {
    console.log(`next-build: ${step.label}`);
    const child = spawn(process.execPath, step.args, { env, stdio: "inherit" });
    const timer = setInterval(() => {
      const now = sampleTree(child.pid, extraWorkers);
      if (now && now.totalMb > peak.totalMb) Object.assign(peak, now, { step: step.label });
    }, SAMPLE_MS);
    child.on("exit", (code) => {
      clearInterval(timer);
      resolve(code ?? 1);
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  assertNoPublicExplanationFixtures();
  const heap = heapOptions();
  console.log(`next-build: heap options ${heap.join(" ")}`);
  const nextEnv = { ...process.env, NODE_OPTIONS: [process.env.NODE_OPTIONS, ...heap].filter(Boolean).join(" ") };
  const require = createRequire(import.meta.url);
  const nextBin = require.resolve("next/dist/bin/next");
  const tscBin = require.resolve("typescript/bin/tsc");
  const peak = { totalMb: 0, largestMb: 0, processes: 0, detail: "", step: "" };
  let code = 0;
  const steps = buildSteps(nextBin, tscBin, process.argv.slice(2));
  const compileAdapter = fileURLToPath(new URL("./compile-adapter.mjs", import.meta.url));
  for (const group of stepGroups(steps, process.env.NEXT_BUILD_PARALLEL_TYPECHECK === "1")) {
    const started = Date.now();
    let generated = false;
    const codes = await Promise.all(group.map(async (step) => {
      if (group.length > 1 && step.label === "typecheck") await waitForRewrite(LAST_ROUTE_TYPES_FILE, started, () => generated);
      const env = step.heap === "next" ? nextEnv : process.env;
      const result = await runStep(step, step.label === "compile" ? compileEnv(env, compileAdapter) : env, peak);
      if (step.label === "generate") generated = true;
      return result;
    }));
    group.forEach((step, i) => { if (codes[i] !== 0) console.error(`next-build: ${step.label} failed (exit ${codes[i]})`); });
    code = codes.find((value) => value !== 0) ?? 0;
    if (code !== 0) break;
  }
  if (peak.totalMb) {
    console.log(`next-build: peak memory ${peak.totalMb} MB across ${peak.processes} processes (largest ${peak.largestMb} MB): ${peak.detail} [during ${peak.step}]`);
  }
  if (code !== 0) process.exit(code);
  const failure = budgetFailure(peak.totalMb, Number(process.env.NEXT_BUILD_MEMORY_BUDGET_MB) || 0);
  if (failure) {
    console.error(process.env.GITHUB_ACTIONS ? `::error::${failure}` : failure);
    process.exit(1);
  }
  process.exit(0);
}

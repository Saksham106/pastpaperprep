#!/usr/bin/env node
// Runs `next build` inside the memory of Vercel's build machine (8 GB, two page workers).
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
// Why the main limit is 3 GB: with 4 GB, the main process began holding ~4 GB (RSS up to 4.6 GB) into page
// generation in most CI builds from 2026-12-20, pushing the total past the 7 GB budget once the page set reached
// 7,258. Its real need is ~2.2 GB while compiling and ~100 MB while pages are generated (measured above), so a
// 3 GB limit makes V8 collect before the workers start instead of letting the heap sit at its limit.
//
// The wrapper also samples the build's memory (RSS of every build process) and prints the peak, so every build log
// shows how close it came. With NEXT_BUILD_MEMORY_BUDGET_MB set (CI), a peak above that budget fails the build.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { lstatSync } from "node:fs";
import { join } from "node:path";

export const MAIN_HEAP_MB = 3072;
export const WORKER_HEAP_MB = 2560;
const SAMPLE_MS = 2000;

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
export function treeMemory(psOutput, rootPid) {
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
  const queue = rss.has(rootPid) ? [rootPid] : [];
  while (queue.length) {
    const pid = queue.pop();
    const kb = rss.get(pid) ?? 0;
    totalKb += kb;
    largestKb = Math.max(largestKb, kb);
    processes += 1;
    parts.push([kb, names.get(pid)]);
    queue.push(...(children.get(pid) ?? []));
  }
  const detail = parts.sort((a, b) => b[0] - a[0]).map(([kb, name]) => `${Math.round(kb / 1024)} ${name}`).join(", ");
  return { totalMb: Math.round(totalKb / 1024), largestMb: Math.round(largestKb / 1024), processes, detail };
}

export function budgetFailure(peakMb, budgetMb) {
  if (!budgetMb || peakMb <= budgetMb) return null;
  return `next-build: peak memory ${peakMb} MB is over the ${budgetMb} MB budget (Vercel's build machine has 8 GB). Lower the build's memory before merging (see scripts/next-build.mjs).`;
}

function sampleTree(rootPid) {
  try {
    return treeMemory(execFileSync("ps", ["-A", "-o", "pid=,ppid=,rss=,comm="], { encoding: "utf8" }), rootPid);
  } catch {
    return null;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  assertNoPublicExplanationFixtures();
  const heap = heapOptions();
  console.log(`next-build: heap options ${heap.join(" ")}`);
  const nodeOptions = [process.env.NODE_OPTIONS, ...heap].filter(Boolean).join(" ");
  const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
  const child = spawn(process.execPath, [nextBin, "build", ...process.argv.slice(2)], {
    env: { ...process.env, NODE_OPTIONS: nodeOptions },
    stdio: "inherit",
  });
  let peak = { totalMb: 0, largestMb: 0, processes: 0, detail: "" };
  const timer = setInterval(() => {
    const now = sampleTree(child.pid);
    if (now && now.totalMb > peak.totalMb) peak = now;
  }, SAMPLE_MS);
  child.on("exit", (code) => {
    clearInterval(timer);
    if (peak.totalMb) {
      console.log(`next-build: peak memory ${peak.totalMb} MB across ${peak.processes} processes (largest ${peak.largestMb} MB): ${peak.detail}`);
    }
    if (code !== 0) process.exit(code ?? 1);
    const failure = budgetFailure(peak.totalMb, Number(process.env.NEXT_BUILD_MEMORY_BUDGET_MB) || 0);
    if (failure) {
      console.error(process.env.GITHUB_ACTIONS ? `::error::${failure}` : failure);
      process.exit(1);
    }
    process.exit(0);
  });
}

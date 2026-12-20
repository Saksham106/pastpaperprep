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
// The wrapper also samples the build's memory (RSS of every build process) and prints the peak, so every build log
// shows how close it came. With NEXT_BUILD_MEMORY_BUDGET_MB set (CI), a peak above that budget fails the build.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const MAIN_HEAP_MB = 4096;
export const WORKER_HEAP_MB = 2560;
export const TSC_HEAP_MB = 6144;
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


// DIAGNOSTIC (throwaway branch): who holds the memory, and what kind.
function diagSample(rootPid) {
  let out;
  try { out = execFileSync("ps", ["-A", "-o", "pid=,ppid=,rss=,args="], { encoding: "utf8" }); } catch { return null; }
  const rows = new Map(); const kids = new Map();
  for (const line of out.split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line); if (!m) continue;
    const [pid, ppid, kb] = [m[1], m[2], m[3]].map(Number);
    rows.set(pid, { pid, ppid, mb: Math.round(kb / 1024), args: m[4].slice(0, 140) });
    if (!kids.has(ppid)) kids.set(ppid, []); kids.get(ppid).push(pid);
  }
  const list = []; const q = rows.has(rootPid) ? [[rootPid, 0]] : [];
  while (q.length) { const [pid, depth] = q.pop(); list.push({ ...rows.get(pid), depth }); for (const k of kids.get(pid) ?? []) q.push([k, depth + 1]); }
  return { total: list.reduce((a, r) => a + r.mb, 0), list: list.sort((a, b) => b.mb - a.mb) };
}
function procStatus(pid) {
  try {
    const t = readFileSync(`/proc/${pid}/status`, "utf8");
    return ["VmRSS", "RssAnon", "RssFile", "RssShmem", "VmSwap", "Threads"].map((k) => { const m = new RegExp(`^${k}:\\s+(.*)$`, "m").exec(t); return m ? `${k}=${m[1].replace(/\s+/g, "")}` : ""; }).join(" ");
  } catch { return "n/a"; }
}
// Runs one step as a child process, sampling its whole process tree's memory; resolves with the exit code.
function runStep(label, args, env, peak) {
  return new Promise((resolve) => {
    console.log(`next-build: ${label}`);
    const child = spawn(process.execPath, args, { env, stdio: "inherit" });
    let tick = 0;
    const timer = setInterval(() => {
      const now = sampleTree(child.pid);
      if (now && now.totalMb > peak.value.totalMb) peak.value = { ...now, step: label };
      const d = diagSample(child.pid);
      if (d && ++tick % 15 === 0) console.log(`diag ${label} t=${tick * 2}s total=${d.total} ` + d.list.slice(0, 3).map((r) => `[${r.mb}MB ${r.args.replace(/\/\S*\//g, "").slice(0, 50)}]`).join(" "));
    }, SAMPLE_MS);
    child.on("exit", (code) => { clearInterval(timer); resolve(code ?? 1); });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  assertNoPublicExplanationFixtures();
  const heap = heapOptions();
  console.log(`next-build: heap options ${heap.join(" ")}`);
  const nodeOptions = [process.env.NODE_OPTIONS, ...heap].filter(Boolean).join(" ");
  const env = { ...process.env, NODE_OPTIONS: nodeOptions };
  const require = createRequire(import.meta.url);
  const nextBin = require.resolve("next/dist/bin/next");
  const tscBin = require.resolve("typescript/bin/tsc");
  const extra = process.argv.slice(2);
  const peak = { value: { totalMb: 0, largestMb: 0, processes: 0, detail: "", step: "" } };
  const steps = [
    ["compile", [nextBin, "build", "--experimental-build-mode=compile", ...extra], env],
    ["typecheck", [`--max-old-space-size=${TSC_HEAP_MB}`, tscBin, "--noEmit"], { ...process.env, NODE_OPTIONS: process.env.NODE_OPTIONS ?? "" }],
    ["generate", [nextBin, "build", "--experimental-build-mode=generate", ...extra], env],
  ];
  let code = 0;
  for (const [label, args, stepEnv] of steps) {
    code = await runStep(label, args, stepEnv, peak);
    if (code !== 0) { console.error(`next-build: ${label} failed (exit ${code})`); break; }
  }
  const p = peak.value;
  if (p.totalMb) console.log(`next-build: peak memory ${p.totalMb} MB across ${p.processes} processes (largest ${p.largestMb} MB, during ${p.step}): ${p.detail}`);
  if (code !== 0) process.exit(code);
  const failure = budgetFailure(p.totalMb, Number(process.env.NEXT_BUILD_MEMORY_BUDGET_MB) || 0);
  if (failure) {
    console.error(process.env.GITHUB_ACTIONS ? `::error::${failure}` : failure);
    process.exit(1);
  }
  process.exit(0);
}

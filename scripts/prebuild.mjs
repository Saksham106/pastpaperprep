#!/usr/bin/env node
// Runs before `npm run build`: writes the generated files the build reads. generate:bank-index goes first because it
// rewrites src/lib/bank-index-manifest.ts, which the others import. After it, two chains share no output and run side
// by side: the site search index, and the asset manifests -> free asset index -> free explanations, each of which
// reads the one before. A failure anywhere fails the build.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const FIRST = ["generate:bank-index"];
export const CHAINS = [
  ["generate:asset-manifest", "generate:free-asset-index", "generate:free-explanations"],
  ["generate:search-index"],
];

function npmRun(script) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    // The search index has always been built as production; the other generators keep the caller's NODE_ENV.
    const env = script === "generate:search-index" ? { ...process.env, NODE_ENV: "production" } : process.env;
    const child = spawn("npm", ["run", script], { stdio: "inherit", env });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code !== 0) return reject(new Error(`${script} failed (exit ${code})`));
      console.log(`prebuild: ${script} took ${((Date.now() - started) / 1000).toFixed(1)}s`);
      resolve();
    });
  });
}

/** Each chain in order, the chains side by side. Waits for every chain, then throws if any failed. */
export async function runChains(chains, run = npmRun) {
  const results = await Promise.allSettled(chains.map(async (chain) => { for (const script of chain) await run(script); }));
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length) throw new Error(failed.map((result) => result.reason.message).join("; "));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runChains([FIRST]);
  await runChains(CHAINS);
}

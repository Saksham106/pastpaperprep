#!/usr/bin/env node
// Says which optional CI jobs a pull request can affect, as `job=true|false` lines for $GITHUB_OUTPUT. Only jobs whose
// inputs are a short, closed list of paths are here; everything else always runs. Pushes to main run every job, and if
// the changed files can't be read, every job runs.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ALWAYS = [".github/workflows/ci.yml", "scripts/ci-affected-jobs.mjs"];
/** Folders end in "/". The tests check these against what each job really reads. */
export const JOB_INPUTS = {
  sql: ["supabase/", "package.json", "package-lock.json", "docs/account-activity.md", "src/lib/export-limits.ts"],
  notes_math: ["src/content/notes/", "scripts/notes/"],
};

/** `files`: every changed path (both names of a rename), or null when unknown. */
export function affectedJobs(files) {
  const touches = (inputs) => files === null || files.some((file) => [...ALWAYS, ...inputs].some((input) => (input.endsWith("/") ? file.startsWith(input) : file === input)));
  return Object.fromEntries(Object.entries(JOB_INPUTS).map(([job, inputs]) => [job, touches(inputs)]));
}

/** On a pull request HEAD is GitHub's merge commit, so its first parent is the base branch. */
function changedFiles() {
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") return null;
  try {
    const files = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
    return files.length ? files : null;
  } catch {
    return null;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [job, affected] of Object.entries(affectedJobs(changedFiles()))) console.log(`${job}=${affected}`);
}

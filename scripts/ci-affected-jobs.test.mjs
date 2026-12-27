// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import { expect, test } from "vitest";
import { JOB_INPUTS, affectedJobs } from "./ci-affected-jobs.mjs";

const covers = (job, file) => affectedJobs([file])[job];

test("skips a job only when no changed file is one of its inputs", () => {
  expect(affectedJobs(["src/app/page.tsx", "docs/launch-setup.md"])).toEqual({ sql: false, notes_math: false });
  expect(affectedJobs(["src/app/page.tsx", "supabase/migrations/1.sql"])).toEqual({ sql: true, notes_math: false });
  expect(affectedJobs(["src/content/notes/ib-ess/lessons/1-1.json"])).toEqual({ sql: false, notes_math: true });
  expect(affectedJobs(["package-lock.json"]).sql).toBe(true);
});

test("runs everything when the changes are unknown or touch the workflow", () => {
  expect(affectedJobs(null)).toEqual({ sql: true, notes_math: true });
  expect(affectedJobs([".github/workflows/ci.yml"])).toEqual({ sql: true, notes_math: true });
});

test("every file the SQL tests read or import is an input of the sql job", () => {
  const folder = "supabase/tests";
  const read = readdirSync(folder).filter((file) => file.endsWith(".mjs")).flatMap((file) =>
    [...readFileSync(`${folder}/${file}`, "utf8").matchAll(/['"`](\.\.?\/[^'"`$]+)/g)].map((match) => posix.join(folder, match[1])));
  expect(read.length).toBeGreaterThan(10);
  expect(read.filter((file) => !covers("sql", file))).toEqual([]);
});

test("the maths checker's folders are inputs of the notes_math job", () => {
  expect(JOB_INPUTS.notes_math).toEqual(expect.arrayContaining(["src/content/notes/", "scripts/notes/"]));
  for (const course of readdirSync("src/content/notes", { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const { gate } = JSON.parse(readFileSync(`src/content/notes/${course.name}/course.json`, "utf8"));
    expect(covers("notes_math", `${gate.sidecars}/1-1.py`), course.name).toBe(true);
  }
});

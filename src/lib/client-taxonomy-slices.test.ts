import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLIENT_SLICES } from "../../scripts/generate-client-taxonomy-slices.mjs";

const read = (path: string) => JSON.parse(readFileSync(join(process.cwd(), path), "utf8"));

// The browser ships these compact slices; regenerate with
// `node scripts/generate-client-taxonomy-slices.mjs` whenever a full taxonomy changes.
describe("client taxonomy slices", () => {
  it.each(CLIENT_SLICES)("$slice equals the projection of $source", ({ source, slice, project }) => {
    expect(read(slice), "stale slice: run `node scripts/generate-client-taxonomy-slices.mjs`").toEqual(project(read(source)));
  });

  it("checks every file in src/data/client", () => {
    expect(readdirSync(join(process.cwd(), "src/data/client")).map((file) => `src/data/client/${file}`).sort())
      .toEqual(CLIENT_SLICES.map(({ slice }) => slice).sort());
  });
});

// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { pastPaperHubBoards } from "@/lib/past-paper-boards";
import { hubBanks } from "@/lib/past-paper-pages";
import { PAST_PAPER_HUB_BOARDS } from "@/lib/past-paper-hub-boards";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("boards with a past-papers hub", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("are exactly the boards hubBanks lists once the archive is open; CBSE has none yet", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("LOCAL_PAPER_PREVIEW", "true");
    const fromHub = [...new Set((await hubBanks()).map((bank) => bank.qualification))].sort();
    expect(fromHub.length).toBeGreaterThan(0);
    expect([...pastPaperHubBoards()].sort()).toEqual(fromHub);
    expect(pastPaperHubBoards()).not.toContain("cbse");
    expect(await hubBanks("cbse")).toEqual([]);
  });

  it("are what the root layout passes the header, generated from the archive manifests (no archive read per render)", () => {
    expect([...PAST_PAPER_HUB_BOARDS].sort()).toEqual([...pastPaperHubBoards()].sort());
    const layout = readFileSync(join(process.cwd(), "src/app/layout.tsx"), "utf8");
    expect(layout).toContain("PAST_PAPER_HUB_BOARDS");
    expect(layout).not.toMatch(/past-paper-boards|past-paper-pages|whole-paper-archive/);
  });
});

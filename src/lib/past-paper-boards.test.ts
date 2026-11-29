// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { pastPaperHubBoards } from "@/lib/past-paper-boards";
import { hubBanks } from "@/lib/past-paper-pages";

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
});

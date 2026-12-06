import { describe, expect, it } from "vitest";
import { shellUpgrade } from "@/lib/shell-upgrade";

describe("shellUpgrade", () => {
  it("asks free accounts to upgrade, partial plans to add a subject, and All Access nothing", () => {
    expect(shellUpgrade(null)).toBeNull();
    expect(shellUpgrade({ subjects: [], plan: "free", allAccess: false, name: null })?.item).toBe("upgrade");
    expect(shellUpgrade({ subjects: [], plan: "paid", allAccess: false, name: null })?.item).toBe("add_subject");
    expect(shellUpgrade({ subjects: [], plan: "paid", allAccess: true, name: null })).toBeNull();
  });
});

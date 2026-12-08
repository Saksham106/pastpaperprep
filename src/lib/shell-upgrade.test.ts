import { describe, expect, it } from "vitest";
import type { ShellOffer } from "@/lib/shell-subjects";
import { shellUpgrade } from "@/lib/shell-upgrade";

const state = (offer: ShellOffer | null) => ({ subjects: [], plan: offer === "upgrade" ? "free" as const : "paid" as const, offer, name: null });

describe("shellUpgrade", () => {
  it("leads every offer somewhere the student can act", () => {
    expect(shellUpgrade(null)).toBeNull();
    expect(shellUpgrade(state(null))).toBeNull();
    expect(shellUpgrade(state("upgrade"))).toMatchObject({ title: "Upgrade", href: "/pricing?from=sidebar" });
    expect(shellUpgrade(state("add_subject"), "dashboard")).toMatchObject({ title: "Add a subject", href: "/pricing?from=dashboard" });
    expect(shellUpgrade(state("add_to_pass"))).toMatchObject({ title: "Add a subject", detail: "Add it to your pass", href: "/pricing?from=sidebar#add-to-pass" });
    expect(shellUpgrade(state("ask_subject"))).toMatchObject({ title: "Add a subject", detail: "hello@pastpaperprep.com", href: "mailto:hello@pastpaperprep.com?subject=Add%20a%20subject" });
    expect(shellUpgrade(state("pepper_credits"))).toMatchObject({ title: "Pepper credits", detail: "Packs from $4.99", href: "/account#pepper-credits" });
  });
});

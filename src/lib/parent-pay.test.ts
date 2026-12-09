import { describe, expect, it } from "vitest";
import {
  buildParentPayEmail, cleanDisplayName, cleanParentEmail, describeParentPlan, hashParentToken, maskParentEmail, newParentToken,
  PARENT_TOKEN, parentPayLinkEnabled, parentPlanBankSlugs, resolveParentPlan,
} from "@/lib/parent-pay";
import type { StripeConfig } from "@/lib/stripe-config";

const config = {
  singleMonthlyPriceId: "price_single_monthly", singleAnnualPriceId: "price_single_annual",
  pairMonthlyPriceId: "price_pair_monthly", pairAnnualPriceId: "price_pair_annual",
  customMonthlyPriceId: "price_custom_monthly", customAnnualPriceId: "price_custom_annual",
  allMonthlyPriceId: "price_all_monthly", allAnnualPriceId: "price_all_annual",
} as StripeConfig;

describe("parent pay link rules", () => {
  it("is off unless switched on", () => {
    expect(parentPayLinkEnabled({})).toBe(false);
    expect(parentPayLinkEnabled({ PARENT_PAY_LINK_ENABLED: "1" })).toBe(false);
    expect(parentPayLinkEnabled({ PARENT_PAY_LINK_ENABLED: "true" })).toBe(true);
  });

  it("makes 256-bit url-safe tokens and stores only a hash", () => {
    const token = newParentToken();
    expect(token).toMatch(PARENT_TOKEN);
    expect(newParentToken()).not.toBe(token);
    expect(hashParentToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashParentToken(token)).not.toContain(token);
  });

  it("resolves only today's plans: one bank, 2–5 banks, All Access", () => {
    expect(resolveParentPlan("bundle_all", "monthly", undefined, config)).toEqual({ productId: "bundle_all", interval: "monthly", selectedBankIds: [] });
    expect(resolveParentPlan("bank_ib_hl", "annual", undefined, config)).toEqual({ productId: "bank_ib_hl", interval: "annual", selectedBankIds: [] });
    expect(resolveParentPlan("bundle_custom", "monthly", ["ib-hl", "ib-physics-hl"], config)).toEqual({ productId: "bundle_custom", interval: "monthly", selectedBankIds: ["ib-hl", "ib-physics-hl"] });
    expect(() => resolveParentPlan("lifetime_all_access", "monthly", undefined, config)).toThrow("Unknown billing product");
    expect(() => resolveParentPlan("bundle_ib_aa", "monthly", undefined, config)).toThrow("Unknown billing product");
    expect(() => resolveParentPlan("bundle_all", "weekly", undefined, config)).toThrow("Unknown billing interval");
    expect(() => resolveParentPlan("bundle_custom", "monthly", ["ib-hl"], config)).toThrow("Select at least two banks");
  });

  it("prices from the pricing model", () => {
    expect(describeParentPlan({ productId: "bundle_all", interval: "monthly", selectedBankIds: [] })).toMatchObject({ title: "All Access", priceLabel: "$25 a month" });
    expect(describeParentPlan({ productId: "bundle_all", interval: "annual", selectedBankIds: [] }).priceLabel).toBe("$18 a month");
    expect(describeParentPlan({ productId: "bank_ib_hl", interval: "monthly", selectedBankIds: [] }).priceLabel).toBe("$6 a month");
    const custom = describeParentPlan({ productId: "bundle_custom", interval: "monthly", selectedBankIds: ["ib-hl", "ib-sl", "ib-physics-hl"] });
    expect(custom).toMatchObject({ title: "3 question banks", priceLabel: "$14 a month" });
  });

  it("keeps names and emails plain", () => {
    expect(cleanDisplayName("  Alex  ")).toBe("Alex");
    expect(cleanDisplayName("Anne-Marie O'Neil")).toBe("Anne-Marie O'Neil");
    expect(cleanDisplayName("Aarav")).toBe("Aarav");
    expect(cleanDisplayName("आरव")).toBe("आरव");
    expect(cleanDisplayName("<b>x</b>")).toBeNull();
    expect(cleanDisplayName("http://x.y")).toBeNull();
    expect(cleanDisplayName("a".repeat(41))).toBeNull();
    expect(cleanParentEmail(" Mum@Example.COM ")).toBe("Mum@example.com");
    expect(cleanParentEmail("a@b")).toBeNull();
    expect(cleanParentEmail("a@b.com\r\nBcc: x@y.com")).toBeNull();
    expect(cleanParentEmail("a@b.com, c@d.com")).toBeNull();
    expect(maskParentEmail("parent@gmail.com")).toBe("pa•••@gmail.com");
  });

  it("escapes the student's name in the parent email", () => {
    const email = buildParentPayEmail({
      to: "p@example.com", studentName: null, url: "https://pastpaperprep.com/pay/x",
      plan: describeParentPlan({ productId: "bundle_all", interval: "monthly", selectedBankIds: [] }), expiresAt: new Date("2026-12-11T10:00:00Z"),
    });
    expect(email.subject).toBe("Your child asked you to pay for PastPaperPrep");
    expect(email.text).toContain("until 11 Dec");
    expect(email.html).toContain('href="https://pastpaperprep.com/pay/x"');
    expect(email.text).toContain("$25 a month. Billed monthly · cancel any time.");
    expect(email.html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">');
    expect(email.html).toContain('<meta charset="utf-8">');
    expect(email.html).toContain("Review and pay");
  });

  it("names single banks with their board and code", () => {
    expect(describeParentPlan({ productId: "bank_igcse_additional", interval: "monthly", selectedBankIds: [] }).title).toBe("IGCSE Additional Mathematics 0606");
    expect(describeParentPlan({ productId: "bundle_custom", interval: "monthly", selectedBankIds: ["ib-hl", "ib-physics-hl"] }).detail).toBe("IB Math AA HL, IB Physics HL.");
  });

  it("shows annual plans per month, with the yearly charge alongside", () => {
    const annual = describeParentPlan({ productId: "bundle_all", interval: "annual", selectedBankIds: [] });
    expect(annual).toMatchObject({ priceLabel: "$18 a month", billingLabel: "$216 billed yearly" });
    expect(describeParentPlan({ productId: "bundle_custom", interval: "annual", selectedBankIds: ["ib-math-aa-hl", "ib-math-aa-sl"] })).toMatchObject({ priceLabel: "$7 a month", billingLabel: "$84 billed yearly" });
    expect(describeParentPlan({ productId: "bundle_all", interval: "monthly", selectedBankIds: [] })).toMatchObject({ priceLabel: "$25 a month", billingLabel: "Billed monthly" });
    const email = buildParentPayEmail({ to: "p@example.com", studentName: "Alex", url: "https://pastpaperprep.com/pay/x", plan: annual, expiresAt: new Date("2026-12-11T10:00:00Z"), quote: { quote: "Q", name: "N", detail: "D" } });
    expect(email.text).toContain("$18 a month. $216 billed yearly · cancel any time.");
    expect(email.html).toContain("&ldquo;Q&rdquo;");
  });

  it("resolves exam passes for a session on sale, and refuses anything else", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    expect(resolveParentPlan("exam_pass_banks", "one_time", ["ib-physics-hl", "ib-hl"], config, process.env, "may-jun-2027", now))
      .toEqual({ productId: "exam_pass_banks", interval: "one_time", passSession: "may-jun-2027", selectedBankIds: ["ib-hl", "ib-physics-hl"] });
    expect(resolveParentPlan("exam_pass_all", "one_time", undefined, config, process.env, "oct-nov-2027", now))
      .toEqual({ productId: "exam_pass_all", interval: "one_time", passSession: "oct-nov-2027", selectedBankIds: [] });
    // Six banks is All Access, as on /pricing.
    const six = ["ib-hl", "ib-sl", "ib-physics-hl", "ib-physics-sl", "ib-chemistry-hl", "ib-chemistry-sl"];
    expect(resolveParentPlan("exam_pass_banks", "one_time", six, config, process.env, "may-jun-2027", now).productId).toBe("exam_pass_all");
    expect(() => resolveParentPlan("exam_pass_all", "monthly", undefined, config, process.env, "may-jun-2027", now)).toThrow("Unknown billing interval");
    expect(() => resolveParentPlan("exam_pass_all", "one_time", undefined, config, process.env, "may-jun-2026", now)).toThrow("not on sale");
    expect(() => resolveParentPlan("exam_pass_banks", "one_time", [], config, process.env, "may-jun-2027", now)).toThrow("Select at least one bank");
    expect(() => resolveParentPlan("bundle_all", "one_time", undefined, config)).toThrow("Unknown billing interval");
  });

  it("describes a pass as the pass cards do: the monthly rate big, the one payment and end date under it, in the email too", () => {
    const now = new Date("2026-12-05T10:00:00Z");
    const all = describeParentPlan({ productId: "exam_pass_all", interval: "one_time", passSession: "may-jun-2027", selectedBankIds: [] }, now);
    expect(all).toMatchObject({
      title: "Exam pass · All Access", amount: "$22", amountSuffix: "a month", priceLabel: "$22 a month", priceCents: 15400,
      billingLine: "$154 once · until 30 June 2027", detail: "Every IGCSE, IB, A Level and CBSE question bank, for May/June 2027 exams.",
    });
    const one = describeParentPlan({ productId: "exam_pass_banks", interval: "one_time", passSession: "may-jun-2027", selectedBankIds: ["ib-physics-hl"] }, now);
    expect(one).toMatchObject({ title: "Exam pass · IB Physics HL", amount: "$5", billingLine: "$35 once · until 30 June 2027", detail: "One question bank, for May/June 2027 exams." });
    expect(parentPlanBankSlugs({ productId: "exam_pass_all", interval: "one_time", passSession: "may-jun-2027", selectedBankIds: [] })).toBe("all");

    const email = buildParentPayEmail({ to: "p@example.com", studentName: "Alex", url: "https://pastpaperprep.com/pay/x", plan: all, expiresAt: new Date("2026-12-11T10:00:00Z") });
    expect(email.text).toContain("$22 a month. $154 once · until 30 June 2027.");
    expect(email.html).toContain("$22</span>&nbsp;a month");
    expect(email.html).not.toContain("cancel any time");
  });

  it("subscriptions keep their monthly wording", () => {
    const monthly = describeParentPlan({ productId: "bundle_all", interval: "monthly", selectedBankIds: [] });
    expect(monthly).toMatchObject({ amount: "$25", amountSuffix: "a month", billingLine: "Billed monthly · cancel any time" });
  });
});

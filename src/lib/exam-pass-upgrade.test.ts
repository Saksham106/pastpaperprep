import { describe, expect, it } from "vitest";
import { ExamPassInputError, EXAM_PASS_SESSIONS } from "@/lib/exam-pass";
import {
  examPassCanAdd, examPassHolding, examPassUpgradeFromMetadata, examPassUpgradeMetadata, examPassUpgradeQuote, resolveExamPassUpgrade,
} from "@/lib/exam-pass-upgrade";
import type { AccessEntitlement } from "@/lib/access";

// 4 December 2026: 7 months left of a May/June 2027 pass. Seven months: 1 bank $35, 2 $63, 3 $84, All Access $154.
const NOW = new Date("2026-12-04T12:00:00Z");
const MAY_JUN = EXAM_PASS_SESSIONS.find((session) => session.id === "may-jun-2027")!;
const row = (overrides: Partial<AccessEntitlement> = {}) => ({
  productId: "exam_pass_banks", selectedBankIds: ["igcse", "ib-hl"], status: "active", startsAt: "2026-12-01T00:00:00Z", expiresAt: "2027-06-30T23:59:59+00:00", ...overrides,
}) as AccessEntitlement;
const holding = { ...examPassHolding([row()], NOW)!, paymentIntentId: "pi_pass" };

describe("exam pass upgrades", () => {
  it("reads the current pass, its sorted banks and its session from the entitlement row", () => {
    expect(examPassHolding([row()], NOW)).toEqual({ productId: "exam_pass_banks", bankIds: ["ib-hl", "igcse"], session: MAY_JUN });
    expect(examPassHolding([row({ expiresAt: "2026-11-30T23:59:59Z" })], NOW)).toBeNull();
    expect(examPassHolding([row({ expiresAt: "2027-05-01T00:00:00Z" })], NOW)).toBeNull();
    expect(examPassHolding([{ productId: "bundle_all", status: "active", startsAt: "2026-01-01T00:00:00Z", expiresAt: null } as AccessEntitlement], NOW)).toBeNull();
  });

  it("charges the difference for the months left at the same pass rates", () => {
    expect(examPassUpgradeQuote({ productId: "exam_pass_banks", bankIds: ["igcse"] }, { productId: "exam_pass_banks", bankIds: ["igcse", "ib-hl"] }, 5))
      .toEqual({ fromCents: 2500, toCents: 4500, amountCents: 2000 });
    const more = resolveExamPassUpgrade(holding, { tier: "banks", addBankIds: ["ib-sl"] }, NOW);
    expect(more).toMatchObject({ months: 7, fromCents: 6300, toCents: 8400, amountCents: 2100, to: { productId: "exam_pass_banks", bankIds: ["ib-hl", "ib-sl", "igcse"] } });
    expect(resolveExamPassUpgrade(holding, { tier: "all" }, NOW)).toMatchObject({ toCents: 15400, amountCents: 9100, to: { productId: "exam_pass_all", bankIds: [] } });
    // Six banks in all is All Access.
    expect(resolveExamPassUpgrade(holding, { tier: "banks", addBankIds: ["ib-sl", "ib-ai-hl", "ib-ai-sl", "igcse-additional"] }, NOW).to.productId).toBe("exam_pass_all");
  });

  it("refuses banks already in the pass, duplicates, unknown banks and passes that can't change", () => {
    for (const input of [{ tier: "banks", addBankIds: ["igcse"] }, { tier: "banks", addBankIds: ["ib-sl", "ib-sl"] }, { tier: "banks", addBankIds: ["made-up"] }, { tier: "banks", addBankIds: [] }, { tier: "all", addBankIds: ["ib-sl"] }, { tier: "x" }]) {
      expect(() => resolveExamPassUpgrade(holding, input, NOW)).toThrow(ExamPassInputError);
    }
    expect(() => resolveExamPassUpgrade({ ...holding, productId: "exam_pass_all", bankIds: [] }, { tier: "all" }, NOW)).toThrow(ExamPassInputError);
    // Once the session is off sale (15 June 2027), the pass is left as it is.
    expect(() => resolveExamPassUpgrade(holding, { tier: "all" }, new Date("2027-06-16T00:00:00Z"))).toThrow(ExamPassInputError);
    expect(examPassCanAdd(["igcse"], "2027-06-30T23:59:59.000Z", NOW)).toBe(true);
    expect(examPassCanAdd(["igcse"], "2027-06-30T23:59:59.000Z", new Date("2027-06-16T00:00:00Z"))).toBe(false);
    expect(examPassCanAdd([], "2027-06-30T23:59:59.000Z", NOW)).toBe(false);
    expect(examPassCanAdd(["igcse"], "2027-06-01T00:00:00.000Z", NOW)).toBe(false);
  });

  it("reads its own metadata back on the webhook side and rejects tampering", () => {
    const upgrade = resolveExamPassUpgrade(holding, { tier: "banks", addBankIds: ["ib-sl"] }, NOW);
    const metadata = examPassUpgradeMetadata(upgrade, "user_1", "intent-1");
    expect(metadata).toEqual({
      user_id: "user_1", purchase_type: "exam_pass_upgrade", product_id: "exam_pass_banks", selected_bank_ids: "[\"ib-hl\",\"ib-sl\",\"igcse\"]",
      from_product_id: "exam_pass_banks", from_bank_ids: "[\"ib-hl\",\"igcse\"]", base_payment_intent_id: "pi_pass", pass_session: "may-jun-2027", pass_months: "7", billing_intent_id: "intent-1",
    });
    expect(examPassUpgradeFromMetadata(metadata, "user_1", NOW)).toEqual(upgrade);
    for (const bad of [
      { ...metadata, user_id: "user_2" },
      { ...metadata, from_bank_ids: "[\"igcse\",\"ib-hl\"]" },
      { ...metadata, selected_bank_ids: "[\"ib-sl\",\"igcse\"]" },
      { ...metadata, selected_bank_ids: "[\"ib-hl\",\"igcse\"]" },
      { ...metadata, pass_months: "6" },
      { ...metadata, from_product_id: "exam_pass_all" },
      { ...metadata, product_id: "exam_pass_all" },
      { ...metadata, base_payment_intent_id: "" },
      { ...metadata, base_payment_intent_id: "cs_123" },
    ]) expect(examPassUpgradeFromMetadata(bad, "user_1", NOW)).toBeNull();
    expect(examPassUpgradeFromMetadata(metadata, "user_1", new Date("2027-02-01T00:00:00Z"))).toBeNull();
  });
});

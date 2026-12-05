import { describe, expect, it } from "vitest";
import {
  EXAM_PASS_SESSIONS, ExamPassInputError, examPassFromMetadata, examPassMetadata, examPassMonthlyCents, examPassMonths,
  examPassPriceSummary, examPassSession, examPassSessionsOnSale, formatExamPassDate, resolveExamPass,
} from "@/lib/exam-pass";
import { priceForBankCount } from "@/lib/pricing-model";

const NOW = new Date("2026-12-04T12:00:00Z");
const USER = "00000000-0000-4000-8000-000000000001";
const MAY_2027 = examPassSession("may-jun-2027")!;

describe("exam pass monthly rates", () => {
  it("are the annual plan's monthly rates: $4, then +$3 a bank, $18 for All Access", () => {
    expect([1, 2, 3, 4, 5].map(examPassMonthlyCents)).toEqual([400, 700, 1000, 1300, 1600]);
    expect(examPassMonthlyCents("all")).toBe(1800);
    expect(examPassMonthlyCents(6)).toBe(1800);
    for (const count of [1, 2, 3, 4, 5, 6]) expect(examPassMonthlyCents(count) * 12).toBe(priceForBankCount("annual", count));
    expect(() => examPassMonthlyCents(0)).toThrow(ExamPassInputError);
  });
  it("summarises the rates in one line", () => {
    expect(examPassPriceSummary()).toBe("$4 a month for one bank, +$3 a month per extra bank, or $18 a month for All Access, paid once for the months until your exams (the annual-plan rate, with no renewal)");
  });
});

describe("months left", () => {
  it.each([
    ["2026-12-04T12:00:00Z", 7],
    ["2027-01-31T00:00:00Z", 6],
    ["2027-02-15T00:00:00Z", 5],
    ["2027-05-30T23:00:00Z", 2],
    ["2027-05-31T00:00:00Z", 2],
    ["2027-06-01T00:00:00Z", 1],
    ["2027-06-14T00:00:00Z", 1],
  ])("counts part months as whole ones (%s → %i)", (at, months) => {
    expect(examPassMonths(MAY_2027, new Date(at))).toBe(months);
  });
  it("reaches about 31 months for May/June 2029 in December 2026", () => {
    expect(examPassMonths(examPassSession("may-jun-2029")!, NOW)).toBe(31);
  });
});

describe("exam pass sessions", () => {
  it("sells every session from May/June 2027 to May/June 2029 now, each until two weeks before it ends", () => {
    expect(examPassSessionsOnSale(NOW).map((s) => s.id)).toEqual(["may-jun-2027", "oct-nov-2027", "may-jun-2028", "oct-nov-2028", "may-jun-2029"]);
    expect(examPassSessionsOnSale(new Date("2027-06-20T00:00:00Z")).map((s) => s.id)).toEqual(["oct-nov-2027", "may-jun-2028", "oct-nov-2028", "may-jun-2029"]);
    expect(examPassSessionsOnSale(new Date("2029-06-15T00:00:00Z"))).toEqual([]);
  });
  it("ends access on month-end dates shown in copy", () => {
    expect(EXAM_PASS_SESSIONS.map((s) => formatExamPassDate(s.accessUntil))).toEqual(["30 June 2027", "30 November 2027", "30 June 2028", "30 November 2028", "30 June 2029"]);
  });
});

describe("resolveExamPass", () => {
  it("prices a sorted bank selection for the months left", () => {
    const pass = resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["ib-sl", "igcse"] }, NOW);
    expect(pass).toMatchObject({ tier: "banks", productId: "exam_pass_banks", bankIds: ["ib-sl", "igcse"], months: 7, monthlyCents: 700, amountCents: 4900, currency: "usd" });
    expect(pass.session.accessUntil).toBe("2027-06-30T23:59:59.000Z");
  });
  it("charges less the later you buy", () => {
    const one = (at: string) => resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse"] }, new Date(at)).amountCents;
    expect([one("2026-12-04T12:00:00Z"), one("2027-02-15T00:00:00Z"), one("2027-05-20T00:00:00Z")]).toEqual([2800, 2000, 800]);
  });
  it("prices a later session for more months", () => {
    expect(resolveExamPass({ tier: "all", session: "may-jun-2029" }, NOW)).toMatchObject({ months: 31, monthlyCents: 1800, amountCents: 55800 });
  });
  it("turns six or more banks into All Access", () => {
    const pass = resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl"] }, NOW);
    expect(pass).toMatchObject({ tier: "all", productId: "exam_pass_all", bankIds: [], amountCents: 12600 });
  });
  it("sells All Access with no banks", () => {
    expect(resolveExamPass({ tier: "all", session: "may-jun-2027" }, NOW).amountCents).toBe(12600);
  });
  it.each([
    [{ tier: "banks", session: "may-jun-2027", bankIds: [] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "igcse"] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: ["not-a-bank"] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: "igcse" }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: [1] }],
    [{ tier: "all", session: "may-jun-2027", bankIds: ["igcse"] }],
    [{ tier: "gold", session: "may-jun-2027", bankIds: ["igcse"] }],
    [{ tier: "banks", session: "may-jun-2030", bankIds: ["igcse"] }],
    [{ tier: "banks", session: null, bankIds: ["igcse"] }],
  ])("rejects %j", (input) => {
    expect(() => resolveExamPass(input, NOW)).toThrow(ExamPassInputError);
  });
  it("stops selling a session two weeks before it ends", () => {
    expect(() => resolveExamPass({ tier: "all", session: "may-jun-2027" }, new Date("2027-06-15T00:00:00Z"))).toThrow(ExamPassInputError);
  });
});

describe("exam pass metadata", () => {
  it("round-trips through Checkout metadata, even after the session stops selling", () => {
    const pass = resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "ib-hl"] }, NOW);
    const metadata = examPassMetadata(pass, USER, "intent");
    expect(metadata).toEqual({ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: "[\"ib-hl\",\"igcse\"]", billing_intent_id: "intent" });
    expect(examPassFromMetadata(metadata, USER, NOW)).toEqual(pass);
    const all = resolveExamPass({ tier: "all", session: "may-jun-2027" }, NOW);
    expect(examPassFromMetadata(examPassMetadata(all, USER, "i"), USER, NOW)).toEqual(all);
  });
  it("checks the charged months against when Stripe created the session, with a few minutes' slack", () => {
    // Priced at 23:58 on 31 January (6 months left); Stripe stamps the session at 00:01 on 1 February (5 months left).
    const pass = resolveExamPass({ tier: "all", session: "may-jun-2027" }, new Date("2027-01-31T23:58:00Z"));
    expect(pass.months).toBe(6);
    const metadata = examPassMetadata(pass, USER, "i");
    expect(examPassFromMetadata(metadata, USER, new Date("2027-02-01T00:01:00Z"))).toEqual(pass);
    // A month's difference is never clock skew.
    expect(examPassFromMetadata(metadata, USER, new Date("2027-03-01T00:00:00Z"))).toBeNull();
    expect(examPassFromMetadata({ ...metadata, pass_months: "5" }, USER, new Date("2027-01-15T00:00:00Z"))).toBeNull();
  });
  it.each([
    [{ user_id: "someone-else", purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "7" }],
    [{ user_id: USER, purchase_type: "lifetime", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "7" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "nope", pass_months: "7" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "07" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "8" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: "[]" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: "[\"igcse\",\"ib-hl\"]" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", pass_months: "7", selected_bank_ids: "not json" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "bundle_all", pass_session: "may-jun-2027", pass_months: "7" }],
    [null], [[]], ["text"],
  ])("rejects %j", (metadata) => {
    expect(examPassFromMetadata(metadata, USER, NOW)).toBeNull();
  });
});

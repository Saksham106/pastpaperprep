import { describe, expect, it } from "vitest";
import {
  EXAM_PASS_SESSIONS, ExamPassInputError, examPassFromMetadata, examPassMetadata, examPassPriceCents,
  examPassSessionsOnSale, formatExamPassDate, resolveExamPass,
} from "@/lib/exam-pass";

const NOW = new Date("2026-12-04T12:00:00Z");
const USER = "00000000-0000-4000-8000-000000000001";

describe("exam pass prices", () => {
  it("charges $29 for one bank, +$20 per extra bank, $129 for All Access", () => {
    expect([1, 2, 3, 4, 5].map(examPassPriceCents)).toEqual([2900, 4900, 6900, 8900, 10900]);
    expect(examPassPriceCents("all")).toBe(12900);
    expect(examPassPriceCents(6)).toBe(12900);
    expect(() => examPassPriceCents(0)).toThrow(ExamPassInputError);
  });
});

describe("exam pass sessions", () => {
  it("sells only May/June 2027 in December 2026 and both from 1 April 2027", () => {
    expect(examPassSessionsOnSale(NOW).map((s) => s.id)).toEqual(["may-jun-2027"]);
    expect(examPassSessionsOnSale(new Date("2027-04-02T00:00:00Z")).map((s) => s.id)).toEqual(["may-jun-2027", "oct-nov-2027"]);
    expect(examPassSessionsOnSale(new Date("2027-06-20T00:00:00Z")).map((s) => s.id)).toEqual(["oct-nov-2027"]);
  });
  it("ends access on month-end dates shown in copy", () => {
    expect(EXAM_PASS_SESSIONS.map((s) => formatExamPassDate(s.accessUntil))).toEqual(["30 June 2027", "30 November 2027"]);
  });
});

describe("resolveExamPass", () => {
  it("prices a sorted bank selection", () => {
    const pass = resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["ib-sl", "igcse"] }, NOW);
    expect(pass).toMatchObject({ tier: "banks", productId: "exam_pass_banks", bankIds: ["ib-sl", "igcse"], amountCents: 4900, currency: "usd" });
    expect(pass.session.accessUntil).toBe("2027-06-30T23:59:59.000Z");
  });
  it("turns six or more banks into All Access", () => {
    const pass = resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "igcse-additional", "ib-hl", "ib-sl", "ib-ai-hl", "ib-ai-sl"] }, NOW);
    expect(pass).toMatchObject({ tier: "all", productId: "exam_pass_all", bankIds: [], amountCents: 12900 });
  });
  it("sells All Access with no banks", () => {
    expect(resolveExamPass({ tier: "all", session: "may-jun-2027" }, NOW).amountCents).toBe(12900);
  });
  it.each([
    [{ tier: "banks", session: "may-jun-2027", bankIds: [] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "igcse"] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: ["not-a-bank"] }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: "igcse" }],
    [{ tier: "banks", session: "may-jun-2027", bankIds: [1] }],
    [{ tier: "all", session: "may-jun-2027", bankIds: ["igcse"] }],
    [{ tier: "gold", session: "may-jun-2027", bankIds: ["igcse"] }],
    [{ tier: "banks", session: "oct-nov-2027", bankIds: ["igcse"] }],
    [{ tier: "banks", session: "may-jun-2028", bankIds: ["igcse"] }],
    [{ tier: "banks", session: null, bankIds: ["igcse"] }],
  ])("rejects %j", (input) => {
    expect(() => resolveExamPass(input, NOW)).toThrow(ExamPassInputError);
  });
});

describe("exam pass metadata", () => {
  it("round-trips through Checkout metadata, even after the session stops selling", () => {
    const pass = resolveExamPass({ tier: "banks", session: "may-jun-2027", bankIds: ["igcse", "ib-hl"] }, NOW);
    const metadata = examPassMetadata(pass, USER, "intent");
    expect(metadata).toEqual({ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", selected_bank_ids: "[\"ib-hl\",\"igcse\"]", billing_intent_id: "intent" });
    expect(examPassFromMetadata(metadata, USER)).toEqual(pass);
    const all = resolveExamPass({ tier: "all", session: "may-jun-2027" }, NOW);
    expect(examPassFromMetadata(examPassMetadata(all, USER, "i"), USER)).toEqual(all);
  });
  it.each([
    [{ user_id: "someone-else", purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027" }],
    [{ user_id: USER, purchase_type: "lifetime", product_id: "exam_pass_all", pass_session: "may-jun-2027" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "nope" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_all", pass_session: "may-jun-2027", selected_bank_ids: "[]" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", selected_bank_ids: "[\"igcse\",\"ib-hl\"]" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "exam_pass_banks", pass_session: "may-jun-2027", selected_bank_ids: "not json" }],
    [{ user_id: USER, purchase_type: "exam_pass", product_id: "bundle_all", pass_session: "may-jun-2027" }],
    [null], [[]], ["text"],
  ])("rejects %j", (metadata) => {
    expect(examPassFromMetadata(metadata, USER)).toBeNull();
  });
});

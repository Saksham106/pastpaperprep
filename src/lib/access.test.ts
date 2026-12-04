import { describe, expect, it } from "vitest";
import {
  FREE_QUESTION_YEARS,
  PREVIEW_QUESTION_IDS,
  canExportPdf,
  canViewAnswer,
  canViewQuestionAsset,
  hasBankAccess,
  isPreviewQuestion,
  questionYear,
  type AccessEntitlement,
} from "@/lib/access";

const now = new Date("2026-08-25T18:00:00.000Z");

function entitlement(
  productId: AccessEntitlement["productId"],
  overrides: Partial<AccessEntitlement> = {},
): AccessEntitlement {
  return {
    productId,
    status: "active",
    startsAt: "2026-08-01T18:00:00.000Z",
    expiresAt: "2026-09-25T18:00:00.000Z",
    ...overrides,
  };
}

describe("bank access", () => {
  it("grants only the purchased bank", () => {
    const entitlements = [entitlement("bank_ib_sl")];

    expect(hasBankAccess("ib-sl", entitlements, now)).toBe(true);
    expect(hasBankAccess("ib-hl", entitlements, now)).toBe(false);
    expect(hasBankAccess("igcse", entitlements, now)).toBe(false);
  });

  it("grants every bank for the all-access bundle", () => {
    const entitlements = [entitlement("bundle_all")];

    expect(hasBankAccess("ib-sl", entitlements, now)).toBe(true);
    expect(hasBankAccess("ib-hl", entitlements, now)).toBe(true);
    expect(hasBankAccess("igcse", entitlements, now)).toBe(true);
  });

  it("grants lifetime access to every current bank through the canonical access resolver", () => {
    const lifetime = entitlement("lifetime_all_access", { expiresAt: null });
    expect(hasBankAccess("ib-sl", [lifetime], now)).toBe(true);
    expect(hasBankAccess("ib-physics-sl", [lifetime], now)).toBe(true);
    expect(hasBankAccess("igcse-coordinated-sciences-0654", [lifetime], now)).toBe(true);
    expect(hasBankAccess("ib-sl", [entitlement("lifetime_all_access", { status: "revoked", expiresAt: null })], now)).toBe(false);
  });

  it("grants an exam pass until its session end date", () => {
    const all = entitlement("exam_pass_all", { expiresAt: "2026-09-01T00:00:00.000Z" });
    expect(hasBankAccess("ib-physics-sl", [all], now)).toBe(true);
    expect(hasBankAccess("ib-physics-sl", [all], new Date("2026-09-01T00:00:01.000Z"))).toBe(false);
    const banks = entitlement("exam_pass_banks", { selectedBankIds: ["ib-sl", "igcse"] });
    expect(hasBankAccess("ib-sl", [banks], now)).toBe(true);
    expect(hasBankAccess("ib-hl", [banks], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("exam_pass_banks", { selectedBankIds: ["ib-sl"], status: "revoked" })], now)).toBe(false);
  });

  it("grants only the canonical banks stored on a custom bundle", () => {
    const custom = entitlement("bundle_custom", { selectedBankIds: ["ib-sl", "igcse"] });

    expect(hasBankAccess("ib-sl", [custom], now)).toBe(true);
    expect(hasBankAccess("igcse", [custom], now)).toBe(true);
    expect(hasBankAccess("ib-hl", [custom], now)).toBe(false);
  });

  it("grants only the related banks for subject-pair bundles", () => {
    expect(hasBankAccess("igcse", [entitlement("bundle_igcse")], now)).toBe(true);
    expect(hasBankAccess("igcse-additional", [entitlement("bundle_igcse")], now)).toBe(true);
    expect(hasBankAccess("ib-hl", [entitlement("bundle_ib_aa")], now)).toBe(true);
    expect(hasBankAccess("ib-sl", [entitlement("bundle_ib_aa")], now)).toBe(true);
    expect(hasBankAccess("ib-ai-hl", [entitlement("bundle_ib_ai")], now)).toBe(true);
    expect(hasBankAccess("ib-ai-sl", [entitlement("bundle_ib_ai")], now)).toBe(true);
    expect(hasBankAccess("ib-ai-hl", [entitlement("bundle_ib_aa")], now)).toBe(false);
    expect(hasBankAccess("ib-chemistry-hl", [entitlement("bundle_ib_chemistry")], now)).toBe(true);
    expect(hasBankAccess("ib-chemistry-sl", [entitlement("bundle_ib_chemistry")], now)).toBe(true);
    expect(hasBankAccess("ib-biology-hl", [entitlement("bundle_ib_biology")], now)).toBe(true);
    expect(hasBankAccess("ib-biology-sl", [entitlement("bundle_ib_biology")], now)).toBe(true);
    expect(hasBankAccess("ib-biology-hl", [entitlement("bundle_ib_ai")], now)).toBe(false);
  });

  it("rejects expired, revoked, and unrelated entitlements", () => {
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_sl", { expiresAt: now.toISOString() })], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_sl", { startsAt: "2026-08-26T18:00:00.000Z" })], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_sl", { startsAt: null })], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_sl", { startsAt: "not-a-date" })], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_sl", { expiresAt: "not-a-date" })], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_sl", { status: "revoked" })], now)).toBe(false);
    expect(hasBankAccess("ib-sl", [entitlement("bank_ib_hl")], now)).toBe(false);
  });
});

describe("preview and premium actions", () => {
  it("makes reviewed older years free while keeping newer years paid", () => {
    expect(FREE_QUESTION_YEARS).toEqual({
      igcse: [2016, 2017, 2018],
      "igcse-additional": [2016, 2017, 2018],
      "ib-hl": [2017],
      "ib-sl": [2017],
      "ib-ai-hl": [2021],
      "ib-ai-sl": [2021],
      "ib-chemistry-hl": [2016, 2017, 2018, 2019, 2020],
      "ib-chemistry-sl": [2016, 2017, 2018, 2019, 2020],
      "ib-physics-hl": [2016, 2017, 2018, 2019, 2020],
      "ib-physics-sl": [2016, 2017, 2018, 2019, 2020],
      "ib-biology-hl": [2016, 2017, 2018, 2019, 2020],
      "ib-biology-sl": [2016, 2017, 2018, 2019, 2020],
    });
    expect(isPreviewQuestion("igcse", "0580-2018-june-22-q1")).toBe(true);
    expect(isPreviewQuestion("igcse", "0580-2019-june-22-q1")).toBe(false);
    expect(isPreviewQuestion("igcse-additional", "0606-2018-june-22-q1")).toBe(true);
    expect(isPreviewQuestion("igcse-additional", "0606-2019-june-22-q1")).toBe(false);
    expect(isPreviewQuestion("ib-hl", "2017-may-tz1-p1-q1")).toBe(true);
    expect(isPreviewQuestion("ib-hl", "2018-may-tz1-p1-q1")).toBe(false);
    expect(isPreviewQuestion("ib-sl", "2017-may-p1-tz1-q1")).toBe(true);
    expect(isPreviewQuestion("ib-ai-hl", "2021-may-tz1-p1-q1")).toBe(true);
    expect(isPreviewQuestion("ib-ai-sl", "2022-may-tz1-p1-q1")).toBe(false);
    expect(isPreviewQuestion("ib-chemistry-hl", "2020-november-tz0-hl-p1-q1")).toBe(true);
    expect(isPreviewQuestion("ib-biology-hl", "2020-november-tz0-hl-p1-q1")).toBe(true);
    expect(isPreviewQuestion("ib-biology-sl", "2021-may-tz1-sl-p1-q1")).toBe(false);
    expect(isPreviewQuestion("ib-physics-hl", "2016-may-tz1-hl-p1-q1")).toBe(true);
    expect(isPreviewQuestion("igcse-biology-0610", "0610-2019-s-21-q1")).toBe(true);
    expect(isPreviewQuestion("igcse-biology-0610", "0610-2022-s-21-q1")).toBe(false);
    expect(isPreviewQuestion("igcse-coordinated-sciences-0654", "0654-2020-summer-21-q1")).toBe(true);
    expect(isPreviewQuestion("igcse-computer-science-0478", "0478-2021-s-12-q1")).toBe(true);
    expect(isPreviewQuestion("igcse-computer-science-0478", "0478-2022-s-12-q1")).toBe(false);
    expect(isPreviewQuestion("ib-computer-science-hl", "ib-cs-2020-november-hl-p1-q1")).toBe(true);
    expect(isPreviewQuestion("ib-computer-science-hl", "ib-cs-2021-may-hl-p1-tz1-q1")).toBe(false);
  });

  it("reads the year from every question id form", () => {
    expect(questionYear("0478-2019-s-12-q1")).toBe(2019);
    expect(questionYear("ib-cs-2019-may-hl-p1-q1")).toBe(2019);
    expect(questionYear("2016-may-tz1-hl-p1-q1")).toBe(2016);
    expect(questionYear("ib-cs-x")).toBeNull();
  });

  it("allows the explicit public sample questions and answers", () => {
    const previewId = PREVIEW_QUESTION_IDS["ib-sl"][0];

    expect(canViewQuestionAsset("ib-sl", previewId, [], now)).toBe(true);
    expect(canViewAnswer("ib-sl", previewId, [], now)).toBe(true);
  });

  it("does not make arbitrary questions public", () => {
    expect(canViewQuestionAsset("ib-sl", "not-a-preview", [], now)).toBe(false);
    expect(canViewAnswer("ib-sl", "not-a-preview", [], now)).toBe(false);
  });

  it("requires paid bank access for PDF export", () => {
    expect(canExportPdf("ib-hl", [], now)).toBe(false);
    expect(canExportPdf("ib-hl", [entitlement("bank_ib_hl")], now)).toBe(true);
    expect(canExportPdf("ib-hl", [entitlement("bundle_all")], now)).toBe(true);
  });
});

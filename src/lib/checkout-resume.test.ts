import { describe, expect, it } from "vitest";
import { checkoutPlanSummary, findResumableCheckout, RESUME_MIN_AGE_SECONDS, RESUME_WINDOW_SECONDS, selectionFromIntent } from "@/lib/checkout-resume";

const USER = "11111111-1111-4111-8111-111111111111";
const NOW = 1_800_000_000;
const KNOWN = new Set(["igcse", "ib-hl", "ib-physics-hl", "ib-chemistry-hl", "ib-sl", "ib-ai-hl", "ib-biology-hl"]);
const SIX = ["ib-ai-hl", "ib-chemistry-hl", "ib-hl", "ib-physics-hl", "ib-sl", "igcse"];
const cancelUrl = (banks: string[], interval = "annual") => `https://pastpaperprep.com/pricing?interval=${interval}&product=bundle_custom&banks=${banks.join("%2C")}&checkout=cancelled`;
const BANKS = [{ slug: "igcse", shortName: "Mathematics 0580" }, { slug: "ib-physics-hl", shortName: "Physics HL" }] as const;

const session = (overrides: Record<string, unknown> = {}, metadata: Record<string, string> = {}) => ({
  id: "cs_live_a1b2c3d4e5f6",
  status: "expired",
  mode: "subscription",
  created: NOW - 3_600,
  metadata: { user_id: USER, product_id: "bank_igcse", billing_interval: "monthly", ...metadata },
  ...overrides,
});
const find = (sessions: ReturnType<typeof session>[]) => findResumableCheckout(sessions, { userId: USER, nowSeconds: NOW, knownBankIds: KNOWN });

describe("findResumableCheckout", () => {
  it("offers the latest unpaid subscription checkout with the plan it was for", () => {
    expect(find([session()])).toEqual({ sessionId: "cs_live_a1b2c3d4e5f6", startedAt: new Date((NOW - 3_600) * 1000).toISOString(), interval: "monthly", productId: "bank_igcse" });
  });

  it("also offers a session that is still open once it is 15 minutes old", () => {
    expect(find([session({ status: "open" })])?.productId).toBe("bank_igcse");
    expect(find([session({ status: "open", created: NOW - RESUME_MIN_AGE_SECONDS + 60 })])).toBeNull();
  });

  it("offers nothing after 7 days", () => {
    expect(find([session({ created: NOW - RESUME_WINDOW_SECONDS - 1 })])).toBeNull();
  });

  it("offers nothing once a newer checkout completed", () => {
    expect(find([session(), session({ id: "cs_live_newer000001", status: "complete", created: NOW - 600 })])).toBeNull();
  });

  it("keeps the exact picks of a six-bank builder plan that billed as All Access", () => {
    const promoted = session({ cancel_url: cancelUrl(SIX) }, { product_id: "bundle_all", billing_interval: "annual" });
    expect(find([promoted])).toMatchObject({ productId: "bundle_custom", interval: "annual", selectedBankIds: SIX });
  });

  it("treats a plain All Access checkout, or a return link it can't trust, as All Access", () => {
    const allAccess = { product_id: "bundle_all", billing_interval: "annual" };
    expect(find([session({ cancel_url: "https://pastpaperprep.com/pricing?interval=annual&product=bundle_all&checkout=cancelled" }, allAccess)])).toMatchObject({ productId: "bundle_all" });
    expect(find([session({ cancel_url: cancelUrl([...SIX.slice(0, 5), "unknown-bank"]) }, allAccess)])?.selectedBankIds).toBeUndefined();
    expect(find([session({ cancel_url: cancelUrl(SIX, "monthly") }, allAccess)])?.productId).toBe("bundle_all");
  });

  it("uses the newest abandoned checkout when there are several", () => {
    const older = session({ created: NOW - 7_200 }, { product_id: "bundle_all", billing_interval: "annual" });
    expect(find([older, session({ id: "cs_live_newer000001" })])).toMatchObject({ sessionId: "cs_live_newer000001", productId: "bank_igcse" });
  });

  it("ignores other accounts, Lifetime and credit packs", () => {
    expect(find([session({}, { user_id: "someone-else" })])).toBeNull();
    expect(find([session({ mode: "payment" }, { purchase_type: "lifetime" })])).toBeNull();
    expect(find([session({}, { purchase_type: "helper_credits" })])).toBeNull();
    expect(find([session({}, { parent_link_id: "link-1" })])).toBeNull();
  });

  it("keeps a builder selection and drops unknown or malformed banks", () => {
    const custom = { product_id: "bundle_custom", billing_interval: "annual" };
    expect(find([session({}, { ...custom, selected_bank_ids: JSON.stringify(["ib-physics-hl", "ib-hl"]) })])).toMatchObject({ productId: "bundle_custom", interval: "annual", selectedBankIds: ["ib-hl", "ib-physics-hl"] });
    expect(find([session({}, { ...custom, selected_bank_ids: JSON.stringify(["ib-hl", "not-a-bank"]) })])).toBeNull();
    expect(find([session({}, { ...custom, selected_bank_ids: "not json" })])).toBeNull();
    expect(find([session({}, { ...custom, selected_bank_ids: JSON.stringify(["ib-hl"]) })])).toBeNull();
  });

  it("never offers grandfathered fixed bundles or a malformed session id", () => {
    expect(find([session({}, { product_id: "bundle_igcse" })])).toBeNull();
    expect(find([session({ id: "cs_live_../x" })])).toBeNull();
  });
});

describe("selectionFromIntent", () => {
  it("maps the pricing URL selection to the checkout the button would start", () => {
    expect(selectionFromIntent({ initialInterval: "annual", initialProductId: "bundle_all" })).toEqual({ interval: "annual", productId: "bundle_all" });
    expect(selectionFromIntent({ initialInterval: "monthly", initialBankIds: ["ib-physics-hl"] })).toEqual({ interval: "monthly", productId: "bank_ib_physics_hl" });
    expect(selectionFromIntent({ initialInterval: "monthly", initialBankIds: ["ib-physics-hl", "ib-hl"] })).toEqual({ interval: "monthly", productId: "bundle_custom", selectedBankIds: ["ib-hl", "ib-physics-hl"] });
    expect(selectionFromIntent({ initialInterval: "monthly", initialProductId: "bundle_ib_aa" })).toBeNull();
    expect(selectionFromIntent({ initialInterval: "monthly" })).toBeNull();
  });
});

describe("checkoutPlanSummary", () => {
  it("names the plan with today's site price", () => {
    expect(checkoutPlanSummary({ interval: "monthly", productId: "bank_ib_physics_hl" }, BANKS)).toEqual({ label: "Physics HL", price: "$6/mo" });
    expect(checkoutPlanSummary({ interval: "annual", productId: "bundle_custom", selectedBankIds: ["igcse", "ib-hl", "ib-physics-hl"] }, BANKS)).toEqual({ label: "3 banks", price: "$10/mo", billedYearly: true });
    expect(checkoutPlanSummary({ interval: "monthly", productId: "bundle_all" }, BANKS)).toEqual({ label: "All Access", price: "$25/mo" });
    expect(checkoutPlanSummary({ interval: "monthly", productId: "bank_ib_hl" }, BANKS)).toBeNull();
  });
});

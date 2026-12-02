import { beforeEach, describe, expect, it, vi } from "vitest";

// No-banner mode (ANALYTICS_CONSENT_REQUIRED = false, the live setting): browser and server treat every visitor as opted in.
vi.mock("server-only", () => ({}));
const getUserById = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ auth: { admin: { getUserById } } }) }));
const posthog = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn(), get_distinct_id: vi.fn(), identify: vi.fn(), reset: vi.fn(), opt_in_capturing: vi.fn(), opt_out_capturing: vi.fn() }));
vi.mock("posthog-js", () => ({ default: posthog }));

describe("analytics with no consent banner", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    posthog.init.mockImplementation(() => posthog);
    document.cookie = "ppp_analytics_consent=v2.rejected; Path=/";
  });

  it("starts the full browser layer and links the account with its email without a consent cookie", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test_project_token");
    const analytics = await import("@/lib/product-analytics");
    await analytics.initializeConsentedAnalytics();
    await analytics.setProductAnalyticsIdentity("user-a", false, "student@example.com");
    expect(posthog.init).toHaveBeenCalledWith("phc_test_project_token", expect.objectContaining({ persistence: "localStorage+cookie", person_profiles: "identified_only" }), "consented");
    expect(posthog.opt_in_capturing).toHaveBeenCalled();
    expect(posthog.identify).toHaveBeenCalledWith("account:user-a", { is_operator: false, email: "student@example.com" });
    analytics.trackProductEvent("question_reveal", { bank: "igcse" });
    await vi.waitFor(() => expect(posthog.capture).toHaveBeenCalledWith("consented_question_reveal", { bank: "igcse" }));
  });

  const consentedCaptures = () => posthog.capture.mock.calls.filter(([name]) => String(name).startsWith("consented_"));
  const order = (mock: { mock: { invocationCallOrder: number[] } }, index = 0) => mock.mock.invocationCallOrder[index];

  it("holds full-layer events from page start until the account is known, keeping their time", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test_project_token");
    const analytics = await import("@/lib/product-analytics");
    // SiteTelemetry starts the baseline on mount (two concurrent first imports of a mocked module race in vitest).
    await analytics.initializeProductAnalytics();
    analytics.trackProductEvent("question_reveal", { bank: "igcse" });
    await analytics.initializeConsentedAnalytics();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(consentedCaptures()).toHaveLength(0);
    await analytics.setProductAnalyticsIdentity("user-a", false, "student@example.com");
    expect(consentedCaptures()).toEqual([["consented_question_reveal", { bank: "igcse" }, { timestamp: expect.any(Date) }]]);
    expect(order(posthog.identify)).toBeLessThan(posthog.capture.mock.invocationCallOrder.at(-1)!);
  });

  it("resets a restored account on a signed-out reload (A to guest)", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test_project_token");
    posthog.get_distinct_id.mockReturnValue("account:user-a");
    const analytics = await import("@/lib/product-analytics");
    await analytics.initializeProductAnalytics();
    analytics.trackProductEvent("pageview_like", { path: "/" });
    await analytics.initializeConsentedAnalytics();
    await analytics.setProductAnalyticsIdentity(null);
    expect(posthog.reset).toHaveBeenCalledWith(true);
    expect(posthog.identify).not.toHaveBeenCalled();
    expect(order(posthog.reset)).toBeLessThan(posthog.capture.mock.invocationCallOrder.at(-1)!);
  });

  it("sends events from an account switch under the new account only (A to B)", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test_project_token");
    const analytics = await import("@/lib/product-analytics");
    await analytics.initializeConsentedAnalytics();
    await analytics.setProductAnalyticsIdentity("user-a", false, "a@example.com");
    posthog.get_distinct_id.mockReturnValue("account:user-a");
    posthog.capture.mockClear(); posthog.identify.mockClear(); posthog.reset.mockClear();
    analytics.beginProductAnalyticsIdentityChange();
    analytics.trackProductEvent("checkout_start");
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(consentedCaptures()).toHaveLength(0);
    await analytics.setProductAnalyticsIdentity("user-b", false, "b@example.com");
    expect(posthog.identify).toHaveBeenCalledWith("account:user-b", { is_operator: false, email: "b@example.com" });
    expect(order(posthog.reset)).toBeLessThan(order(posthog.identify));
    const captureIndex = posthog.capture.mock.calls.findIndex(([name]) => name === "consented_checkout_start");
    expect(posthog.capture.mock.invocationCallOrder[captureIndex]).toBeGreaterThan(order(posthog.identify));
  });

  it("releases held events under the current identity when the account can't be looked up", async () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test_project_token");
    const analytics = await import("@/lib/product-analytics");
    await analytics.initializeConsentedAnalytics();
    analytics.trackProductEvent("question_reveal");
    await analytics.keepProductAnalyticsIdentity();
    expect(consentedCaptures()).toHaveLength(1);
    expect(posthog.reset).not.toHaveBeenCalled();
    expect(posthog.identify).not.toHaveBeenCalled();
  });

  it("links server events to every account without looking up a stored choice", async () => {
    const { hasCurrentConsent } = await import("@/lib/server-conversion-analytics");
    await expect(hasCurrentConsent("auth-user-123")).resolves.toBe(true);
    await expect(hasCurrentConsent("")).resolves.toBe(false);
    expect(getUserById).not.toHaveBeenCalled();
  });
});

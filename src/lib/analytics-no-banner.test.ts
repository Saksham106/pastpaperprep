import { beforeEach, describe, expect, it, vi } from "vitest";

// No-banner mode (ANALYTICS_CONSENT_REQUIRED = false, the live setting): browser and server treat every visitor as opted in.
vi.mock("server-only", () => ({}));
const getUserById = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ auth: { admin: { getUserById } } }) }));
const posthog = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn(), identify: vi.fn(), reset: vi.fn(), opt_in_capturing: vi.fn(), opt_out_capturing: vi.fn() }));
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

  it("links server events to every account without looking up a stored choice", async () => {
    const { hasCurrentConsent } = await import("@/lib/server-conversion-analytics");
    await expect(hasCurrentConsent("auth-user-123")).resolves.toBe(true);
    await expect(hasCurrentConsent("")).resolves.toBe(false);
    expect(getUserById).not.toHaveBeenCalled();
  });
});

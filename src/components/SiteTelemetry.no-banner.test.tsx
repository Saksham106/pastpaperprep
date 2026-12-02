import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANALYTICS_CONSENT_REQUIRED } from "@/lib/analytics-consent";

// No-banner mode (ANALYTICS_CONSENT_REQUIRED = false, the live setting): everyone gets the full analytics layer.
const { getUser, authListener, initialize, initializeOptional, disable, identify, track, trackOptional, begin, keep } = vi.hoisted(() => ({ begin: vi.fn(), keep: vi.fn(), getUser: vi.fn(), authListener: vi.fn(), initialize: vi.fn(), initializeOptional: vi.fn(), disable: vi.fn(), identify: vi.fn(), track: vi.fn(), trackOptional: vi.fn() }));
const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));
vi.mock("@/lib/supabase/browser", () => ({ createClient: () => ({ auth: { getUser, onAuthStateChange: (cb: (event: string, session: unknown) => void) => { authListener.mockImplementation(cb); return { data: { subscription: { unsubscribe: vi.fn() } } }; } } }) }));
vi.mock("@/lib/product-analytics", () => ({ browserAccountId: () => undefined, beginProductAnalyticsIdentityChange: begin, keepProductAnalyticsIdentity: keep, initializeProductAnalytics: initialize, initializeConsentedAnalytics: initializeOptional, disableProductAnalytics: disable, setProductAnalyticsIdentity: identify, trackProductEvent: track, trackConsentedProductEvent: trackOptional }));
import { SiteTelemetry } from "./SiteTelemetry";

const student = { id: "account-123", email: "student@example.com", user_metadata: { analytics_consent: { accepted: false, version: 2, updated_at: new Date().toISOString() } }, app_metadata: {} };

afterEach(() => { cleanup(); });
beforeEach(() => {
  vi.clearAllMocks();
  document.cookie = "ppp_analytics_consent=v2.rejected; path=/";
  navigation.pathname = "/";
  getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
  initialize.mockResolvedValue(undefined); initializeOptional.mockResolvedValue(undefined); identify.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn());
});

describe("SiteTelemetry with no consent banner", () => {
  it("is the live setting", () => { expect(ANALYTICS_CONSENT_REQUIRED).toBe(false); });

  it("never shows the banner, even on pages that used to prompt", async () => {
    render(<SiteTelemetry />);
    await waitFor(() => expect(initializeOptional).toHaveBeenCalled());
    window.dispatchEvent(new Event("ppp:open-analytics-consent"));
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(screen.queryByRole("heading", { name: "Help us improve PastPaperPrep." })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("links a signed-in account with its email despite an earlier rejection", async () => {
    getUser.mockResolvedValue({ data: { user: student }, error: null });
    render(<SiteTelemetry />);
    await waitFor(() => expect(identify).toHaveBeenCalledWith("account-123", false, "student@example.com"));
    await waitFor(() => expect(trackOptional).toHaveBeenCalledWith("pageview", { path: "/" }));
    expect(track).toHaveBeenCalledWith("$pageview", { path: "/" });
    expect(disable).not.toHaveBeenCalled();
  });

  it("runs the full layer for signed-out visitors too", async () => {
    render(<SiteTelemetry />);
    await waitFor(() => expect(identify).toHaveBeenCalledWith(null, false, undefined));
    await waitFor(() => expect(trackOptional).toHaveBeenCalledWith("pageview", { path: "/" }));
  });

  it("keeps the current identity when the first account lookup fails, instead of treating it as a sign-out", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthRetryableFetchError" } });
    render(<SiteTelemetry />);
    await waitFor(() => expect(keep).toHaveBeenCalled());
    expect(identify).not.toHaveBeenCalled();
    expect(begin).toHaveBeenCalled();
  });

  it("holds events from an auth change and applies the account from the event's own session", async () => {
    getUser.mockResolvedValue({ data: { user: student }, error: null });
    render(<SiteTelemetry />);
    await waitFor(() => expect(identify).toHaveBeenCalledWith("account-123", false, "student@example.com"));
    begin.mockClear();
    // A token refresh keeps the account; no lookup that could fail.
    authListener("TOKEN_REFRESHED", { user: student });
    expect(begin).toHaveBeenCalledOnce();
    await waitFor(() => expect(identify).toHaveBeenCalledTimes(2));
    expect(identify).toHaveBeenLastCalledWith("account-123", false, "student@example.com");
    // Switching account applies the new one.
    authListener("SIGNED_IN", { user: { ...student, id: "account-456", email: "other@example.com" } });
    await waitFor(() => expect(identify).toHaveBeenLastCalledWith("account-456", false, "other@example.com"));
    expect(getUser).toHaveBeenCalledOnce();
    expect(identify).not.toHaveBeenCalledWith(null, expect.anything(), expect.anything());
  });

  it("re-links on sign-out without switching analytics off", async () => {
    getUser.mockResolvedValueOnce({ data: { user: student }, error: null });
    render(<SiteTelemetry />);
    await waitFor(() => expect(identify).toHaveBeenCalledWith("account-123", false, "student@example.com"));
    authListener("SIGNED_OUT", null);
    await waitFor(() => expect(identify).toHaveBeenLastCalledWith(null, false, undefined));
    expect(disable).not.toHaveBeenCalled();
  });
});

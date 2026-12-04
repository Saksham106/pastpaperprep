import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({ trackProductEvent: vi.fn() }));
vi.mock("@/lib/product-analytics", () => analytics);

import { CheckoutButton, CheckoutButtons, CustomBundleCheckout, LifetimeCheckout, PlanCheckout, PortalButton } from "@/components/BillingActions";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubGlobal("fetch", fetchMock);
});

describe("CheckoutButtons", () => {
  it("renders a single independently placeable interval action", async () => {
    const navigate = vi.fn();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://checkout.stripe.com/c/pay/monthly" }),
    });

    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" navigate={navigate} />);
    expect(screen.queryByRole("button", { name: /choose annual/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ interval: "monthly", productId: "bank_ib_hl" }),
    }));
    expect(analytics.trackProductEvent).toHaveBeenCalledWith("checkout_start", {
      interval: "monthly",
      productId: "bank_ib_hl",
      bankCount: 0,
      annualSale: false,
    });
    expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/monthly");
  });

  it("captures only bounded response status and category for checkout failures", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: "private detail should not be sent" }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    await waitFor(() => expect(analytics.trackProductEvent).toHaveBeenCalledWith("checkout_error", {
      interval: "monthly", productId: "bank_ib_hl", status: 503, errorCategory: "server_error",
    }));
    expect(JSON.stringify(analytics.trackProductEvent.mock.calls)).not.toContain("private detail");
  });

  it("sends selected canonical bank IDs for a custom bundle", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ url: "https://checkout.stripe.com/c/pay/custom" }) });
    const navigate = vi.fn();
    render(<CheckoutButton interval="annual" productId="bundle_custom" selectedBankIds={["igcse", "ib-sl"]} navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /choose annual/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/billing/checkout", expect.objectContaining({
      body: JSON.stringify({ interval: "annual", productId: "bundle_custom", selectedBankIds: ["igcse", "ib-sl"] }),
    })));
  });

  it("preserves the exact custom bank selection when sign-in is required", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: "Authentication required" }) });
    render(<CheckoutButton interval="annual" productId="bundle_custom" selectedBankIds={["ib-sl", "igcse"]} />);
    fireEvent.click(screen.getByRole("button", { name: /choose annual/i }));
    expect(await screen.findByRole("link", { name: /sign in to continue/i })).toHaveAttribute(
      "href",
      "/login?next=%2Fpricing%3Finterval%3Dannual%26product%3Dbundle_custom%26banks%3Dib-sl%252Cigcse%26continue%3D1",
    );
  });

  it("takes an eligible subscriber to their existing plan instead of showing a checkout rejection", async () => {
    const navigate = vi.fn();
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ code: "MANAGE_EXISTING_PLAN", manageUrl: "/account/subscription", error: "Use My Account" }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/account/subscription"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("never follows an arbitrary destination from a checkout error", async () => {
    const navigate = vi.fn();
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ code: "MANAGE_EXISTING_PLAN", manageUrl: "https://evil.example/", error: "Try My Account" }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Change your current plan from your subscription page.");
    expect(screen.getByRole("link", { name: "Manage subscription" })).toHaveAttribute("href", "/account/subscription");
    expect(screen.queryByText("Try My Account")).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("starts the selected allowlisted billing interval and follows Stripe's URL", async () => {
    const navigate = vi.fn();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://checkout.stripe.com/c/pay/test" }),
    });

    render(<CheckoutButtons productId="bundle_all" navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /choose annual/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ interval: "annual", productId: "bundle_all" }),
    }));
    expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/test");
  });

  it("disables both interval choices while one checkout request is pending", async () => {
    let resolveFetch!: (value: unknown) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => { resolveFetch = resolve; }));

    render(<CheckoutButtons productId="bundle_all" />);
    const annual = screen.getByRole("button", { name: /choose annual/i });
    const monthly = screen.getByRole("button", { name: /choose monthly/i });

    fireEvent.click(annual);

    expect(annual).toBeDisabled();
    expect(monthly).toBeDisabled();
    fireEvent.click(monthly);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch({ ok: false, status: 503, json: async () => ({ error: "Billing is not available yet", code: "BILLING_UNAVAILABLE" }) });
    expect(await screen.findByRole("alert")).toHaveTextContent("Checkout isn’t available right now. Try again later.");
  });

  it("offers sign-in after an unauthenticated checkout request", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: "Authentication required" }) });
    render(<CheckoutButtons productId="bundle_all" />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("link", { name: /sign in to continue/i })).toHaveAttribute(
      "href",
      "/login?next=%2Fpricing%3Finterval%3Dmonthly%26product%3Dbundle_all%26continue%3D1",
    );
  });

  it("shows a fail-closed message while billing is disabled", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: "Billing is not available yet", code: "BILLING_UNAVAILABLE" }) });
    render(<CheckoutButtons productId="bundle_all" />);
    fireEvent.click(screen.getByRole("button", { name: /choose annual/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Checkout isn’t available right now. Try again later.");
  });

  it("replaces raw server conflict text with copy that links to the subscription page", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "Existing Stripe billing state conflicts with this bank purchase", code: "BILLING_CONFLICT" }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You already have a subscription. Change it from your subscription page.");
    expect(screen.getByRole("link", { name: "Manage subscription" })).toHaveAttribute("href", "/account/subscription");
    expect(document.body).not.toHaveTextContent(/stripe billing state/i);
    expect(analytics.trackProductEvent).toHaveBeenCalledWith("checkout_error", expect.objectContaining({ status: 409, errorCode: "BILLING_CONFLICT" }));
  });

  it("explains a changed access state without the server's wording", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "Access or billing state changed; manage it from your account", code: "ACCESS_CHANGED" }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your access just changed. Refresh the page and try again.");
    expect(document.body).not.toHaveTextContent(/billing state changed/i);
  });

  it("asks a lapsed subscriber to pay the failed renewal before buying", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: "unpaid invoice", code: "PAYMENT_ISSUE" }) });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ notice: { invoiceId: "in_1", amountCents: 1000, currency: "usd", accessEndsAt: null, accessEnded: false, nextRetryAt: null, payUrl: "https://invoice.stripe.com/i/acct_1/x" }, purchaseBlocked: true }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your last payment didn’t go through. Pay it first, then you can change your plan.");
    const pay = await screen.findByRole("link", { name: "Pay now" });
    expect(pay).toHaveAttribute("href", "https://invoice.stripe.com/i/acct_1/x");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/payment-notice", { cache: "no-store" });
  });

  it("falls back to the billing portal when there is no invoice to pay", async () => {
    const navigate = vi.fn();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: "unpaid invoice", code: "PAYMENT_ISSUE" }) });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ notice: null, purchaseBlocked: true }) });
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    const portal = await screen.findByRole("button", { name: "Update payment method" });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ url: "https://billing.stripe.com/p/session/test" }) });
    fireEvent.click(portal);
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/portal", { method: "POST" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://billing.stripe.com/p/session/test"));
  });

  it("shows a connection message instead of the browser's fetch error", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<CheckoutButton interval="monthly" productId="bank_ib_hl" />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t reach checkout. Check your connection and try again.");
    expect(document.body).not.toHaveTextContent("Failed to fetch");
    expect(analytics.trackProductEvent).toHaveBeenCalledWith("checkout_error", expect.objectContaining({ errorCategory: "network_or_invalid_response" }));
  });

  it("keeps fixed validation messages and hides unknown 5xx text", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: "Select at least two banks" }) });
    render(<CheckoutButton interval="monthly" productId="bundle_custom" selectedBankIds={["igcse"]} />);
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Select at least two banks");

    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ error: "relation entitlements does not exist" }) });
    fireEvent.click(screen.getByRole("button", { name: /choose monthly/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Checkout couldn’t open. Try again in a minute."));
    expect(document.body).not.toHaveTextContent(/relation/);
  });
});

describe("CustomBundleCheckout", () => {
  it("opens the bank list and says what to do when Pick a bank is pressed with nothing picked", () => {
    const { container } = render(<CustomBundleCheckout mode="single" interval="annual" authenticated={true} hasPaidAccess={false} />);
    Element.prototype.scrollIntoView = vi.fn();
    const picker = container.querySelector("details") as HTMLDetailsElement;
    expect(picker.open).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Pick a bank" }));

    expect(picker.open).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent("Pick a bank first.");
    fireEvent.click(screen.getAllByRole("radio")[0]);
    expect(screen.queryByText("Pick a bank first.")).not.toBeInTheDocument();
  });

  it("tells a builder with one bank to pick one more", () => {
    const { container } = render(<CustomBundleCheckout mode="builder" interval="annual" authenticated={true} hasPaidAccess={false} initialBankIds={["igcse"]} />);
    Element.prototype.scrollIntoView = vi.fn();

    fireEvent.click(screen.getByRole("button", { name: "Pick 1 more bank" }));

    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent("Pick one more bank to continue.");
  });

  it("does not preselect a single bank or offer checkout before the user chooses", () => {
    render(<CustomBundleCheckout mode="single" interval="monthly" authenticated={true} hasPaidAccess={false} />);

    expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0);
    expect(screen.getByText("Choose a bank")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pick a bank" })).toHaveClass("plan-pick-prompt");
    expect(screen.queryByText(/to continue/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /choose monthly/i })).not.toBeInTheDocument();
  });

  it("uses the selected bank name in a single-bank checkout action", () => {
    render(<CustomBundleCheckout mode="single" interval="monthly" authenticated={false} hasPaidAccess={false} />);

    fireEvent.click(screen.getByRole("radio", { name: "IB Math AA SL" }));

    expect(screen.getByRole("link", { name: "Unlock IB Math AA SL" })).toBeInTheDocument();
  });

  it("does not preselect builder banks and requires two choices before checkout", () => {
    render(<CustomBundleCheckout mode="builder" interval="monthly" authenticated={true} hasPaidAccess={false} />);
    const checkboxes = screen.getAllByRole("checkbox");

    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Pick 2+ banks" })).toHaveClass("plan-pick-prompt");
    expect(screen.queryByRole("button", { name: /continue with/i })).not.toBeInTheDocument();

    fireEvent.click(checkboxes[0]);
    expect(screen.getByRole("button", { name: "Pick 1 more bank" })).toHaveClass("plan-pick-prompt");
    expect(screen.queryByRole("button", { name: /continue with/i })).not.toBeInTheDocument();

    fireEvent.click(checkboxes[1]);
    expect(screen.getByRole("button", { name: "Continue to checkout" })).toBeInTheDocument();
  });

  it("maps each gated IGCSE release bank to its single-bank product", async () => {
    vi.stubEnv("PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS", "true");
    vi.stubEnv("PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED", "true");
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: "stop after request" }) });

    const { unmount } = render(<CustomBundleCheckout mode="single" interval="monthly" authenticated={true} hasPaidAccess={false} initialBankIds={["igcse-biology-0610"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue to checkout" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/checkout", expect.objectContaining({
      body: JSON.stringify({ interval: "monthly", productId: "bank_igcse_biology_0610" }),
    })));
    unmount();

    fetchMock.mockClear();
    render(<CustomBundleCheckout mode="single" interval="annual" authenticated={true} hasPaidAccess={false} initialBankIds={["igcse-economics-0455"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue to checkout" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/checkout", expect.objectContaining({
      body: JSON.stringify({ interval: "annual", productId: "bank_igcse_economics_0455" }),
    })));
  });

  it("uses the fixed single-bank product instead of the custom-bundle path", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: "stop after request" }) });
    render(<CustomBundleCheckout mode="single" interval="annual" authenticated={true} hasPaidAccess={false} initialBankIds={["ib-sl"]} />);

    fireEvent.click(screen.getByRole("button", { name: "Unlock IB Math AA SL" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/billing/checkout", expect.objectContaining({
      body: JSON.stringify({ interval: "annual", productId: "bank_ib_sl" }),
    })));
  });
});

describe("PortalButton", () => {
  it("opens the Stripe customer portal returned by the server", async () => {
    const navigate = vi.fn();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ url: "https://billing.stripe.com/p/session/test" }) });
    render(<PortalButton navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: /manage billing/i }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://billing.stripe.com/p/session/test"));
  });
});

describe("PlanCheckout", () => {
  it("lets visitors choose a bank before continuing through sign-in", () => {
    render(<PlanCheckout
      authenticated={false}
      hasPaidAccess={false}
      interval="monthly"
      options={[
        { productId: "bank_igcse", label: "IGCSE 0580" },
        { productId: "bank_ib_ai_hl", label: "IB AI HL" },
      ]}
    />);

    fireEvent.click(screen.getByRole("button", { name: /choose access.*IGCSE 0580/i }));
    fireEvent.click(screen.getByRole("option", { name: "IB AI HL" }));
    expect(screen.getByRole("link", { name: /continue to checkout/i })).toHaveAttribute(
      "href",
      "/login?next=%2Fpricing%3Finterval%3Dmonthly%26product%3Dbank_ib_ai_hl%26continue%3D1",
    );
  });

  it("supports keyboard selection in the designed access picker", () => {
    render(<PlanCheckout authenticated={false} hasPaidAccess={false} interval="annual" options={[{ productId: "bank_igcse", label: "IGCSE 0580" }, { productId: "bank_ib_ai_hl", label: "IB AI HL" }]} />);
    const trigger = screen.getByRole("button", { name: /choose access.*IGCSE 0580/i });
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const option = screen.getByRole("option", { name: "IB AI HL" });
    option.focus(); fireEvent.keyDown(option, { key: "Enter" });
    expect(trigger).toHaveTextContent("IB AI HL");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("shows lifetime conversion only after server eligibility verification", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ state: "conversion_eligible", priceCents: 29900, currency: "usd", creditCents: 0, renewalStopsAfterPayment: true }) });
    render(<LifetimeCheckout authenticated />);
    expect(screen.getByRole("button", { name: /checking billing eligibility/i })).toBeDisabled();
    expect(await screen.findByText(/after this payment is verified, your current subscription renewals stop/i)).toBeInTheDocument();
    expect(screen.getByText(/no automatic credit or refund/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/billing/lifetime/eligibility", expect.objectContaining({ method: "GET", cache: "no-store" }));
  });

  it("fails closed when lifetime eligibility cannot be verified", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "unavailable" }) });
    render(<LifetimeCheckout authenticated />);
    expect(await screen.findByRole("button", { name: /lifetime checkout unavailable/i })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Unlock lifetime access" })).not.toBeInTheDocument();
  });

  it("offers first-purchase lifetime only for a verified eligible account", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ state: "eligible", priceCents: 29900, currency: "usd", creditCents: 0, renewalStopsAfterPayment: false }) });
    render(<LifetimeCheckout authenticated />);
    expect(await screen.findByRole("button", { name: "Unlock lifetime access" })).toBeEnabled();
    expect(screen.queryByText(/current subscription renewals stop/i)).not.toBeInTheDocument();
  });

  it("does not offer a second lifetime purchase when the server says access is covered", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ state: "covered", reason: "access_covered" }) });
    render(<LifetimeCheckout authenticated />);
    expect(await screen.findByRole("button", { name: /access is already active/i })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Unlock lifetime access" })).not.toBeInTheDocument();
  });

  it("asks a lapsed subscriber to pay before Lifetime checkout", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ state: "billing_support", reason: "payment_issue" }) });
    render(<LifetimeCheckout authenticated />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Your last payment didn’t go through. Pay it first");
    expect(screen.queryByRole("button", { name: /lifetime/i })).not.toBeInTheDocument();
    // No hosted invoice in this response, so the step is the billing portal.
    expect(await screen.findByRole("button", { name: "Update payment method" })).toBeEnabled();
  });

  it("brings Lifetime checkout back once the server confirms the failed renewal is paid", async () => {
    document.cookie = `sb-project-auth-token=${encodeURIComponent(JSON.stringify({ user: { id: "11111111-1111-4111-8111-111111111111" } }))}; path=/`;
    let paid = false;
    const notice = { invoiceId: "in_1", amountCents: 1000, currency: "usd", accessEndsAt: null, accessEnded: false, nextRetryAt: null, payUrl: "https://invoice.stripe.com/i/acct_1/x" };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/billing/payment-notice")) return { ok: true, status: 200, json: async () => paid ? { notice: null, purchaseBlocked: false, invoicePaid: true } : { notice, purchaseBlocked: true } };
      return { ok: true, status: 200, json: async () => paid
        ? { state: "eligible", priceCents: 29900, currency: "usd", creditCents: 0, renewalStopsAfterPayment: false }
        : { state: "billing_support", reason: "payment_issue" } };
    });
    try {
      render(<LifetimeCheckout authenticated />);
      const pay = await screen.findByRole("link", { name: "Pay now" });
      pay.addEventListener("click", (event) => event.preventDefault());
      fireEvent.click(pay);
      paid = true;
      await act(async () => { window.dispatchEvent(new Event("focus")); });
      expect(await screen.findByRole("button", { name: "Unlock lifetime access" })).toBeEnabled();
      expect(fetchMock).toHaveBeenCalledWith("/api/billing/payment-notice?invoice=in_1", { cache: "no-store" });
    } finally {
      document.cookie = "sb-project-auth-token=; Max-Age=0; path=/";
    }
  });

  it("maps Lifetime checkout failures to short copy", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ state: "eligible", priceCents: 29900, currency: "usd", creditCents: 0, renewalStopsAfterPayment: false }) })
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ error: "Lifetime checkout is unavailable while a subscription is billed to this account. Contact support to review your billing first.", code: "BILLING_SUPPORT" }) });
    render(<LifetimeCheckout authenticated />);
    fireEvent.click(await screen.findByRole("button", { name: "Unlock lifetime access" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your billing needs a quick check before this purchase.");
    expect(screen.getByRole("link", { name: "Email support" })).toHaveAttribute("href", "mailto:hello@pastpaperprep.com");
  });

  it("fails closed for a server-classified complex billing arrangement", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ state: "billing_support", reason: "billing_support" }) });
    render(<LifetimeCheckout authenticated />);
    expect(await screen.findByRole("button", { name: /lifetime checkout unavailable/i })).toBeDisabled();
    expect(screen.getByText(/couldn’t safely verify this billing arrangement/i)).toBeInTheDocument();
  });

  it("keeps lifetime checkout available to anonymous visitors through sign in", () => {
    render(<LifetimeCheckout authenticated={false} />);
    expect(screen.getByRole("link", { name: /unlock lifetime access/i })).toHaveAttribute("href", "/login?next=%2Fpricing%3Fplan%3Dlifetime");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

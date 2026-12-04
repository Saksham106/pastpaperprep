import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const trackProductEvent = vi.fn();
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: (...args: unknown[]) => trackProductEvent(...args) }));
import { CheckoutAutoContinue } from "@/components/CheckoutAutoContinue";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  trackProductEvent.mockReset();
  window.history.replaceState(null, "", "/pricing?interval=monthly&product=bundle_all&continue=1");
});
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); });

describe("CheckoutAutoContinue", () => {
  it("drops the flag from the address, then opens Stripe for the chosen plan once", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ url: "https://checkout.stripe.com/c/pay/cs_live_x" }), { status: 200 }));
    const navigate = vi.fn();
    const { rerender } = render(<CheckoutAutoContinue selection={{ interval: "monthly", productId: "bundle_all" }} navigate={navigate} />);
    expect(window.location.search).toBe("?interval=monthly&product=bundle_all");
    expect(screen.getByRole("status")).toHaveTextContent("Opening checkout…");
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_live_x"));
    rerender(<CheckoutAutoContinue selection={{ interval: "monthly", productId: "bundle_all" }} navigate={navigate} />);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ interval: "monthly", productId: "bundle_all" });
    expect(trackProductEvent).toHaveBeenCalledWith("checkout_start", expect.objectContaining({ source: "auto_continue" }));
  });

  it("doesn't open Stripe if the student left the page before checkout answered", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { answer = resolve; }));
    const navigate = vi.fn();
    const { unmount } = render(<CheckoutAutoContinue selection={{ interval: "monthly", productId: "bundle_all" }} navigate={navigate} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    unmount();
    answer(new Response(JSON.stringify({ url: "https://checkout.stripe.com/c/pay/cs_live_x" }), { status: 200 }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("only drops the flag when there is nothing to open", () => {
    render(<CheckoutAutoContinue selection={null} />);
    expect(window.location.search).toBe("?interval=monthly&product=bundle_all");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says why when checkout refuses, and stays on the page", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "x", code: "CHECKOUT_IN_PROGRESS" }), { status: 409 }));
    const navigate = vi.fn();
    render(<CheckoutAutoContinue selection={{ interval: "monthly", productId: "bundle_all" }} navigate={navigate} />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });
});

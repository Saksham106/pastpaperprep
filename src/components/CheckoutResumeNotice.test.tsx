import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const trackProductEvent = vi.fn();
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: (...args: unknown[]) => trackProductEvent(...args) }));
import { claimResumeView, CheckoutResumeNotice } from "@/components/CheckoutResumeNotice";

const ACCOUNT = "11111111-1111-4111-8111-111111111111";
const offer = { sessionId: "cs_live_a1b2c3d4e5f6", startedAt: "2026-12-03T10:00:00.000Z", interval: "annual", productId: "bundle_custom", selectedBankIds: ["ib-hl", "ib-physics-hl"], label: "2 banks", price: "$7/mo", billedYearly: true, monthlyPrice: "$10/mo" };
const fetchMock = vi.fn();

function signIn(id = ACCOUNT) { document.cookie = `sb-project-auth-token=${encodeURIComponent(JSON.stringify({ user: { id } }))}; path=/`; }
function signOut() { document.cookie = "sb-project-auth-token=; Max-Age=0; path=/"; }
function respond(resume: unknown, checkout?: Response) {
  fetchMock.mockImplementation(async (url: string) => url === "/api/billing/checkout"
    ? checkout ?? new Response(JSON.stringify({ url: "https://checkout.stripe.com/c/pay/cs_live_new" }), { status: 200 })
    : new Response(JSON.stringify({ resume }), { status: 200 }));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  trackProductEvent.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  signIn();
});
afterEach(() => { signOut(); vi.unstubAllGlobals(); });

describe("CheckoutResumeNotice", () => {
  it("never asks the server for signed-out visitors", async () => {
    signOut();
    render(<CheckoutResumeNotice placement="dashboard" />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the plan and reopens checkout for the same selection", async () => {
    respond(offer);
    const navigate = vi.fn();
    render(<CheckoutResumeNotice placement="bank" navigate={navigate} />);
    expect(await screen.findByText("Finish setting up your plan?")).toBeTruthy();
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent === "2 banks · $7/mo, billed yearly")).toBeTruthy();
    // The view event fires in a passive effect, which can run just after the text appears (CI flake, 2026-12-09).
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("checkout_resume_view", { placement: "bank", interval: "annual", productId: "bundle_custom", day: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to checkout" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_live_new"));
    const [, init] = fetchMock.mock.calls.find(([url]) => url === "/api/billing/checkout")!;
    expect(JSON.parse(init.body)).toEqual({ interval: "annual", productId: "bundle_custom", selectedBankIds: ["ib-hl", "ib-physics-hl"] });
    expect(trackProductEvent).toHaveBeenCalledWith("checkout_start", expect.objectContaining({ source: "resume" }));
  });

  it("lets annual leavers start monthly instead", async () => {
    respond(offer);
    const navigate = vi.fn();
    render(<CheckoutResumeNotice placement="dashboard" navigate={navigate} />);
    fireEvent.click(await screen.findByRole("button", { name: "Monthly instead · $10/mo" }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls.find(([url]) => url === "/api/billing/checkout")!;
    expect(JSON.parse(init.body)).toMatchObject({ interval: "monthly", productId: "bundle_custom" });
  });

  it("shows the server's reason when checkout refuses, and stays put", async () => {
    respond(offer, new Response(JSON.stringify({ error: "x", code: "CHECKOUT_IN_PROGRESS" }), { status: 409 }));
    const navigate = vi.fn();
    render(<CheckoutResumeNotice placement="dashboard" navigate={navigate} />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue to checkout" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("'Not now' while checkout is opening cancels the redirect", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockImplementation(async (url: string) => url === "/api/billing/checkout"
      ? new Promise<Response>((resolve) => { answer = resolve; })
      : new Response(JSON.stringify({ resume: offer }), { status: 200 }));
    const navigate = vi.fn();
    render(<CheckoutResumeNotice placement="bank" navigate={navigate} />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue to checkout" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === "/api/billing/checkout")).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    answer(new Response(JSON.stringify({ url: "https://checkout.stripe.com/c/pay/cs_live_new" }), { status: 200 }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.queryByText("Finish setting up your plan?")).toBeNull();
  });

  it("stays quiet for a week after the student used it, even for a newer abandoned checkout", async () => {
    respond(offer);
    const navigate = vi.fn();
    const { unmount } = render(<CheckoutResumeNotice placement="dashboard" navigate={navigate} />);
    fireEvent.click(await screen.findByRole("button", { name: "Continue to checkout" }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    unmount();
    fetchMock.mockClear();
    respond({ ...offer, sessionId: "cs_live_newer000001" });
    render(<CheckoutResumeNotice placement="dashboard" />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("'Not now' ends it for this checkout", async () => {
    respond(offer);
    const { unmount } = render(<CheckoutResumeNotice placement="dashboard" />);
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    expect(screen.queryByText("Finish setting up your plan?")).toBeNull();
    unmount();
    render(<CheckoutResumeNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Finish setting up your plan?")).toBeNull();
  });

  it("remembers 'nothing to resume' for the tab", async () => {
    respond(null);
    const { unmount } = render(<CheckoutResumeNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    unmount();
    render(<CheckoutResumeNotice placement="bank" />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("claimResumeView", () => {
  it("shows on at most two different days, as often as needed within a day", () => {
    expect(claimResumeView(ACCOUNT, "cs_1", "2026-12-3")).toEqual({ show: true, dayNumber: 1 });
    expect(claimResumeView(ACCOUNT, "cs_1", "2026-12-3")).toEqual({ show: true, dayNumber: 1 });
    expect(claimResumeView(ACCOUNT, "cs_1", "2026-12-5")).toEqual({ show: true, dayNumber: 2 });
    expect(claimResumeView(ACCOUNT, "cs_1", "2026-12-6").show).toBe(false);
    expect(claimResumeView(ACCOUNT, "cs_2", "2026-12-6").show).toBe(true);
    expect(claimResumeView("22222222-2222-4222-8222-222222222222", "cs_1", "2026-12-6").show).toBe(true);
  });
});

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackProductEvent = vi.fn();
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: (...args: unknown[]) => trackProductEvent(...args) }));
type AuthListener = (event: string, session: { user?: { id?: string } } | null) => void;
const authListeners = new Set<AuthListener>();
vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({ auth: { onAuthStateChange: (listener: AuthListener) => { authListeners.add(listener); return { data: { subscription: { unsubscribe: () => authListeners.delete(listener) } } }; } } }),
}));
import { PayFailedRenewalButton, PaymentFailedNotice, endsAt, noticeDetail, noticeTitle, popupCopy, popupStage } from "@/components/PaymentFailedNotice";
import type { PaymentFailedNotice as Notice } from "@/lib/payment-failed-notice";

const grace: Notice = {
  invoiceId: "in_1", amountCents: 1000, currency: "usd", accessEndsAt: "2026-12-10T12:00:00.000Z", accessEnded: false,
  nextRetryAt: "2026-11-28T12:00:00.000Z", payUrl: "https://invoice.stripe.com/i/acct_1/x", reason: "insufficient_funds", canRetry: true,
};
const fetchMock = vi.fn();
const ACCOUNT_A = "11111111-1111-4111-8111-111111111111";
const ACCOUNT_B = "22222222-2222-4222-8222-222222222222";
const ACCOUNT_C = "33333333-3333-4333-8333-333333333333";

function body(notice: Notice | null, extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ notice, purchaseBlocked: notice !== null, ...extra }), { status: 200 });
}
function respond(notice: Notice | null, extra: Record<string, unknown> = {}) {
  fetchMock.mockImplementation(async () => body(notice, extra));
}
function deferred() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  return { promise, resolve };
}
function signIn(id = ACCOUNT_A) { document.cookie = `sb-project-auth-token=${encodeURIComponent(JSON.stringify({ user: { id } }))}; path=/`; }
function signOut() { document.cookie = "sb-project-auth-token=; Max-Age=0; path=/"; }
function authEvent(id: string | null) { for (const listener of [...authListeners]) listener(id ? "SIGNED_IN" : "SIGNED_OUT", id ? { user: { id } } : null); }
// jsdom can't follow links; stop the default so clicks only exercise our handlers.
/** The one-time pop-up was already shown for this bill, so tests can look at the banner alone. */
function popupSeen(invoiceId = "in_1", account = ACCOUNT_A) {
  const seen = JSON.parse(localStorage.getItem("ppp:payment-notice-popup") ?? "[]") as string[];
  localStorage.setItem("ppp:payment-notice-popup", JSON.stringify([...seen, `${account}|${invoiceId}`]));
}
function blockNavigation(event: MouseEvent) { if ((event.target as Element | null)?.closest("a")) event.preventDefault(); }

/** A fixed "now" 13 days before `grace` access ends, so the pop-up stage never depends on the real date. */
const NOW = new Date("2026-11-27T12:00:00.000Z");
/** `grace` access end as the student's browser shows it, e.g. "Dec 10 at 7 AM". */
const GRACE_ENDS = endsAt(grace.accessEndsAt!);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  trackProductEvent.mockReset();
  authListeners.clear();
  localStorage.clear();
  sessionStorage.clear();
  popupSeen();
  signIn();
  document.addEventListener("click", blockNavigation);
});
afterEach(() => { signOut(); document.removeEventListener("click", blockNavigation); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("PaymentFailedNotice", () => {
  it("never asks the server for signed-out visitors", async () => {
    signOut();
    const { container } = render(<PaymentFailedNotice placement="bank" />);
    await act(async () => {});
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it("says why it failed, when Stripe retries, and offers a different card or a retry", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Your $10.00 renewal didn't go through.");
    expect(status).toHaveTextContent("Not enough funds on your card. We'll retry Nov 28. Access until Dec 10.");
    const pay = screen.getByRole("link", { name: "Use another card" });
    expect(pay).toHaveAttribute("href", grace.payUrl);
    expect(pay).toHaveAttribute("target", "_blank");
    expect(pay).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("button", { name: "Retry my card" })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledWith("/api/billing/payment-notice", { cache: "no-store" });
    // The view is counted from a passive effect, which can flush just after the notice's text commits.
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_view", { placement: "dashboard", state: "grace", action: "pay", reason: "insufficient_funds", can_retry: true }));
    fireEvent.click(pay);
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_click", { placement: "dashboard", state: "grace", action: "different_card", surface: "banner", reason: "insufficient_funds", can_retry: true });
  });

  it("retries the saved card and only says paid when the server confirms it", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    const retry = await screen.findByRole("button", { name: "Retry my card" });
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ status: "paid" }), { status: 200 }));
    fireEvent.click(retry);
    expect(await screen.findByText("Payment received. You're all set.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/billing/payment-notice/retry", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invoiceId: "in_1" }),
    });
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_click", expect.objectContaining({ action: "retry" }));
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_retry_result", { placement: "bank", surface: "banner", result: "paid", reason: "insufficient_funds" });
    expect(screen.queryByRole("link", { name: "Use another card" })).not.toBeInTheDocument();
  });

  it("explains a repeat decline and keeps both options", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ status: "declined", reason: "insufficient_funds" }), { status: 200 }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry my card" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Still not enough funds.");
    expect(screen.getByRole("button", { name: "Retry my card" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Use another card" })).toBeInTheDocument();
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
  });

  it("hides the retry once the card can't be charged again", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ status: "declined", reason: "expired_card" }), { status: 200 }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry my card" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Declined again. Your card has expired. Try another card.");
    expect(screen.queryByRole("button", { name: "Retry my card" })).not.toBeInTheDocument();
  });

  it("treats a failed retry request as an error, never as paid", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    fetchMock.mockImplementationOnce(async () => new Response("{}", { status: 503 }));
    fireEvent.click(await screen.findByRole("button", { name: "Retry my card" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't retry just now.");
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
  });

  it("drops a retry answer that arrives after the account changed", async () => {
    popupSeen("in_1", ACCOUNT_B);
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    const slow = deferred();
    fetchMock.mockImplementationOnce(() => slow.promise);
    fireEvent.click(await screen.findByRole("button", { name: "Retry my card" }));
    signIn(ACCOUNT_B);
    act(() => authEvent(ACCOUNT_B));
    await waitFor(() => expect(screen.getByRole("button", { name: "Retry my card" })).toBeEnabled());
    await act(async () => slow.resolve(new Response(JSON.stringify({ status: "paid" }), { status: 200 })));
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
    expect(trackProductEvent).not.toHaveBeenCalledWith("payment_failed_retry_result", expect.anything());
  });

  describe("a payment still processing", () => {
    beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW }); });
    afterEach(() => { vi.useRealTimers(); });

    it("re-checks the same bill and says paid once Stripe confirms it", async () => {
      respond(grace);
      render(<PaymentFailedNotice placement="bank" />);
      fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ status: "pending" }), { status: 202 }));
      fireEvent.click(await screen.findByRole("button", { name: "Retry my card" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Payment processing.");
      fetchMock.mockImplementationOnce(async () => body(grace, { invoicePaid: false }));
      fetchMock.mockImplementationOnce(async () => body(null, { invoicePaid: true }));
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(await screen.findByText("Payment received. You're all set.")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith("/api/billing/payment-notice?invoice=in_1", { cache: "no-store" });
    });

    it("stops checking after a while and says so", async () => {
      respond(grace, { invoicePaid: false });
      render(<PaymentFailedNotice placement="bank" />);
      fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ status: "pending" }), { status: 202 }));
      fireEvent.click(await screen.findByRole("button", { name: "Retry my card" }));
      await act(async () => { await vi.advanceTimersByTimeAsync(40_000); });
      expect(screen.getByRole("alert")).toHaveTextContent("Still processing. Check back in a few minutes.");
      const checks = fetchMock.mock.calls.filter(([url]) => url === "/api/billing/payment-notice?invoice=in_1").length;
      expect(checks).toBe(6);
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
      expect(fetchMock.mock.calls.filter(([url]) => url === "/api/billing/payment-notice?invoice=in_1")).toHaveLength(6);
    });
  });

  it("offers no retry when the card itself is the problem, and asks to confirm when the bank needs it", async () => {
    respond({ ...grace, reason: "expired_card", canRetry: false });
    const expired = render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toHaveTextContent("Your card has expired. Access until Dec 10.");
    expect(screen.queryByRole("button", { name: "Retry my card" })).not.toBeInTheDocument();
    expired.unmount();
    respond({ ...grace, invoiceId: "in_3", reason: "authentication_required", canRetry: false });
    popupSeen("in_3");
    render(<PaymentFailedNotice placement="dashboard" />);
    fireEvent.click(await screen.findByRole("link", { name: "Confirm payment" }));
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_click", expect.objectContaining({ action: "confirm", surface: "banner", reason: "authentication_required" }));
  });

  it("re-checks when the student comes back from paying, and clears the notice", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="account" />);
    fireEvent.click(await screen.findByRole("link", { name: "Use another card" }));
    respond(null);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps it short: reason, retry date, access date; no retry date when the card itself is the problem", () => {
    const ended = { ...grace, accessEnded: true, accessEndsAt: null };
    const undated = { ...grace, accessEndsAt: null, nextRetryAt: null };
    const unknown = { ...grace, reason: null };
    expect(noticeTitle(grace)).toBe("Your $10.00 renewal didn't go through.");
    expect(noticeDetail(ended, "bank")).toBe("Not enough funds on your card. Access paused until it's paid.");
    expect(noticeDetail(undated, "account")).toBe("Not enough funds on your card.");
    expect(noticeDetail(unknown, "account")).toBe("We'll retry Nov 28. Access until Dec 10.");
    expect(noticeDetail(grace, "pricing")).toBe("Not enough funds on your card. We'll retry Nov 28. Access until Dec 10. Pay it to change plan.");
    expect(noticeDetail({ ...grace, reason: "expired_card" }, "account")).toBe("Your card has expired. Access until Dec 10.");
  });

  it("falls back to the billing portal and only follows Stripe's portal host", async () => {
    const navigate = vi.fn();
    respond({ ...grace, payUrl: null });
    render(<PaymentFailedNotice placement="bank" navigate={navigate} />);
    const button = await screen.findByRole("button", { name: "Update card" });
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ url: "https://evil.example/session" }), { status: 200 }));
    fireEvent.click(button);
    expect(await screen.findByText(/billing portal didn't open/)).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ url: "https://billing.stripe.com/p/session/x" }), { status: 200 }));
    fireEvent.click(button);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://billing.stripe.com/p/session/x"));
    expect(fetchMock).toHaveBeenCalledWith("/api/billing/portal", { method: "POST" });
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_click", { placement: "bank", state: "grace", action: "portal", surface: "banner", reason: "insufficient_funds", can_retry: true });
  });

  it("hides one account's one bill for the rest of the day", async () => {
    respond(grace);
    const first = render(<PaymentFailedNotice placement="dashboard" />);
    fireEvent.click(await screen.findByRole("button", { name: "Hide for today" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    first.unmount();

    const again = render(<PaymentFailedNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    again.unmount();

    // A newer bill, or another account on this browser, still shows.
    respond({ ...grace, invoiceId: "in_2" });
    const newer = render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    newer.unmount();
    respond(grace);
    signIn(ACCOUNT_B);
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("remembers a clear answer for this account so other pages skip the request", async () => {
    respond(null);
    const first = render(<PaymentFailedNotice placement="bank" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    first.unmount();
    const second = render(<PaymentFailedNotice placement="dashboard" />);
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    second.unmount();
    signIn(ACCOUNT_B);
    render(<PaymentFailedNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("drops an answer that arrives after the account changed", async () => {
    const slow = deferred();
    fetchMock.mockImplementationOnce(() => slow.promise);
    render(<PaymentFailedNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    signIn(ACCOUNT_B);
    respond(null);
    await act(async () => { authEvent(ACCOUNT_B); });
    await act(async () => { slow.resolve(body(grace)); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Use another card" })).not.toBeInTheDocument();
  });

  it("clears a shown notice when another account signs in or the student signs out", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    signIn(ACCOUNT_B);
    respond(null);
    await act(async () => { authEvent(ACCOUNT_B); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    signIn(ACCOUNT_C);
    respond(grace);
    await act(async () => { authEvent(ACCOUNT_C); });
    expect(await screen.findByRole("status")).toBeInTheDocument();
    signOut();
    await act(async () => { authEvent(null); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("notices a sign-in from another tab when the student returns", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    signIn(ACCOUNT_B);
    respond(null);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  });

  it("lets only the latest re-check decide", async () => {
    respond(grace);
    render(<PaymentFailedNotice placement="account" />);
    fireEvent.click(await screen.findByRole("link", { name: "Use another card" }));
    const slow = deferred();
    fetchMock.mockImplementationOnce(() => slow.promise);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    respond(null);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    await act(async () => { slow.resolve(body(grace)); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stays silent when the check fails", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 503 }));
    const { container } = render(<PaymentFailedNotice placement="bank" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(trackProductEvent).not.toHaveBeenCalled();
  });
});

describe("PaymentFailedNotice: one-time pop-up", () => {
  it("opens once per bill with the same choices, and closing it leaves the banner", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    respond({ ...grace, reason: "declined" });
    const first = render(<PaymentFailedNotice placement="dashboard" />);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Your $10.00 renewal didn't go through.");
    expect(dialog).toHaveTextContent("Your bank declined it. Some banks block online payments until you allow them in your banking app.");
    expect(dialog).toHaveTextContent("We'll retry Nov 28. Access until Dec 10.");
    expect(within(dialog).getByRole("link", { name: "Use another card" })).toHaveAttribute("href", grace.payUrl);
    expect(within(dialog).getByRole("button", { name: "Retry my card" })).toBeEnabled();
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_popup_view", { placement: "dashboard", stage: "first" }));
    expect(within(dialog).queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Your $10.00 renewal didn't go through.");
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_popup_close", { placement: "dashboard", stage: "first" });
    first.unmount();

    // Another page, same bill: banner only.
    render(<PaymentFailedNotice placement="bank" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("never comes back for the same bill: not on re-checks, new pages, or after another account used the browser", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    respond(grace);
    const first = render(<PaymentFailedNotice placement="dashboard" />);
    const dialog = await screen.findByRole("dialog");
    // A click on the dimmed backdrop (the dialog element itself) closes it.
    fireEvent.click(dialog);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Use another card" }));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    first.unmount();

    signIn(ACCOUNT_B);
    respond({ ...grace, invoiceId: "in_b" });
    const other = render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    other.unmount();

    signIn(ACCOUNT_A);
    respond(grace);
    for (const placement of ["bank", "account", "pricing"] as const) {
      const page = render(<PaymentFailedNotice placement={placement} />);
      expect(await screen.findByRole("status")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      page.unmount();
    }
  });

  it("opens again for a newer bill or another account", async () => {
    respond({ ...grace, invoiceId: "in_9" });
    const newer = render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    newer.unmount();
    signIn(ACCOUNT_B);
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("closes when the student goes to pay, and tags clicks with where they came from", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("link", { name: "Use another card" }));
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_click", expect.objectContaining({ action: "different_card", surface: "popup" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Use another card" })).toBeInTheDocument();
  });

  it("retries from the pop-up and confirms payment there", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    const dialog = await screen.findByRole("dialog");
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ status: "paid" }), { status: 200 }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry my card" }));
    expect(await within(dialog).findByText("Payment received")).toBeInTheDocument();
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_retry_result", { placement: "dashboard", surface: "popup", result: "paid", reason: "insufficient_funds" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("comes back once in the last 3 days, once when access ends, and never more", async () => {
    // `beforeEach` marked the first pop-up as seen. Two days before access ends:
    vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
    respond(grace);
    const final = render(<PaymentFailedNotice placement="bank" />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading")).toHaveTextContent(`Access to this plan ends ${GRACE_ENDS}.`);
    expect(dialog).toHaveTextContent("Your $10.00 renewal is still unpaid. Not enough funds on your card.");
    expect(within(dialog).getByRole("button", { name: "Retry my card" })).toBeEnabled();
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_popup_view", { placement: "bank", stage: "final" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_popup_close", { placement: "bank", stage: "final" });
    final.unmount();
    const again = render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    again.unmount();

    // Access has ended.
    vi.setSystemTime(new Date("2026-12-11T12:00:00.000Z"));
    respond({ ...grace, accessEnded: true, accessEndsAt: null });
    const ended = render(<PaymentFailedNotice placement="bank" />);
    const paused = await screen.findByRole("dialog");
    expect(within(paused).getByRole("heading")).toHaveTextContent("Access to this plan is paused.");
    expect(paused).toHaveTextContent("Pay it to get access back.");
    fireEvent.click(within(paused).getByRole("button", { name: "Close" }));
    ended.unmount();
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("skips a stage that was missed instead of showing it late", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    // First visit is already after access ended: only the "ended" pop-up.
    respond({ ...grace, accessEnded: true, accessEndsAt: null });
    const ended = render(<PaymentFailedNotice placement="bank" />);
    expect(within(await screen.findByRole("dialog")).getByRole("heading")).toHaveTextContent("Access to this plan is paused.");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    ended.unmount();
    // Even if a later answer still puts the bill in an earlier stage, nothing earlier opens.
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("counts a first visit inside the last 3 days as the reminder, so it doesn't open twice", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
    respond(grace);
    const first = render(<PaymentFailedNotice placement="bank" />);
    expect(within(await screen.findByRole("dialog")).getByRole("heading")).toHaveTextContent(`Access to this plan ends ${GRACE_ENDS}.`);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    first.unmount();
    vi.setSystemTime(new Date("2026-12-10T08:00:00.000Z"));
    render(<PaymentFailedNotice placement="bank" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves an open reminder on to 'paused' when the student comes back after the cutoff, counting both views", async () => {
    vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
    respond(grace);
    render(<PaymentFailedNotice placement="bank" />);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading")).toHaveTextContent(`Access to this plan ends ${GRACE_ENDS}.`);
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_popup_view", { placement: "bank", stage: "final" }));
    const calls = fetchMock.mock.calls.length;

    // A return to the tab that crosses nothing asks the server nothing.
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(fetchMock.mock.calls.length).toBe(calls);

    // Back after the access date: re-checked without any click, and the open pop-up now says so.
    vi.setSystemTime(new Date("2026-12-10T13:00:00.000Z"));
    respond({ ...grace, accessEnded: true, accessEndsAt: null });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("heading")).toHaveTextContent("Access to this plan is paused."));
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_popup_view", { placement: "bank", stage: "ended" }));
    expect(trackProductEvent.mock.calls.filter(([name]) => name === "payment_failed_popup_view")).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent("Access paused until it's paid.");
  });

  it("stays shut when storage is blocked, so it can't reopen on every page", async () => {
    localStorage.removeItem("ppp:payment-notice-popup");
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    respond(grace);
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    setItem.mockRestore();
  });
});

describe("PaymentFailedNotice: plan ending", () => {
  const ending = { endsAt: "2026-12-01T09:00:00.000Z", interval: "monthly" };

  it("shows the end date and a Keep my plan link where students study", async () => {
    respond(null, { ending });
    render(<PaymentFailedNotice placement="bank" />);
    const strip = await screen.findByRole("status");
    expect(strip).toHaveAttribute("data-state", "ending");
    expect(strip).toHaveTextContent(/Your plan ends on Dec 1 and won't renew\./);
    const keep = screen.getByRole("link", { name: "Keep my plan" });
    expect(keep).toHaveAttribute("href", "/subscription/cancel?from=notice");
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("access_ending_notice_view", { placement: "bank", interval: "monthly" }));
    fireEvent.click(keep);
    expect(trackProductEvent).toHaveBeenCalledWith("access_ending_notice_click", { placement: "bank", interval: "monthly" });
  });

  it("isn't shown on pricing, and an unpaid bill always wins", async () => {
    respond(null, { ending });
    const pricing = render(<PaymentFailedNotice placement="pricing" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    pricing.unmount();
    respond(grace, { ending });
    render(<PaymentFailedNotice placement="dashboard" />);
    expect(await screen.findByRole("status")).not.toHaveAttribute("data-state", "ending");
  });

  it("hides for the rest of the day; once hidden, other pages skip the request", async () => {
    respond(null, { ending });
    const first = render(<PaymentFailedNotice placement="dashboard" />);
    fireEvent.click(await screen.findByRole("button", { name: "Hide for today" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    first.unmount();
    const second = render(<PaymentFailedNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    second.unmount();
    render(<PaymentFailedNotice placement="bank" />);
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ignores a malformed ending", async () => {
    respond(null, { ending: { endsAt: "soon", interval: "weekly" } });
    render(<PaymentFailedNotice placement="dashboard" />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("PayFailedRenewalButton (checkout step)", () => {
  it("says payment was received only when the server confirms that invoice is paid and nothing else blocks", async () => {
    const onResolved = vi.fn();
    respond(grace);
    render(<PayFailedRenewalButton onResolved={onResolved} />);
    const pay = await screen.findByRole("link", { name: "Pay now" });
    await waitFor(() => expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_view", { placement: "checkout", state: "grace", action: "pay" }));
    fireEvent.click(pay);
    expect(trackProductEvent).toHaveBeenCalledWith("payment_failed_notice_click", { placement: "checkout", state: "grace", action: "pay" });
    respond(null, { purchaseBlocked: false, invoicePaid: true });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(await screen.findByRole("status")).toHaveTextContent("Payment received. You can continue now.");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/payment-notice?invoice=in_1", { cache: "no-store" });
    expect(onResolved).toHaveBeenCalledTimes(1);
  });

  it("never treats a missing notice as payment", async () => {
    const onResolved = vi.fn();
    respond(grace);
    render(<PayFailedRenewalButton onResolved={onResolved} />);
    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    // Voided or otherwise not paid, and checkout would still refuse: keep the step.
    respond(null, { purchaseBlocked: true, invoicePaid: false });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pay now" })).toHaveAttribute("href", grace.payUrl);
    expect(onResolved).not.toHaveBeenCalled();

    // Not proven paid, even though nothing blocks checkout any more: still no success and no eligibility refresh.
    respond(null, { purchaseBlocked: false, invoicePaid: false });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pay now" })).toBeInTheDocument();
    expect(onResolved).not.toHaveBeenCalled();
  });

  it("two failed bills: paying the first then closing the second unpaid shows no success", async () => {
    const onResolved = vi.fn();
    const second: Notice = { ...grace, invoiceId: "in_2", payUrl: "https://invoice.stripe.com/i/acct_1/second" };
    let paidInvoices = new Set<string>();
    fetchMock.mockImplementation(async (url: string) => {
      const asked = new URL(url, "https://pastpaperprep.com").searchParams.get("invoice");
      const outstanding = [grace, second].filter((bill) => !paidInvoices.has(bill.invoiceId));
      return body(outstanding[0] ?? null, { purchaseBlocked: outstanding.length > 0, invoicePaid: asked ? paidInvoices.has(asked) : false });
    });
    render(<PayFailedRenewalButton onResolved={onResolved} />);

    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    paidInvoices = new Set(["in_1"]);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    const next = await screen.findByRole("link", { name: "Pay now" });
    expect(next).toHaveAttribute("href", second.payUrl);
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();

    // Opens the second bill, closes it unpaid. The check must ask about in_2, not reuse in_1's proof.
    fireEvent.click(next);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/payment-notice?invoice=in_2", { cache: "no-store" });
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pay now" })).toHaveAttribute("href", second.payUrl);
    expect(onResolved).not.toHaveBeenCalled();

    // Pays it: now, and only now, success.
    paidInvoices = new Set(["in_1", "in_2"]);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(await screen.findByRole("status")).toHaveTextContent("Payment received. You can continue now.");
    expect(onResolved).toHaveBeenCalledTimes(1);
  });

  it("ignores a proof still in flight for an earlier bill once a newer bill is clicked", async () => {
    const second: Notice = { ...grace, invoiceId: "in_2", payUrl: "https://invoice.stripe.com/i/acct_1/second" };
    respond(grace);
    render(<PayFailedRenewalButton />);
    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    const slow = deferred();
    fetchMock.mockImplementationOnce(() => slow.promise);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    respond(second, { invoicePaid: true });
    // The page showed the second bill meanwhile (another tab); simulate by a fresh check then a click.
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    await act(async () => { slow.resolve(body(null, { purchaseBlocked: false, invoicePaid: true })); });
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
  });

  it("moves to the next blocker once the first bill is paid", async () => {
    respond(grace);
    render(<PayFailedRenewalButton />);
    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    respond(null, { purchaseBlocked: true, invoicePaid: true });
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(await screen.findByRole("button", { name: "Update payment method" })).toBeEnabled();
    expect(screen.queryByText(/Payment received/)).not.toBeInTheDocument();
  });

  it("keeps the verified link when a re-check fails", async () => {
    respond(grace);
    render(<PayFailedRenewalButton />);
    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    fetchMock.mockImplementation(async () => new Response("{}", { status: 503 }));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(screen.getByRole("link", { name: "Pay now" })).toHaveAttribute("href", grace.payUrl);
  });

  it("offers the billing portal when the first check fails or finds no invoice", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 503 }));
    render(<PayFailedRenewalButton />);
    expect(await screen.findByRole("button", { name: "Update payment method" })).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("starts over for a different account and never sends the old invoice id", async () => {
    respond(grace);
    render(<PayFailedRenewalButton />);
    fireEvent.click(await screen.findByRole("link", { name: "Pay now" }));
    signIn(ACCOUNT_B);
    respond(null, { purchaseBlocked: true });
    await act(async () => { authEvent(ACCOUNT_B); });
    expect(await screen.findByRole("button", { name: "Update payment method" })).toBeEnabled();
    expect(screen.queryByRole("link", { name: "Pay now" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith("/api/billing/payment-notice", { cache: "no-store" });
  });
});

describe("pop-up stages", () => {
  const at = (iso: string) => new Date(iso).getTime();

  it("picks the stage from the access date", () => {
    expect(popupStage(grace, at("2026-11-27T12:00:00Z"))).toBe("first");
    expect(popupStage(grace, at("2026-12-07T11:00:00Z"))).toBe("first");
    expect(popupStage(grace, at("2026-12-07T12:00:00Z"))).toBe("final");
    expect(popupStage(grace, at("2026-12-11T12:00:00Z"))).toBe("final"); // the server hasn't said "ended" yet
    expect(popupStage({ ...grace, accessEnded: true, accessEndsAt: null }, at("2026-12-11T12:00:00Z"))).toBe("ended");
    // No access date (a pause or a scheduled change): only the first pop-up.
    expect(popupStage({ ...grace, accessEndsAt: null }, at("2026-12-09T12:00:00Z"))).toBe("first");
  });

  it("names the date and time access ends, in the student's own time zone", () => {
    const ends = new Date(grace.accessEndsAt!);
    const time = new Intl.DateTimeFormat("en-US", { hour: "numeric" }).format(ends);
    expect(endsAt(grace.accessEndsAt!)).toBe(`Dec ${ends.getDate()} at ${time}`);
    const half = new Date(ends.getTime() + 30 * 60_000).toISOString();
    expect(endsAt(half)).toBe(`Dec ${new Date(half).getDate()} at ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(half))}`);
    expect(endsAt("not a date")).toBeNull();
    expect(popupCopy(grace, "final", "bank").title).toBe(`Access to this plan ends ${GRACE_ENDS}.`);
    expect(popupCopy({ ...grace, accessEndsAt: null }, "final", "bank").title).toBe("Access to this plan ends soon.");
    expect(popupCopy({ ...grace, reason: null }, "final", "bank").text).toBe("Your $10.00 renewal is still unpaid.");
    expect(popupCopy({ ...grace, reason: "declined" }, "ended", "bank")).toEqual({
      title: "Access to this plan is paused.",
      text: "Your $10.00 renewal is still unpaid. Your bank declined it. Some banks block online payments until you allow them in your banking app.",
      next: "Pay it to get access back.",
    });
  });
});

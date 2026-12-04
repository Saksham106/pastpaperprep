import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({ trackProductEvent: vi.fn() }));
vi.mock("@/lib/product-analytics", () => analytics);

import { ExamPassOffer, visibleExamPassSessions } from "@/components/ExamPassOffer";
import { getBillingBanks } from "@/lib/banks";

const fetchMock = vi.fn();
const banks = getBillingBanks();
const DEC = new Date("2026-12-04T12:00:00Z");
const APRIL = new Date("2027-04-02T12:00:00Z");
const card = (name: string) => screen.getByRole("heading", { name }).closest("article") as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

describe("visibleExamPassSessions", () => {
  it("sells May/June first and shows Oct/Nov as coming from 1 April", () => {
    expect(visibleExamPassSessions(DEC).map(({ session, onSale }) => [session.id, onSale])).toEqual([["may-jun-2027", true], ["oct-nov-2027", false]]);
    expect(visibleExamPassSessions(APRIL).map(({ onSale }) => onSale)).toEqual([true, true]);
    expect(visibleExamPassSessions(new Date("2027-12-01T00:00:00Z"))).toEqual([]);
  });
});

describe("ExamPassOffer", () => {
  it("shows the session end date and the three pass prices", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    expect(screen.getByText("Pay once. Access until 30 June 2027.")).toBeInTheDocument();
    expect(within(card("One Bank")).getByText("$29")).toBeInTheDocument();
    expect(within(card("Build your pass")).getByText("$49")).toBeInTheDocument();
    expect(within(card("All Access")).getByText("$129")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oct/Nov 2027 · from 1 April" })).toBeDisabled();
  });

  it("prices the builder live and promotes six banks to All Access", () => {
    const picked = banks.slice(0, 6).map((bank) => bank.slug);
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={picked.slice(0, 3)} />);
    expect(within(card("Build your pass")).getByText("$69")).toBeInTheDocument();
    expect(within(card("Build your pass")).getByRole("button", { name: "Get pass for 3 banks" })).toBeEnabled();
  });

  it("starts the pass checkout with only the tier, session and banks", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ url: "https://checkout.stripe.com/c/pay/cs_test_1" }) });
    const navigate = vi.fn();
    const picked = banks.slice(0, 2).map((bank) => bank.slug);
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={picked} />);
    fireEvent.click(within(card("Build your pass")).getByRole("button", { name: "Get pass for 2 banks" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/billing/pass/checkout");
    expect(JSON.parse(init.body)).toEqual({ tier: "banks", session: "may-jun-2027", bankIds: [...picked].sort() });
    fetchMock.mockClear();
    fireEvent.click(within(card("All Access")).getByRole("button", { name: "Get All Access pass" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ tier: "all", session: "may-jun-2027" });
    void navigate;
  });

  it("explains a refused checkout", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ code: "EXAM_PASS_HAS_PLAN" }) });
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    fireEvent.click(within(card("All Access")).getByRole("button", { name: "Get All Access pass" }));
    expect(await screen.findByText(/Turn off renewal, then get a pass once it ends/)).toBeInTheDocument();
  });

  it("sends visitors to sign in and back to the same pass, without auto-continuing a subscription", () => {
    render(<ExamPassOffer authenticated={false} availableBanks={banks} now={DEC} />);
    expect(within(card("All Access")).getByRole("link", { name: "Get All Access pass" }))
      .toHaveAttribute("href", `/login?next=${encodeURIComponent("/pricing?plan=pass&session=may-jun-2027&tier=all")}`);
  });

  it("tells pass holders and subscribers why they can't buy, and disables checkout", () => {
    const { unmount } = render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} blocked={{ kind: "pass", until: "2027-06-30T23:59:59.000Z" }} />);
    expect(screen.getByText(/Your exam pass runs until 30 June 2027/)).toBeInTheDocument();
    expect(within(card("All Access")).getByRole("button", { name: "Get All Access pass" })).toBeDisabled();
    unmount();
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} blocked={{ kind: "plan" }} />);
    expect(screen.getByText(/You have a plan that renews/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opens a pass link on the session it names once that session is on sale", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={APRIL} initialSessionId="oct-nov-2027" />);
    expect(screen.getByText("Pay once. Access until 30 November 2027.")).toBeInTheDocument();
  });
});

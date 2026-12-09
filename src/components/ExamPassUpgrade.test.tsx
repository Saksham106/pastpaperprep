import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({ trackProductEvent: vi.fn() }));
vi.mock("@/lib/product-analytics", () => analytics);

import { ExamPassUpgrade } from "@/components/ExamPassUpgrade";
import { getBillingBanks, type BankSlug } from "@/lib/banks";

const fetchMock = vi.fn();
const banks = getBillingBanks();
const DEC = new Date("2026-12-04T12:00:00Z");
const UNTIL = "2027-06-30T23:59:59+00:00";
const PASS: BankSlug[] = ["igcse", "ib-hl"];
const nameOf = (slug: string) => banks.find((bank) => bank.slug === slug)!.shortName;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

describe("ExamPassUpgrade", () => {
  it("offers only banks not in the pass and shows the difference before paying", () => {
    render(<ExamPassUpgrade passBankIds={PASS} until={UNTIL} availableBanks={banks} now={DEC} />);
    expect(screen.getByRole("heading", { name: "Add to your pass" })).toBeInTheDocument();
    expect(screen.getByText("Same end date, 30 June 2027. You pay the difference.")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: new RegExp(nameOf("igcse")) })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Pay/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(nameOf("ib-sl")) }));
    expect(document.querySelector(".exam-pass-upgrade-quote")).toHaveTextContent("Your pass for 7 months: $63With 1 more bank: $84You pay $21");
    expect(screen.getByRole("button", { name: "Pay $21" })).toBeInTheDocument();
  });

  it("can switch to All Access and sends only the choice; the server prices it", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ url: "https://checkout.stripe.com/c/pay/cs_u" }) });
    const navigate = vi.fn();
    render(<ExamPassUpgrade passBankIds={PASS} until={UNTIL} availableBanks={banks} now={DEC} navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Or every subject with All Access: $91" }));
    expect(document.querySelector(".exam-pass-upgrade-quote")).toHaveTextContent("With All Access: $154");
    fireEvent.click(screen.getByRole("button", { name: "Pay $91" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_u"));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/billing/pass/upgrade");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ tier: "all" });
  });

  it("explains a refused upgrade", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ code: "ONE_TIME_PAYMENT_PENDING" }) });
    render(<ExamPassUpgrade passBankIds={PASS} until={UNTIL} availableBanks={banks} now={DEC} />);
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(nameOf("ib-sl")) }));
    fireEvent.click(screen.getByRole("button", { name: "Pay $21" }));
    expect(await screen.findByText(/still being confirmed/)).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ tier: "banks", addBankIds: ["ib-sl"] });
  });

  it("is hidden once the pass's session is off sale or the end date matches no session", () => {
    const { container, rerender } = render(<ExamPassUpgrade passBankIds={PASS} until={UNTIL} availableBanks={banks} now={new Date("2027-06-16T00:00:00Z")} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ExamPassUpgrade key="other" passBankIds={PASS} until="2027-05-01T00:00:00Z" availableBanks={banks} now={DEC} />);
    expect(container).toBeEmptyDOMElement();
  });
});

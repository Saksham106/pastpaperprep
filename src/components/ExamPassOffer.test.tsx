import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({ trackProductEvent: vi.fn() }));
vi.mock("@/lib/product-analytics", () => analytics);

import { ExamPassOffer, visibleExamPassSessions } from "@/components/ExamPassOffer";
import { getBillingBanks } from "@/lib/banks";

const fetchMock = vi.fn();
const banks = getBillingBanks();
const DEC = new Date("2026-12-04T12:00:00Z");
const JULY = new Date("2027-07-02T12:00:00Z");
const card = (name: string) => screen.getByRole("heading", { name }).closest("article") as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

describe("visibleExamPassSessions", () => {
  it("sells every session from May/June 2027 to May/June 2029, dropping each two weeks before it ends", () => {
    expect(visibleExamPassSessions(DEC).map(({ session, onSale }) => [session.id, onSale])).toEqual([
      ["may-jun-2027", true], ["oct-nov-2027", true], ["may-jun-2028", true], ["oct-nov-2028", true], ["may-jun-2029", true],
    ]);
    expect(visibleExamPassSessions(JULY).map(({ session }) => session.id)).toEqual(["oct-nov-2027", "may-jun-2028", "oct-nov-2028", "may-jun-2029"]);
    expect(visibleExamPassSessions(new Date("2029-07-01T00:00:00Z"))).toEqual([]);
  });
});

describe("ExamPassOffer", () => {
  it("shows what the pass costs per month big, the one payment small, and when access ends", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    expect(screen.queryByText(/Pay once\./)).not.toBeInTheDocument();
    expect(screen.queryByText(/months left/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "May/June 2027" })).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector(".exam-pass-access")).toHaveTextContent("Access until 30 June 2027 · pay once, never renews");
    expect(screen.queryByText(/What happens after/)).not.toBeInTheDocument();
    expect(within(card("One Bank")).getByText("$5")).toBeInTheDocument();
    expect(within(card("One Bank")).getByText("Billed $35 once for 7 months. Save 17%")).toBeInTheDocument();
    expect(within(card("Build your pass")).getByText("$9")).toBeInTheDocument();
    expect(within(card("Build your pass")).getByText("From")).toBeInTheDocument();
    expect(screen.queryByText(/UPI/)).not.toBeInTheDocument();
    expect(within(card("Build your pass")).getByText("Billed $63 once for 7 months. Save 10%")).toBeInTheDocument();
    expect(within(card("All Access")).getByText("$22")).toBeInTheDocument();
    expect(within(card("All Access")).getByText("Billed $154 once for 7 months. Save 12%")).toBeInTheDocument();
    expect(screen.getAllByText("/ month")).toHaveLength(3);
  });

  it("charges the annual rate for a pass over a year", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    fireEvent.click(screen.getByRole("button", { name: "May/June 2029" }));
    expect(document.querySelector(".exam-pass-access")).toHaveTextContent("Access until 30 June 2029 · pay once, never renews");
    expect(within(card("All Access")).getByText("$18")).toBeInTheDocument();
    expect(within(card("All Access")).getByText("Billed $558 once for 31 months. Save 28%")).toBeInTheDocument();
    expect(analytics.trackProductEvent).toHaveBeenCalledWith("exam_pass_session_change", { passSession: "may-jun-2029" });
  });

  it("prices the builder live and promotes six banks to All Access", () => {
    const picked = banks.slice(0, 6).map((bank) => bank.slug);
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={picked.slice(0, 3)} />);
    expect(within(card("Build your pass")).getByText("$12")).toBeInTheDocument();
    expect(within(card("Build your pass")).queryByText("From")).not.toBeInTheDocument();
    expect(within(card("Build your pass")).getByText("Billed $84 once for 7 months. Save 14%")).toBeInTheDocument();
    expect(within(card("Build your pass")).getByRole("button", { name: "Get pass for 3 banks" })).toBeEnabled();
  });

  it("nudges one more bank at the pass rate, as the subscription cards do", () => {
    const picked = banks.slice(0, 3).map((bank) => bank.slug);
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={picked} />);
    expect(within(card("Build your pass")).getByRole("button", { name: /Add 1 more bank for just \$3\/mo more/ })).toBeInTheDocument();
  });

  it("shows the All Access goal at five banks and no nudge once it is All Access", () => {
    const { unmount } = render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={banks.slice(0, 5).map((bank) => bank.slug)} />);
    const nudge = within(card("Build your pass")).getByRole("button", { name: /1 bank away from All Access/ });
    expect(nudge).toHaveTextContent("Add a bank for just $4/mo more");
    unmount();
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={banks.slice(0, 6).map((bank) => bank.slug)} />);
    expect(within(card("Build your pass")).queryByRole("button", { name: /more/ })).not.toBeInTheDocument();
  });

  it("hands One Bank's pick to the builder from its nudge", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={[banks[0].slug]} />);
    fireEvent.click(within(card("One Bank")).getByRole("button", { name: /Add a second bank for just \$4\/mo more/ }));
    expect(within(card("Build your pass")).getByText("1 selected")).toBeInTheDocument();
    expect(within(card("One Bank")).queryByRole("button", { name: /second bank/ })).toBeInTheDocument();
  });

  it("opens the bank list from the pick button and says what is missing, as the subscription cards do", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    fireEvent.click(within(card("Build your pass")).getByRole("button", { name: "Pick 2+ banks" }));
    expect(within(card("Build your pass")).getByRole("status")).toHaveTextContent("Pick at least 2 banks to continue.");
    expect(card("Build your pass").querySelector("details")).toHaveProperty("open", true);
    fireEvent.click(within(card("One Bank")).getByRole("button", { name: "Pick a bank" }));
    expect(within(card("One Bank")).getByRole("status")).toHaveTextContent("Pick a bank first.");
    expect(analytics.trackProductEvent).toHaveBeenCalledWith("pick_prompt_click", expect.objectContaining({ mode: "single", passSession: "may-jun-2027" }));
  });

  it("keeps One Bank's checkout label short whichever bank is picked, so the card never widens", () => {
    const longest = [...banks].sort((a, b) => b.shortName.length - a.shortName.length)[0];
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={[longest.slug]} />);
    expect(within(card("One Bank")).getByRole("button", { name: "Get pass for 1 bank" })).toBeEnabled();
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain(".pricing-decision-grid .plan-checkout { grid-template-columns: minmax(0, 1fr); }");
    expect(css).toContain("grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) auto;");
  });

  it("puts the card artwork behind every pass card", () => {
    const { container } = render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    expect(container.querySelectorAll(".pricing-plan-engraving")).toHaveLength(3);
  });

  it("shows the phone checkout bar with the pass rate and the one payment", () => {
    const { container } = render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    expect(container.querySelector(".mobile-plan-bar")).toBeNull();
    fireEvent.click(within(card("Build your pass")).getByRole("button", { name: "Pick 2+ banks" }));
    for (const bank of banks.slice(0, 3)) fireEvent.click(within(card("Build your pass")).getByRole("checkbox", { name: new RegExp(bank.shortName) }));
    const bar = container.querySelector(".mobile-plan-bar") as HTMLElement;
    expect(bar).toHaveTextContent("3 banks");
    expect(bar).toHaveTextContent("$12/mo");
    expect(bar).toHaveTextContent("$84 once for 7 months");
  });

  it("shows no nudges to someone who can't buy a pass", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialBankIds={banks.slice(0, 3).map((bank) => bank.slug)} blocked={{ kind: "plan" }} />);
    expect(screen.queryByRole("button", { name: /bank for just/ })).not.toBeInTheDocument();
  });

  it("lets a signed-in student without a plan ask a parent to pay for each pass", async () => {
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST"
      ? { ok: true, status: 200, json: async () => ({ url: "https://pastpaperprep.com/pay/t", plan: { title: "Exam pass · All Access" }, pass: null, emailed: null, parentEmail: null }) }
      : { ok: true, status: 200, json: async () => ({ enabled: true, link: null, pass: null }) });
    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } });
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} parentPay />);
    expect(screen.getAllByRole("button", { name: "Ask a parent to pay" })).toHaveLength(3);

    fireEvent.click(within(card("All Access")).getByRole("button", { name: "Ask a parent to pay" }));
    const sheet = card("All Access").querySelector("dialog") as HTMLElement;
    expect(within(sheet).getByText("All Access exam pass")).toBeInTheDocument();
    expect(within(sheet).getByText("$22")).toBeInTheDocument();
    expect(within(sheet).getByText("$154 once · until 30 June 2027")).toBeInTheDocument();
    expect(within(sheet).queryByText(/Shown to your parent|checkout shows/)).not.toBeInTheDocument();
    // The 3-day pass depends on server checks (verified email, history, daily cap), so it is never promised before the link.
    expect(within(sheet).queryByText(/3 days/)).not.toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Copy link instead" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/parent-pay/link", expect.objectContaining({ method: "POST" })));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(post[1].body)).toEqual({ productId: "exam_pass_all", interval: "one_time", passSession: "may-jun-2027", selectedBankIds: [], parentEmail: "", studentName: "" });
  });

  it("asks for a bank before a One Bank parent link, and sends the picked bank once there is one", () => {
    const { unmount } = render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} parentPay />);
    expect(within(card("One Bank")).getByText("Pick your banks first.")).toBeInTheDocument();
    unmount();
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} parentPay initialBankIds={[banks[0].slug]} />);
    expect(within(card("One Bank")).getByText(`${banks[0].shortName} exam pass`)).toBeInTheDocument();
    expect(within(card("One Bank")).getByText("$35 once · until 30 June 2027")).toBeInTheDocument();
  });

  it("keeps the parent sheet fixed on screen: card rules that position their children skip the dialog", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const rules = css.split("\n").filter((line) => /\.pricing-option > [^{]*\{ position: relative/.test(line));
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule).toContain(":not(dialog)");
  });

  it("offers no parent link to visitors, previews or anyone who can't buy a pass", () => {
    const { rerender } = render(<ExamPassOffer authenticated={false} availableBanks={banks} now={DEC} parentPay />);
    expect(screen.queryByRole("button", { name: "Ask a parent to pay" })).not.toBeInTheDocument();
    rerender(<ExamPassOffer authenticated availableBanks={banks} now={DEC} parentPay blocked={{ kind: "plan" }} />);
    expect(screen.queryByRole("button", { name: "Ask a parent to pay" })).not.toBeInTheDocument();
    rerender(<ExamPassOffer authenticated availableBanks={banks} now={DEC} parentPay previewOnly />);
    expect(screen.queryByRole("button", { name: "Ask a parent to pay" })).not.toBeInTheDocument();
    rerender(<ExamPassOffer authenticated availableBanks={banks} now={DEC} />);
    expect(screen.queryByRole("button", { name: "Ask a parent to pay" })).not.toBeInTheDocument();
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

  it("opens a pass link on the session it names while that session is on sale", () => {
    render(<ExamPassOffer authenticated availableBanks={banks} now={DEC} initialSessionId="oct-nov-2027" />);
    expect(document.querySelector(".exam-pass-access")).toHaveTextContent("Access until 30 November 2027 · pay once, never renews");
    // Twelve months costs no more than a year of the annual plan.
    expect(within(card("One Bank")).getByText("$4")).toBeInTheDocument();
    expect(within(card("One Bank")).getByText("Billed $48 once for 12 months. Save 33%")).toBeInTheDocument();
  });
});

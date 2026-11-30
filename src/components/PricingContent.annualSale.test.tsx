import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PricingContent } from "@/components/PricingContent";

const card = (name: string) => screen.getByRole("heading", { name }).closest("article") as HTMLElement;
const text = (root: Element | null, selector: string) => root?.querySelector(selector)?.textContent ?? null;
const headline = (name: string) => ({ was: text(card(name), ".plan-price-was"), now: text(card(name), ".plan-price strong"), tag: text(card(name), ".plan-sale-tag") });
const saleNote = (name: string) => text(card(name), ".plan-sale-note");
const nudge = (name: string) => text(card(name), ".plan-upgrade-nudge");
const goalBar = (name: string) => [...card(name).querySelectorAll(".plan-upgrade-nudge-track i")].map((bar) => bar.hasAttribute("data-filled") ? 1 : 0).join("");

describe("annual sale on the pricing page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
    document.documentElement.setAttribute("data-annual-sale", "live");
  });
  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.removeAttribute("data-annual-sale");
  });

  it("strikes the standard per-month price and shows the sale price, tag and first-year charge", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);

    expect(headline("One Bank")).toEqual({ was: "$4", now: "$3", tag: "25% off" });
    expect(saleNote("One Bank")).toBe("$36 for your first year then $48/yr");
    expect(headline("All Access")).toEqual({ was: "$18", now: "$10.80", tag: "40% off" });
    expect(saleNote("All Access")).toBe("$129.60 for your first year then $216/yr");
    expect(card("All Access").querySelector(".plan-sale-renews")?.textContent).toBe("then $216/yr");
  });

  it("prices the builder from the selected quantity", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    const checkboxes = within(card("Build Your Plan")).getAllByRole("checkbox");

    expect(headline("Build Your Plan")).toEqual({ was: "$7", now: "$4.90", tag: "30–35% off" });
    expect(saleNote("Build Your Plan")).toBe("From $58.80 for your first year then $84/yr");
    checkboxes.slice(0, 3).forEach((checkbox) => fireEvent.click(checkbox));
    expect(headline("Build Your Plan")).toEqual({ was: "$10", now: "$7", tag: "30% off" });
    expect(saleNote("Build Your Plan")).toBe("$84 for your first year then $120/yr");
    fireEvent.click(checkboxes[3]);
    expect(headline("Build Your Plan")).toEqual({ was: "$13", now: "$8.45", tag: "35% off" });
    fireEvent.click(checkboxes[4]);
    fireEvent.click(checkboxes[5]);
    expect(headline("Build Your Plan")).toEqual({ was: "$18", now: "$10.80", tag: "40% off" });
  });

  it("shows how many banks are left to the next discount, with a progress bar and the next bank's price", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    const checkboxes = within(card("Build Your Plan")).getAllByRole("checkbox");

    expect(nudge("Build Your Plan")).toBeNull();
    checkboxes.slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    expect(nudge("Build Your Plan")).toBe("2 banks away from 35% offAdd a bank for just $2.10/mo more");
    expect(goalBar("Build Your Plan")).toBe("1100");
    fireEvent.click(checkboxes[2]);
    expect(nudge("Build Your Plan")).toBe("1 bank away from 35% offAdd a bank for just $1.45/mo more");
    expect(goalBar("Build Your Plan")).toBe("1110");
    checkboxes.slice(3, 5).forEach((checkbox) => fireEvent.click(checkbox));
    expect(nudge("Build Your Plan")).toBe("1 bank away from All Access · 40% offAdd a bank for just $0.40/mo more");
    expect(goalBar("Build Your Plan")).toBe("111110");
    fireEvent.click(checkboxes[5]);
    expect(nudge("Build Your Plan")).toBeNull();
  });

  it("does not nudge One Bank while the builder holds the selection", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" initialBankIds={["igcse", "ib-hl", "ib-sl"]} />);
    expect(nudge("Build Your Plan")).toBe("1 bank away from 35% offAdd a bank for just $1.45/mo more");
    expect(nudge("One Bank")).toBeNull();
  });

  it("opens the bank list from the nudge's Add a bank button", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    const builder = card("Build Your Plan");
    within(builder).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    const picker = builder.querySelector("details") as HTMLDetailsElement;
    picker.open = false;
    Element.prototype.scrollIntoView = vi.fn();

    fireEvent.click(within(builder).getByRole("button", { name: /away from 35% off/ }));
    expect(picker.open).toBe(true);
  });

  it("prices the bank-focus card's second-bank and All Access chips at sale prices", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" initialProductId="bank_igcse" />);
    const focus = container.querySelector(".pricing-bank-focus") as HTMLElement;

    expect(text(focus, ".plan-price-was")).toBe("$4");
    expect(text(focus, ".plan-price strong")).toBe("$3");
    expect(within(focus).getByText("Add one for just $1.90/month, and get 30% off.")).toBeInTheDocument();
    expect(focus.querySelector(".pricing-bank-focus-all")?.textContent).toMatch(/banks · \$10\.80\/mo$/);
  });

  it("shows nothing on monthly beyond the annual toggle badge", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="monthly" />);

    expect(container.querySelector(".plan-sale-note, .plan-price-was, .plan-upgrade-nudge-track")).toBeNull();
    expect(screen.getByRole("button", { name: /Annual/ })).toHaveTextContent("Up to 40% off");
  });

  it.each([
    ["after the window", () => vi.setSystemTime(new Date("2026-12-03T00:00:00Z"))],
    ["when no sale is configured", () => document.documentElement.removeAttribute("data-annual-sale")],
  ])("shows standard annual pricing %s", (_label, setup) => {
    setup();
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);

    expect(container.querySelector(".plan-sale-note, .plan-price-was")).toBeNull();
    expect(card("All Access").querySelector(".plan-billing-note")?.textContent).toBe("Billed $216 once a year. Save 28%");
  });

  it("on Monthly, offers each card its own annual per-month price with the sale, and switches to Annual when pressed", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="monthly" />);
    const line = (name: string) => text(card(name), ".plan-annual-switch");
    expect(line("One Bank")).toBe("Or $3/mo with annual · Black Friday");
    expect(line("Build Your Plan")).toBe("Or from $4.90/mo with annual · Black Friday");
    expect(line("All Access")).toBe("Or $10.80/mo with annual · Black Friday");
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    expect(line("Build Your Plan")).toBe("Or $4.90/mo with annual · Black Friday");
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(2, 4).forEach((checkbox) => fireEvent.click(checkbox));
    expect(line("Build Your Plan")).toBe("Or $8.45/mo with annual · Black Friday");

    fireEvent.click(card("One Bank").querySelector(".plan-annual-switch") as HTMLButtonElement);
    expect(screen.getByRole("button", { name: /^Annual/ })).toHaveAttribute("aria-pressed", "true");
    expect(card("One Bank").querySelector(".plan-annual-switch")).toBeNull();
  });

  it("shows the picked plan's per-month price in the phone bar", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    const bar = () => container.querySelector(".mobile-plan-bar");
    expect(bar()).toBeNull();
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    expect(bar()).toHaveTextContent("2 banks$4.90/mo");
    expect(bar()?.querySelector(".mobile-plan-bar-terms")?.textContent).toBe("$58.80 today, then $84/yr");
    fireEvent.click(within(card("One Bank")).getAllByRole("radio")[0]);
    expect(bar()?.querySelector("span")?.textContent).not.toBe("2 banks");
    expect(bar()).toHaveTextContent("$3/mo");
  });
});

describe("upgrade nudge without a sale", () => {
  it("on Monthly, offers each card its annual per-month price at list prices", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="monthly" />);
    const line = (name: string) => text(card(name), ".plan-annual-switch");
    expect(line("One Bank")).toBe("Or $4/mo with annual");
    expect(line("Build Your Plan")).toBe("Or from $7/mo with annual");
    expect(line("All Access")).toBe("Or $18/mo with annual");
  });

  it("prices one more bank per month on monthly and annual plans, without a ladder", () => {
    const { rerender } = render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="monthly" />);
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    expect(nudge("Build Your Plan")).toBe("Add 1 more bank for just $4/mo more");
    expect(goalBar("Build Your Plan")).toBe("");

    rerender(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    expect(nudge("Build Your Plan")).toBe("Add 1 more bank for just $3/mo more");
  });

  it("moves One Bank's bank into the builder and opens its list for the second pick", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" initialProductId="bank_igcse" />);
    expect(nudge("One Bank")).toBe("Add a second bank for just $3/mo more");
    Element.prototype.scrollIntoView = vi.fn();

    fireEvent.click(card("One Bank").querySelector("button.plan-upgrade-nudge") as HTMLButtonElement);

    const builder = card("Build Your Plan");
    expect(within(builder).getByRole("button", { name: "Pick 1 more bank" })).toBeInTheDocument();
    expect((within(builder).getAllByRole("checkbox") as HTMLInputElement[]).filter((box) => box.checked).map((box) => box.name)).toEqual(["custom-bank-igcse"]);
    expect((builder.querySelector("details") as HTMLDetailsElement).open).toBe(true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it("keeps banks already in the builder when One Bank hands over its bank", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    Element.prototype.scrollIntoView = vi.fn();
    const slugOf = (input: Element) => input.closest("label")?.getAttribute("data-bank-id");
    const builderPicked = () => (within(card("Build Your Plan")).getAllByRole("checkbox") as HTMLInputElement[]).filter((box) => box.checked).map(slugOf).sort();
    const builderFirst = within(card("Build Your Plan")).getAllByRole("checkbox")[0];
    fireEvent.click(builderFirst);
    const oneBankRadio = (within(card("One Bank")).getAllByRole("radio") as HTMLInputElement[]).find((radio) => slugOf(radio) !== slugOf(builderFirst))!;
    fireEvent.click(oneBankRadio);

    fireEvent.click(card("One Bank").querySelector("button.plan-upgrade-nudge") as HTMLButtonElement);

    expect(builderPicked()).toEqual([slugOf(builderFirst), slugOf(oneBankRadio)].sort());
  });

  it("is not shown to subscribers buying an add-on", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} initialBankIds={["igcse", "ib-hl"]} />);
    expect(container.querySelector(".plan-upgrade-nudge")).toBeNull();
  });
});

describe("phone checkout bar and hand-off", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("starts the card's own checkout from the bar on signed-in Monthly", async () => {
    const fetchMock = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<PricingContent authenticated hasPaidAccess={false} initialInterval="monthly" />);
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    const bar = container.querySelector(".mobile-plan-bar") as HTMLElement;
    expect(bar.querySelector(".mobile-plan-bar-terms")?.textContent).toBe("Billed monthly");

    fireEvent.click(within(bar).getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/billing/checkout", expect.anything()));
  });

  it("marks exactly one checkout action per buyable card for the bar", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="monthly" />);
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));
    const actions = card("Build Your Plan").querySelectorAll("[data-plan-cta] :is(button, a)");
    expect(actions).toHaveLength(1);
    expect(actions[0]).toHaveTextContent("Continue with 2 banks");
    expect(container.querySelectorAll("[data-plan-cta]").length).toBe(1);
  });

  it("watches the checkout action itself, so an open picker on screen can't hide the bar", async () => {
    const observed: Element[] = [];
    vi.stubGlobal("IntersectionObserver", class { observe(element: Element) { observed.push(element); } disconnect() {} unobserve() {} takeRecords() { return []; } });
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((checkbox) => fireEvent.click(checkbox));

    await waitFor(() => expect(observed.length).toBeGreaterThan(0));
    const target = observed.at(-1) as HTMLElement;
    expect(target.matches("[data-plan-cta] :is(button, a)")).toBe(true);
    expect(target).toHaveTextContent("Continue with 2 banks");
    expect(target.closest("details")).toBeNull();
  });

  it("drops a One Bank hand-off once the URL selection changes, even when it changes back", () => {
    Element.prototype.scrollIntoView = vi.fn();
    const props = { authenticated: false, hasPaidAccess: false, initialInterval: "annual" as const };
    const { rerender } = render(<PricingContent {...props} />);
    const slugOf = (input: Element) => input.closest("label")?.getAttribute("data-bank-id");
    const builderPicked = () => (within(card("Build Your Plan")).getAllByRole("checkbox") as HTMLInputElement[]).filter((box) => box.checked).map(slugOf).sort();
    const radio = within(card("One Bank")).getAllByRole("radio")[0];
    fireEvent.click(radio);
    fireEvent.click(card("One Bank").querySelector("button.plan-upgrade-nudge") as HTMLButtonElement);
    expect(builderPicked()).toEqual([slugOf(radio)]);

    rerender(<PricingContent {...props} initialBankIds={["igcse", "ib-hl"]} />);
    expect(builderPicked()).toEqual(["ib-hl", "igcse"]);
    rerender(<PricingContent {...props} />);
    expect(builderPicked()).toEqual([]);
  });
});

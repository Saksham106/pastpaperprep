import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PricingContent } from "@/components/PricingContent";
import { BANK_CATALOG, getCatalogBillingBanks, getCatalogRuntimeBanks, catalogBankToRuntimeBank } from "@/lib/catalog";
import { freeTierScope } from "@/lib/free-tier-scope";

const availableBanks = getCatalogRuntimeBanks();
const cambridgeBankCount = availableBanks.filter((bank) => bank.qualification === "Cambridge IGCSE").length;
const ibBankCount = availableBanks.filter((bank) => bank.qualification === "International Baccalaureate").length;

describe("approved custom-bank pricing", () => {
  it("shows partial manual-access cards read-only in both billing periods", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess manualAccess currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    expect(container.querySelectorAll(".pricing-option button")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /annual/i }));
    expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    expect(container.querySelectorAll(".pricing-option button")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    expect(container.querySelectorAll(".pricing-option button")).toHaveLength(0);
    expect(screen.getByText("Manual access")).toBeInTheDocument();
    expect(screen.queryByText("All available banks are already included.")).not.toBeInTheDocument();
    expect(container.querySelectorAll(".pricing-plan-access-note")).toHaveLength(0);
    expect(screen.queryByText(/Shown for comparison|not your current charge|Included with your/)).not.toBeInTheDocument();
  });

  it("shows read-only plan cards for complimentary all-access without purchase controls", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess complimentaryAccess currentPlanProductIds={["bundle_all"]} availableBanks={availableBanks} />);
    expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    expect(container.querySelectorAll(".pricing-decision-grid button")).toHaveLength(0);
    expect(screen.queryByText(/included with your complimentary access/i)).not.toBeInTheDocument();
  });

  it("shows covered plan cards without subscription editors for lifetime owners", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess currentPlanProductIds={["lifetime_all_access"]} availableBanks={availableBanks} />);
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    expect(container.querySelector(".pricing-account-plan-editor")).toBeNull();
    expect(container.querySelectorAll(".pricing-option button")).toHaveLength(0);
  });

  it("shows optional add-on offers only for an explicit request and keeps account management primary", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanNames={["One Bank"]} currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    expect(screen.getByRole("link", { name: "Manage billing" })).toHaveAttribute("href", "/account/billing");
    const comparison = container.querySelector<HTMLDetailsElement>("details.pricing-additional-offers");
    expect(comparison).not.toBeNull();
    expect(comparison).toHaveAttribute("open");
    expect(comparison).toHaveTextContent(/separate charge and renewal/i);
    expect(within(comparison!).getByRole("heading", { name: "Build Your Plan" })).toBeInTheDocument();
  });

  it("does not offer another plan to an existing all-access owner, even on an add-on link", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanNames={["All Access"]} currentPlanProductIds={["bundle_all"]} ownedBankIds={availableBanks.map((bank) => bank.slug)} availableBanks={availableBanks} />);
    expect(container.querySelector("details.pricing-additional-offers")).toBeNull();
    expect(container.querySelectorAll(".pricing-option")).toHaveLength(0);
  });

  it("shows each parent sheet the monthly price big and the billing under it, including an empty annual builder", () => {
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => null })));
    const { container } = render(<PricingContent authenticated hasPaidAccess={false} parentPay initialInterval="annual" availableBanks={availableBanks} />);
    expect(screen.getAllByRole("button", { name: "Ask a parent to pay" })).toHaveLength(3);
    const allAccess = [...container.querySelectorAll("article")].find((card) => card.getAttribute("data-plan-mode") === "all") as HTMLElement;
    fireEvent.click(within(allAccess).getByRole("button", { name: "Ask a parent to pay" }));
    const sheet = allAccess.querySelector("dialog") as HTMLElement;
    expect(within(sheet).getByText("$18")).toBeInTheDocument();
    expect(within(sheet).getByText("$216 billed yearly")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("preserves first-purchase cards for signed-in free students", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess={false} availableBanks={availableBanks} />);
    expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    expect(container.querySelector("details.pricing-additional-offers")).toBeNull();
  });

  it("does not show redundant plans to an all-access customer", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess currentPlanNames={["All Access"]} currentPlanProductIds={["bundle_all"]} ownedBankIds={availableBanks.map((bank) => bank.slug)} availableBanks={availableBanks} />);
    expect(screen.queryByRole("heading", { name: "Your current access" })).not.toBeInTheDocument();
    expect(container.querySelector("details.pricing-additional-offers")).toBeNull();
    expect(container.querySelectorAll(".pricing-option")).toHaveLength(0);
    expect(screen.queryByText("Not ready to pay?")).not.toBeInTheDocument();
    expect(container.querySelector(".pricing-current-plan")).toBeNull();
    expect(screen.queryByText("Pay only for what you study.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Unlock/ })).not.toBeInTheDocument();
  });

  it("gives paid subscribers a direct My Account path before offering a separate purchase", () => {
    render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    expect(within(screen.getByRole("region", { name: "Change your current subscription" })).getByRole("link", { name: "Manage billing" })).toHaveAttribute("href", "/account/billing");
  });

  it("shows One Bank as current for a one-bank customer without allowing repurchase", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    const one = screen.getByRole("heading", { name: "One Bank" }).closest("article")!;
    expect(container.querySelector(".pricing-current-plan")).toBeNull();
    const builder = container.querySelector("details.pricing-additional-offers [data-plan-tone=builder]") as HTMLElement;
    const all = screen.getByRole("heading", { name: "All Access" }).closest("article")!;
    expect(screen.queryByRole("heading", { name: "Add another bank" })).not.toBeInTheDocument();
    expect(one).toHaveAttribute("data-current-plan", "true");
    expect(within(one).getByRole("radio", { name: "IB Math AA HL" })).toBeInTheDocument();
    expect(within(one).queryByRole("radio", { name: "IB Math AA SL" })).not.toBeInTheDocument();
    expect(within(builder).getByRole("checkbox", { name: "IB Math AA HL" })).toBeInTheDocument();
    expect(within(builder).queryByRole("checkbox", { name: "IB Math AA SL" })).not.toBeInTheDocument();
    expect(within(all).getByRole("checkbox", { name: /existing subscriptions keep renewing/i })).toBeInTheDocument();
    expect(within(all).queryByRole("button", { name: /all access/i })).not.toBeInTheDocument();
    expect(container.querySelectorAll(".pricing-decision-grid > .pricing-option")).toHaveLength(3);
    expect(within(one).queryByText(/Standard price for a new subscription/i)).not.toBeInTheDocument();
  });

  it("does not mislabel two separately purchased banks as a discounted builder bundle", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl", "bank_ib_hl"]} ownedBankIds={["ib-sl", "ib-hl"]} availableBanks={availableBanks} />);
    expect(screen.getByRole("heading", { name: "One Bank" }).closest("article")).toHaveAttribute("data-current-plan", "true");
    expect(screen.getByRole("heading", { name: "Build Your Plan" }).closest("article")).not.toHaveAttribute("data-current-plan");
    expect(container.querySelectorAll('[data-current-plan="true"]')).toHaveLength(1);
    expect(screen.getByText("Your subscriptions")).toBeInTheDocument();
    expect(container.querySelector(".pricing-current-plan")).toBeNull();
  });

  it("highlights a real custom bundle and never implies it is the single-bank plan", () => {
    render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bundle_custom"]} ownedBankIds={["ib-sl", "ib-hl"]} availableBanks={availableBanks} />);
    expect(screen.getByRole("heading", { name: "Build Your Plan" }).closest("article")).toHaveAttribute("data-current-plan", "true");
    expect(screen.getByRole("heading", { name: "One Bank" }).closest("article")).not.toHaveAttribute("data-current-plan");
  });

  it("marks a complimentary all-access grant as access, not a paid Stripe subscription", () => {
    render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanNames={["All Access"]} currentPlanProductIds={["bundle_all"]} complimentaryAccess ownedBankIds={availableBanks.map((bank) => bank.slug)} availableBanks={availableBanks} />);
    expect(screen.getByText("Complimentary access")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your current access" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage billing" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View your access" })).toHaveAttribute("href", "/account/subscription");
    expect(screen.queryByText(/your existing rate stays unchanged/i)).not.toBeInTheDocument();
  });

  it("prices a separately selected two-bank add-on inside Build Your Plan without relabeling existing access", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    const builder = container.querySelector("details.pricing-additional-offers [data-plan-tone=builder]") as HTMLElement;
    fireEvent.click(within(builder).getByRole("checkbox", { name: "IB Math AA HL" }));
    fireEvent.click(within(builder).getByRole("checkbox", { name: "IB Math AI HL" }));
    expect(within(builder).getByText("$10")).toBeInTheDocument();
    expect(within(builder).queryByText(/New plan: billed/)).not.toBeInTheDocument();
    expect(within(builder).queryByRole("button", { name: "Add 2 banks" })).not.toBeInTheDocument();
    fireEvent.click(within(builder).getByRole("checkbox", { name: /existing subscriptions keep renewing/i }));
    expect(within(builder).getByRole("button", { name: "Add 2 banks" })).toBeInTheDocument();
    expect(within(builder).getByText(/no credit for banks you already own/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "One Bank" }).closest("article")).toHaveAttribute("data-current-plan", "true");
  });

  it("requires explicit acknowledgment before offering a second All Access subscription", () => {
    render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    const card = screen.getByRole("heading", { name: "All Access" }).closest("article")!;
    expect(within(card).queryByRole("button", { name: /Add All Access subscription/i })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole("checkbox", { name: /existing subscriptions keep renewing/i }));
    expect(within(card).getByRole("button", { name: /Add All Access subscription/i })).toBeInTheDocument();
  });

  it("keeps the no-purchase state for complimentary All Access without extra cards", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess complimentaryAccess currentPlanProductIds={["bundle_all"]} ownedBankIds={availableBanks.map((bank) => bank.slug)} availableBanks={availableBanks} />);
    expect(container.querySelector(".pricing-additional-offers")).toBeNull();
    expect(container.querySelectorAll(".pricing-option input, .pricing-option button, .pricing-option a")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "View your access" })).toHaveAttribute("href", "/account/subscription");
  });

  it("keeps local preview entirely read-only even after choosing an add-on", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent previewOnly currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    expect(screen.getByText(/local preview.*no account or checkout/i)).toBeInTheDocument();
    const picker = container.querySelector("details.pricing-additional-offers .pricing-option") as HTMLElement;
    fireEvent.click(within(picker).getByRole("radio", { name: "IB Math AA HL" }));
    expect(within(picker).getByRole("button", { name: /Unlock IB Math AA HL/i })).toBeDisabled();
    expect(within(picker).getByText(/Preview only.*checkout is disabled/i)).toBeInTheDocument();
    expect(within(picker).queryByRole("link", { name: /Unlock/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage billing" })).not.toBeInTheDocument();
    const builder = container.querySelector("details.pricing-additional-offers [data-plan-tone=builder]") as HTMLElement;
    fireEvent.click(within(builder).getByRole("checkbox", { name: "IB Math AA HL" }));
    fireEvent.click(within(builder).getByRole("checkbox", { name: "IB Math AI HL" }));
    expect(within(builder).getByRole("button", { name: /Add 2 banks/i })).toBeDisabled();
    const all = container.querySelector("details.pricing-additional-offers [data-plan-tone=premium]") as HTMLElement;
    expect(within(all).getByRole("button", { name: /Add All Access subscription/i })).toBeDisabled();
  });

  it("lets paid members buy only unowned banks as separately priced subscriptions", () => {
    render(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanNames={["One Bank"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    expect(screen.queryByRole("heading", { name: "Add another bank" })).not.toBeInTheDocument();
    const picker = screen.getByRole("heading", { name: "One Bank" }).closest("article")!;
    expect(within(picker).queryByLabelText(/Mathematics AA SL/i)).not.toBeInTheDocument();
    const choice = within(picker).getAllByRole("radio")[0];
    fireEvent.click(choice);
    expect(within(picker).getByRole("button", { name: /Unlock/ })).toBeInTheDocument();
    expect(within(picker).queryByRole("button", { name: /all banks/i })).not.toBeInTheDocument();
  });

  it("offers IB Economics only once its production asset and sale gates are enabled", () => {
    const enabled = { NODE_ENV: "production", PASTPAPERPREP_ENABLE_IB_ECONOMICS_PRODUCTION: "true", PASTPAPERPREP_IB_ECONOMICS_ASSETS_VERIFIED: "true" };
    const banks = getCatalogBillingBanks(enabled).map(catalogBankToRuntimeBank);
    expect(banks.some((bank) => bank.slug === "ib-economics-hl")).toBe(true);
    render(<PricingContent authenticated hasPaidAccess addOnIntent ownedBankIds={["ib-sl"]} availableBanks={banks} />);
    const picker = screen.getByRole("heading", { name: "One Bank" }).closest("article")!;
    expect(within(picker).getByLabelText(/Economics HL/i)).toBeInTheDocument();
    expect(within(picker).getByLabelText(/Economics SL/i)).toBeInTheDocument();
  });

  it("does not offer an add-on when every billable bank is already included", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess addOnIntent ownedBankIds={availableBanks.map((bank) => bank.slug)} availableBanks={availableBanks} />);
    expect(container.querySelector("details.pricing-additional-offers")).toBeNull();
    expect(container.querySelectorAll(".pricing-option")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /Unlock/ })).not.toBeInTheDocument();
  });

  it("shows three distinct plans without silently choosing any bank", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    const cards = container.querySelectorAll(".pricing-option");

    expect(screen.getByRole("heading", { name: "One Bank" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Build Your Plan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "All Access" })).toBeInTheDocument();
    expect(within(cards[0] as HTMLElement).getByText("$6")).toBeInTheDocument();
    expect(within(cards[1] as HTMLElement).getByText("$10")).toBeInTheDocument();
    expect(within(cards[2] as HTMLElement).getByText("$25")).toBeInTheDocument();
    expect(cards[0]).toHaveAttribute("data-plan-tone", "starter");
    expect(cards[1]).toHaveAttribute("data-plan-tone", "builder");
    expect(cards[2]).toHaveAttribute("data-plan-tone", "premium");
    expect(container.querySelectorAll(".plan-icon[aria-hidden=\"true\"]")).toHaveLength(3);
    expect(container.querySelectorAll(".plan-feature-list, .plan-description, .plan-assurance")).toHaveLength(0);
    expect(container.querySelectorAll(".pricing-option .pricing-plan-engraving")).toHaveLength(3);
    expect(container.querySelectorAll(".plan-label")).toHaveLength(1);
    expect(within(cards[1] as HTMLElement).getByText("2 to 5 banks")).toBeInTheDocument();

    expect(within(cards[0] as HTMLElement).queryByRole("link", { name: "Choose One Bank" })).not.toBeInTheDocument();
    expect(within(cards[1] as HTMLElement).queryByRole("link", { name: /Continue with/ })).not.toBeInTheDocument();
    expect(within(cards[2] as HTMLElement).getByRole("link", { name: "Unlock all banks" })).toBeInTheDocument();
    expect(within(cards[0] as HTMLElement).getByRole("button", { name: "Pick a bank" })).toHaveClass("plan-pick-prompt");
    expect(within(cards[1] as HTMLElement).getByRole("button", { name: "Pick 2+ banks" })).toHaveClass("plan-pick-prompt");
    expect(screen.queryByText(/Billed monthly|to continue\./)).not.toBeInTheDocument();
    expect(screen.getByText("Most popular")).toBeInTheDocument();
    expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0);
    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    expect(screen.getAllByRole("checkbox")).toHaveLength(availableBanks.length);
    expect(screen.getAllByText("Prices in US dollars · Secure checkout · Cancel any time")).toHaveLength(1);
    expect(screen.getByText(/Existing subscribers remain grandfathered at their current price and access\./)).toBeInTheDocument();
  });

  it("updates the builder total only after the two-bank minimum is met", () => {
    render(<PricingContent authenticated={true} hasPaidAccess={false} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article");
    expect(builder).not.toBeNull();
    const checkboxes = within(builder!).getAllByRole("checkbox");
    expect(within(builder!).getByText("None selected")).toBeInTheDocument();
    expect(within(builder!).queryByRole("button", { name: /Continue with/ })).not.toBeInTheDocument();

    fireEvent.click(checkboxes[0]);

    expect(within(builder!).getByText("1 selected")).toBeInTheDocument();
    expect(within(builder!).getByRole("button", { name: "Pick 1 more bank" })).toHaveClass("plan-pick-prompt");
    expect(within(builder!).queryByRole("button", { name: /Continue with/ })).not.toBeInTheDocument();

    fireEvent.click(checkboxes[1]);

    expect(within(builder!).getByText("2 selected")).toBeInTheDocument();
    expect(within(builder!).getByRole("button", { name: "Continue with 2 banks" })).toBeInTheDocument();
    expect(builder!.querySelector(".plan-price strong")).toHaveTextContent("$10");
  });

  it("updates the builder checkout CTA after two explicit selections", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const checkboxes = within(builder).getAllByRole("checkbox");

    expect(within(builder).queryByRole("link", { name: /Continue with/ })).not.toBeInTheDocument();
    fireEvent.click(checkboxes[0]);
    expect(within(builder).queryByRole("link", { name: /Continue with/ })).not.toBeInTheDocument();
    fireEvent.click(checkboxes[1]);
    expect(within(builder).getByRole("link", { name: "Continue with 2 banks" })).toBeInTheDocument();
  });

  it("keeps the builder headline at its true minimum until two banks are selected", () => {
    render(<PricingContent authenticated={true} hasPaidAccess={false} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const headlinePrice = () => builder.querySelector(".plan-price strong")?.textContent;
    const checkboxes = within(builder).getAllByRole("checkbox");

    expect(headlinePrice()).toBe("$10");
    fireEvent.click(checkboxes[0]);
    expect(headlinePrice()).toBe("$10");
    fireEvent.click(checkboxes[1]);
    expect(headlinePrice()).toBe("$10");
    fireEvent.click(checkboxes[2]);
    expect(headlinePrice()).toBe("$14");
    fireEvent.click(checkboxes[3]);
    expect(headlinePrice()).toBe("$18");
    fireEvent.click(checkboxes[4]);
    expect(headlinePrice()).toBe("$22");
  });

  it("shows exact annual effective monthly headline prices for the selected bundle", () => {
    render(<PricingContent authenticated={true} hasPaidAccess={false} initialInterval="annual" />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const headlinePrice = () => builder.querySelector(".plan-price strong")?.textContent;
    const checkboxes = within(builder).getAllByRole("checkbox");

    expect(headlinePrice()).toBe("$7");
    checkboxes.slice(0, 5).forEach((checkbox) => fireEvent.click(checkbox));
    expect(headlinePrice()).toBe("$16");
  });

  it("shows the two-bank starting price with just the billing line while the builder selection is empty", () => {
    render(<PricingContent authenticated={true} hasPaidAccess={false} initialBankIds={[]} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;

    expect(builder.querySelector(".plan-price strong")).toHaveTextContent("$10");
    expect(builder.querySelector(".plan-price")).toHaveTextContent(/^\$10\s*\/ month$/);
    expect(within(builder).queryByText("Billed monthly")).not.toBeInTheDocument();
    expect(within(builder).queryByText(/two-bank minimum|for 2|for two/i)).not.toBeInTheDocument();
  });

  it("puts every bank behind one board tab each, every board one tap away", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;

    expect(within(builder).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["IGCSE", "IB"]);
    expect(builder.querySelectorAll(".bank-board-panel")).toHaveLength(2);
    expect(within(builder).queryByText(/other boards/i)).not.toBeInTheDocument();
    expect(builder.querySelectorAll("[data-bank-id]")).toHaveLength(availableBanks.length);
    expect(container.querySelectorAll("[data-pricing-bank]")).toHaveLength(availableBanks.length);
  });

  it("keeps IB Computer Science in the IB tab after the sciences once its banks are live", () => {
    const computerScience = BANK_CATALOG.filter((bank) => bank.slug.startsWith("ib-computer-science-")).map(catalogBankToRuntimeBank);
    expect(computerScience).toHaveLength(2);
    render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={[...availableBanks, ...computerScience]} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const ib = [...builder.querySelector('.bank-board-panel[data-board="ib"]')!.querySelectorAll("[data-bank-id]")].map((row) => row.getAttribute("data-bank-id"));

    expect(ib.slice(-2)).toEqual(["ib-computer-science-hl", "ib-computer-science-sl"]);
    expect(builder.querySelector('.bank-board-panel[data-board="igcse"] [data-bank-id^="ib-"]')).toBeNull();
  });

  it("keeps the grouped picker collapsed until the student chooses to edit it", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const disclosure = builder.querySelector(".custom-bank-disclosure") as HTMLDetailsElement;

    expect(disclosure).not.toHaveAttribute("open");
    expect(within(disclosure).getByText("Choose your banks")).toBeInTheDocument();
    expect(within(disclosure).getByText("None selected")).toBeInTheDocument();
  });

  it("shows annual starting prices and exact yearly totals after selection", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const checkboxes = within(builder).getAllByRole("checkbox");

    expect(screen.getAllByText("$4")).toHaveLength(1);
    expect(within(builder).getByText("$7")).toBeInTheDocument();
    expect(screen.getByText("$18")).toBeInTheDocument();
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    expect(within(builder).getByText(/Billed \$84 once a year\. Save 30%/)).toBeInTheDocument();
    expect(screen.getAllByText(/Billed/).map((node) => node.textContent).some((text) => text?.includes("$216 once a year"))).toBe(true);
  });

  it("keeps Build Your Plan checkout closed below two banks", () => {
    render(<PricingContent authenticated={true} hasPaidAccess={false} />);
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;
    const checkbox = within(builder).getAllByRole("checkbox")[0];

    expect(within(builder).getByRole("button", { name: "Pick 2+ banks" })).toHaveClass("plan-pick-prompt");
    expect(within(builder).queryByRole("button", { name: /continue with/i })).not.toBeInTheDocument();

    fireEvent.click(checkbox);

    expect(within(builder).getByRole("button", { name: "Pick 1 more bank" })).toHaveClass("plan-pick-prompt");
    expect(within(builder).queryByRole("button", { name: /continue with/i })).not.toBeInTheDocument();
  });

  it("keeps the popular plan first on mobile and all three cards in one grid", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    expect(container.querySelector(".pricing-decision-grid")).not.toBeNull();
    expect(container.querySelectorAll(".pricing-decision-grid > .pricing-option")).toHaveLength(3);
    expect(container.querySelector(".pricing-option-popular")).toHaveAttribute("data-mobile-order", "first");
  });

  it("places concise product coverage below the pricing cards without repeating the free-years message", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    const plans = container.querySelector(".pricing-decision-grid") as HTMLElement;
    const proof = container.querySelector(".pricing-product-proof") as HTMLElement;

    expect(proof).not.toBeNull();
    expect(plans.compareDocumentPosition(proof) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(proof).getByText(/questions/)).toBeInTheDocument();
    expect(within(proof).getByText(/papers/)).toBeInTheDocument();
    expect(within(proof).getByText(/available banks/)).toBeInTheDocument();
    expect(within(proof).queryByText(/older exam years/i)).not.toBeInTheDocument();
  });

  it("offers checkout continuations only after explicit valid bank choices", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} />);
    const oneBank = screen.getByRole("heading", { name: "One Bank" }).closest("article") as HTMLElement;
    const builder = screen.getByRole("heading", { name: "Build Your Plan" }).closest("article") as HTMLElement;

    expect(within(oneBank).queryByRole("link", { name: "Choose One Bank" })).not.toBeInTheDocument();
    expect(within(builder).queryByRole("link", { name: /Continue with/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Unlock all banks" })).toBeInTheDocument();

    fireEvent.click(within(oneBank).getByRole("radio", { name: "IB Math AI HL" }));
    expect(within(oneBank).getByRole("link", { name: "Unlock IB Math AI HL" })).toBeInTheDocument();

    const checkboxes = within(builder).getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);
    expect(within(builder).getByRole("link", { name: "Continue with 2 banks" })).toBeInTheDocument();
  });

  it("restores a visitor's selected bank after sign-in", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialInterval="annual" initialProductId="bank_ib_ai_hl" />);
    expect(screen.getByRole("radio", { name: "IB Math AI HL" })).toBeChecked();
    expect(screen.getByRole("button", { name: /annual.*save up to 33%/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(/2 months free/i)).not.toBeInTheDocument();
  });

  it("keeps One Bank to exactly one selected canonical bank", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} initialBankIds={["ib-sl", "igcse"]} />);
    const oneBank = screen.getByRole("heading", { name: "One Bank" }).closest("article");
    expect(within(oneBank!).getAllByRole("radio", { checked: true })).toHaveLength(1);
    expect(within(oneBank!).getByRole("radio", { name: "IB Math AA SL" })).toBeChecked();
  });

  it("offers referral credits beneath free practice, before bank comparison, only on public pricing", () => {
    const { container, rerender } = render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
    const note = container.querySelector(".pricing-referral-note") as HTMLElement;
    const free = container.querySelector(".pricing-free-strip") as HTMLElement;
    const catalog = container.querySelector(".pricing-bank-catalog") as HTMLElement;
    expect(note).not.toBeNull();
    expect(free.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(note).getByRole("link", { name: "See referral rewards" })).toHaveAttribute("href", "/login?next=/account/referrals");
    expect(within(note).getByText("Refer friends. Get plan credit.")).toBeInTheDocument();
    expect(within(note).getByText("Eligible referrals can earn a month of credit toward a paid plan after review.")).toBeInTheDocument();
    expect(note.querySelector("a")?.classList.contains("button")).toBe(true);
    expect(container.querySelector(".pricing-includes-compact")).toBeNull();
    rerender(<PricingContent authenticated hasPaidAccess={false} availableBanks={availableBanks} />);
    expect(container.querySelectorAll(".pricing-referral-note")).toHaveLength(1);
    expect(within(container.querySelector(".pricing-referral-note") as HTMLElement).getByRole("link", { name: "See referral rewards" })).toHaveAttribute("href", "/account/referrals");
    rerender(<PricingContent authenticated hasPaidAccess addOnIntent currentPlanProductIds={["bank_ib_sl"]} ownedBankIds={["ib-sl"]} availableBanks={availableBanks} />);
    expect(container.querySelector(".pricing-referral-note")).toBeNull();
  });

  it("switches between the three subscription cards and the three exam pass cards", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    try {
      const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
      expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
      fireEvent.click(screen.getByRole("button", { name: "Exam pass" }));
      expect(screen.getByRole("button", { name: "Exam pass" })).toHaveAttribute("aria-pressed", "true");
      expect(container.querySelector(".pricing-page")).toHaveClass("pricing-page-pass");
      const pass = screen.getByRole("region", { name: "Exam pass" });
      expect(within(pass).getByRole("button", { name: "May/June 2027" })).toHaveAttribute("aria-pressed", "true");
      expect(pass.querySelectorAll(".exam-pass-grid > article")).toHaveLength(3);
      expect(within(pass).getByText("$22")).toBeInTheDocument();
      // The subscription grid, its "cancel any time" line and the phone bar are gone; one toggle stays.
      expect(container.querySelectorAll(".pricing-decision-grid:not(.exam-pass-grid)")).toHaveLength(0);
      expect(screen.queryByText(/Cancel any time$/)).toBeNull();
      expect(container.querySelectorAll(".billing-toggle")).toHaveLength(1);
      expect(container.querySelector(".billing-toggle")?.parentElement).toHaveClass("pricing-toggle-sticky");
      expect(screen.queryByText(/\$299/)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
      expect(screen.queryByRole("region", { name: "Exam pass" })).toBeNull();
      expect(container.querySelectorAll(".pricing-decision-grid > article")).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the picked banks when switching between Monthly, Annual and Exam pass", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    try {
      const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
      const cardFor = (mode: string) => container.querySelector(`[data-plan-mode=${mode}]`) as HTMLElement;
      const checked = (mode: string) => within(cardFor(mode)).getAllByRole(mode === "single" ? "radio" : "checkbox", { checked: true }).map((input) => input.getAttribute("aria-label") ?? (input as HTMLInputElement).labels?.[0]?.textContent);
      fireEvent.click(within(cardFor("single")).getAllByRole("radio")[2]);
      const builderBoxes = within(cardFor("builder")).getAllByRole("checkbox");
      fireEvent.click(builderBoxes[0]);
      fireEvent.click(builderBoxes[1]);
      const single = checked("single");
      const builder = checked("builder");
      expect(single).toHaveLength(1);
      expect(builder).toHaveLength(2);

      fireEvent.click(screen.getByRole("button", { name: "Exam pass" }));
      expect(checked("single")).toEqual(single);
      expect(checked("builder")).toEqual(builder);
      fireEvent.click(within(cardFor("builder")).getAllByRole("checkbox")[2]);
      const passBuilder = checked("builder");
      expect(passBuilder).toHaveLength(3);

      fireEvent.click(screen.getByRole("button", { name: /annual/i }));
      expect(checked("single")).toEqual(single);
      expect(checked("builder")).toEqual(passBuilder);
      expect(within(cardFor("builder")).getByRole("link", { name: "Continue with 3 banks" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
      expect(checked("builder")).toEqual(passBuilder);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the shared headline and toggle in one stable sticky parent across all modes", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
    const intro = container.querySelector(".pricing-recurring-intro")!;
    const toggle = container.querySelector(".billing-toggle")!;
    const stickyParent = container.querySelector(".pricing-toggle-sticky")!;
    expect(intro.nextElementSibling).toBe(stickyParent);
    expect(stickyParent.querySelector(".billing-toggle")).toBe(toggle);
    expect(stickyParent.parentElement).toBe(container.querySelector(".pricing-page"));
    expect(screen.getByRole("heading", { name: "Invest in your future." })).toBeInTheDocument();
    const art = [...container.querySelectorAll<HTMLImageElement>(".pricing-plan-engraving")];
    expect(art.map((image) => image.getAttribute("src"))).toEqual([
      "/artwork/pricing-one-bank-engraving.svg",
      "/artwork/pricing-builder-corridor.svg",
      "/artwork/pricing-all-access-city.svg",
    ]);
    expect(container.querySelectorAll(".pricing-option-popular .pricing-badge")).toHaveLength(1);
    const passButton = screen.getByRole("button", { name: "Exam pass" });
    passButton.focus();
    fireEvent.click(passButton);
    expect(screen.getByRole("heading", { name: "Invest in your future." })).toBeInTheDocument();
    // The pass cards carry the same card artwork.
    expect(container.querySelectorAll(".pricing-plan-engraving")).toHaveLength(3);
    expect(container.querySelector(".billing-toggle")).toBe(toggle);
    expect(document.activeElement).toBe(passButton);
    fireEvent.click(screen.getByRole("button", { name: /^Annual/ }));
    expect(container.querySelector(".billing-toggle")).toBe(toggle);
  });

  it("keeps pass checkout disabled in previews", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    try {
      render(<PricingContent authenticated={false} hasPaidAccess={false} previewOnly availableBanks={availableBanks} />);
      fireEvent.click(screen.getByRole("button", { name: "Exam pass" }));
      expect(screen.getByRole("button", { name: "Get All Access pass" })).toBeDisabled();
      expect(screen.getAllByText(/preview only.*checkout is disabled/i).length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows a pass holder their pass instead of a plan editor, and sells them no subscription", () => {
    const { container } = render(<PricingContent authenticated hasPaidAccess currentPlanProductIds={["exam_pass_banks"]} ownedBankIds={["ib-sl"]} examPassUntil="2027-06-30T23:59:59.000Z" availableBanks={availableBanks} />);
    expect(screen.getByText("Exam pass", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/Paid once, no renewals\. Access until 30 June 2027\./)).toBeInTheDocument();
    expect(container.querySelector("#change-plan")).toBeNull();
    expect(container.querySelectorAll(".pricing-decision-grid .billing-actions button:not([disabled]), .pricing-decision-grid a.button")).toHaveLength(0);
  });

  it("keeps free access compact and switches the coverage comparison by qualification", () => {
    const { container } = render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
    expect(container.querySelector(".pricing-free-strip")).not.toBeNull();

    const cambridgeTab = screen.getByRole("tab", { name: "Cambridge IGCSE" });
    const ibTab = screen.getByRole("tab", { name: "IB Diploma" });
    expect(cambridgeTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("table", { name: "Question bank coverage" })).toBeVisible();
    expect(within(screen.getByRole("table", { name: "Question bank coverage" })).getAllByRole("row")).toHaveLength(cambridgeBankCount + 1);

    fireEvent.click(ibTab);
    expect(ibTab).toHaveAttribute("aria-selected", "true");
    expect(cambridgeTab).toHaveAttribute("aria-selected", "false");
    expect(within(screen.getByRole("table", { name: "Question bank coverage" })).getAllByRole("row")).toHaveLength(ibBankCount + 1);
    expect(container.querySelectorAll("[data-pricing-bank]")).toHaveLength(availableBanks.length);
  });

  it("answers the common questions for people choosing a plan, and not for subscribers", () => {
    const { unmount } = render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
    const faq = screen.getByRole("region", { name: "Common questions" });
    expect(within(faq).getByText("What's free?")).toBeInTheDocument();
    expect(within(faq).getByText(`Free exam years in ${freeTierScope(availableBanks)}, with answers. No card needed.`)).toBeInTheDocument();
    expect(within(faq).getByText("Yes, any time from your account. Access continues through the paid billing period.")).toBeInTheDocument();
    expect(within(faq).getByText(/Annual saves up to \d+%\. You can switch later\./)).toBeInTheDocument();
    unmount();
    render(<PricingContent authenticated hasPaidAccess complimentaryAccess availableBanks={availableBanks} />);
    expect(screen.queryByRole("region", { name: "Common questions" })).not.toBeInTheDocument();
  });

  it("describes the free tier as free exam years, scoped by the access policy", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
    expect(screen.getByText(`Practise the free exam years in ${freeTierScope(availableBanks)}.`)).toBeInTheDocument();
    expect(screen.queryByText(/older exam years/i)).not.toBeInTheDocument();
  });

  it("keeps only the annual billing line, which states a different amount", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} availableBanks={availableBanks} />);
    fireEvent.click(screen.getByRole("button", { name: /^Annual/ }));
    const one = screen.getByRole("heading", { name: "One Bank" }).closest("article") as HTMLElement;
    expect(within(one).getByText(/^Billed \$48 once a year/)).toBeInTheDocument();
  });
});

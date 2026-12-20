import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PricingContent } from "@/components/PricingContent";

const card = (name: string) => screen.getByRole("heading", { name }).closest("article") as HTMLElement;
const text = (root: Element | null, selector: string) => root?.querySelector(selector)?.textContent ?? null;
const headline = (name: string) => ({ was: text(card(name), ".plan-price-was"), now: text(card(name), ".plan-price strong"), tag: text(card(name), ".plan-sale-tag") });
const note = (name: string) => text(card(name), ".plan-sale-note");
const strip = () => document.querySelector(".pricing-friend-offer")?.textContent ?? null;
const both = { monthly: true, annual: true };

describe("an ambassador's friend on the pricing page", () => {
  it("shows the invite and half-price first month on monthly plans", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} friendDiscount={both} />);
    expect(strip()).toBe("Friend invite: 50% off your first month or 20% off your first year, applied at checkout.");
    expect(headline("One Bank")).toEqual({ was: "$6", now: "$3", tag: "50% off" });
    expect(note("One Bank")).toBe("$3 for your first month then $6/mo");
    expect(headline("All Access")).toEqual({ was: "$25", now: "$12.50", tag: "50% off" });
    expect(note("Build Your Plan")).toMatch(/^From /);
  });

  it("shows 20% off the first year on annual plans", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} friendDiscount={both} />);
    fireEvent.click(screen.getByRole("button", { name: /^Annual/ }));
    expect(headline("One Bank")).toEqual({ was: "$4", now: "$3.20", tag: "20% off" });
    expect(note("One Bank")).toBe("$38.40 for your first year then $48/yr");
  });

  it("only discounts the configured interval", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} friendDiscount={{ monthly: true, annual: false }} />);
    expect(strip()).toBe("Friend invite: 50% off your first month, applied at checkout.");
    fireEvent.click(screen.getByRole("button", { name: /^Annual/ }));
    expect(headline("One Bank").tag).toBeNull();
  });

  it("shows nothing to subscribers or without an invite", () => {
    const { unmount } = render(<PricingContent authenticated hasPaidAccess={false} />);
    expect(strip()).toBeNull();
    expect(headline("One Bank").tag).toBeNull();
    unmount();
    render(<PricingContent authenticated hasPaidAccess currentPlanProductIds={["bank_ib_physics_sl"]} ownedBankIds={[]} friendDiscount={both} />);
    expect(strip()).toBeNull();
  });

  it("gives the phone checkout bar the same friend price as the card", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} friendDiscount={both} />);
    fireEvent.click(screen.getByRole("button", { name: /^Annual/ }));
    within(card("Build Your Plan")).getAllByRole("checkbox").slice(0, 2).forEach((box) => fireEvent.click(box));
    expect(headline("Build Your Plan")).toEqual({ was: "$7", now: "$5.60", tag: "20% off" });
    const bar = document.querySelector(".mobile-plan-bar") as HTMLElement;
    expect(text(bar, "strong")).toBe("$5.60/mo");
    expect(text(bar, ".mobile-plan-bar-terms")).toBe("$67.20 today, then $84/yr");
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(text(document.querySelector(".mobile-plan-bar"), ".mobile-plan-bar-terms")).toBe("First month, then $10/mo");
  });

  it("hides the invite line on the exam pass, which the discount doesn't cover", () => {
    render(<PricingContent authenticated={false} hasPaidAccess={false} friendDiscount={both} />);
    expect(strip()).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Exam pass" }));
    expect(strip()).toBeNull();
  });
});

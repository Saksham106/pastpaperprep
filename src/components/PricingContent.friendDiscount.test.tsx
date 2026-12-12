import { fireEvent, render, screen } from "@testing-library/react";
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
});

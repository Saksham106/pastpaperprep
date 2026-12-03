import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let pathname = "/account";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { AccountSettingsNav } from "@/components/AccountSettingsNav";

describe("AccountSettingsNav", () => {
  it("can show the current hub in a clearly labelled local preview", () => {
    pathname = "/dev-account-preview";
    render(<AccountSettingsNav activePath="/account/billing"/>);
    expect(screen.getByRole("link",{name:"Billing"})).toHaveAttribute("aria-current","page");
  });
  it("puts Progress first, then plan, billing, referrals and settings, and marks the current page", () => {
    pathname = "/account/referrals";
    render(<AccountSettingsNav />);
    const nav = screen.getByRole("navigation", { name: /account settings/i });
    expect(nav.querySelectorAll("a")).toHaveLength(5);
    expect([...nav.querySelectorAll("a")].map((link) => link.textContent)).toEqual(["Progress", "Plan & credits", "Billing", "Referrals", "Settings"]);
    expect(screen.getByRole("link", { name: "Progress" })).toHaveAttribute("href", "/progress");
    expect(screen.getByRole("link", { name: "Plan & credits" })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("link", { name: "Billing" })).toHaveAttribute("href", "/account/billing");
    expect(screen.getByRole("link", { name: "Referrals" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/account/security");
  });

  it("keeps Settings active while changing a password, and Billing on the old subscription route", () => {
    pathname = "/account/password";
    const { unmount } = render(<AccountSettingsNav />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    unmount();
    pathname = "/account/subscription";
    render(<AccountSettingsNav />);
    expect(screen.getByRole("link", { name: "Billing" })).toHaveAttribute("aria-current", "page");
  });

  it("shows the signed-in email at the top when given one", () => {
    pathname = "/progress";
    render(<AccountSettingsNav email="student@example.com" />);
    expect(screen.getByText("student@example.com")).toBeInTheDocument();
  });
});

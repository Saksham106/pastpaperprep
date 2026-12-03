import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AccountPlanOverview } from "@/components/AccountPlanOverview";

describe("AccountPlanOverview", () => {
  it("sends accounts without bank access to plans without inventing a subscription", () => {
    render(<AccountPlanOverview hasBankAccess={false} />);
    expect(screen.getByRole("link", { name: /see plans/i })).toHaveAttribute("href", "/pricing");
    expect(screen.getByText("Free account")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /manage billing/i })).not.toBeInTheDocument();
  });

  it("calls complimentary or paid entitlements bank access, not automatically a paid plan", () => {
    render(<AccountPlanOverview hasBankAccess />);
    expect(screen.getByText("Bank access")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /plan details/i })).toHaveAttribute("href", "/account/subscription");
    expect(screen.queryByText(/paid plan/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/paid access is active/i)).not.toBeInTheDocument();
  });
});

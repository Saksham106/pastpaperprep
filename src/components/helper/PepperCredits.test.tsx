import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: vi.fn(), browserGuestAnalyticsId: () => undefined }));

import { OutOfCredits } from "@/components/helper/PepperCredits";
import type { HelperCredits } from "@/lib/helper/credits";

const week = (planLeft: number, packLeft = 0): HelperCredits => ({ tier: "free", weekly: 300, planLeft, packLeft, resetsAt: "2026-11-30T00:00:00.000Z" });

describe("Pepper credits in the chat", () => {
  it("links out-of-credit students to packs, and free accounts to plans", () => {
    render(<OutOfCredits credits={week(0)} surface="question" />);
    expect(screen.getByRole("link", { name: "Get more credits" })).toHaveAttribute("href", "/account#pepper-credits");
    expect(screen.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/pricing");
  });
});

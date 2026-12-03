import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: "u1", email: "s@example.com" } } }) } }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/components/AccountSettingsNav", () => ({ AccountSettingsNav: () => <nav>Account nav</nav> }));
vi.mock("@/components/PaymentFailedNotice", () => ({ PaymentFailedNotice: ({ placement }: { placement: string }) => <aside data-placement={placement}>Payment notice</aside> }));

import ProgressLayout from "@/app/progress/layout";

describe("/progress layout", () => {
  it("shows the failed-renewal notice, like every account page", async () => {
    render(await ProgressLayout({ children: <p>Progress</p> }));
    expect(screen.getByText("Payment notice")).toHaveAttribute("data-placement", "account");
    expect(screen.getByText("Progress")).toBeInTheDocument();
  });
});

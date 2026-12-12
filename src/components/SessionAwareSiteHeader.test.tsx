import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { loadBrowserSupabase } = vi.hoisted(() => ({ loadBrowserSupabase: vi.fn() }));
vi.mock("@/lib/supabase/browser-lazy", () => ({ loadBrowserSupabase }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }) }));

import { SessionAwareSiteHeader } from "@/components/SessionAwareSiteHeader";

describe("SessionAwareSiteHeader", () => {
  afterEach(() => { document.cookie = "sb-test-auth-token=; Max-Age=0; path=/"; vi.clearAllMocks(); });

  it("shows the signed-in links from the session cookie while the auth client is still loading", () => {
    document.cookie = "sb-test-auth-token=x; path=/";
    loadBrowserSupabase.mockReturnValue(new Promise(() => {}));
    render(<SessionAwareSiteHeader />);
    expect(screen.getByRole("link", { name: "My account" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
  });

  it("keeps Log in without a session cookie, and follows the auth client when it answers", async () => {
    let answer!: (value: unknown) => void;
    const session = new Promise((resolve) => { answer = resolve; });
    loadBrowserSupabase.mockResolvedValue({ auth: { getSession: () => session, onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }) } });
    render(<SessionAwareSiteHeader />);
    expect(screen.getByRole("link", { name: "Log in" })).toBeInTheDocument();
    await act(async () => { answer({ data: { session: { user: { id: "u" } } } }); await session; });
    expect(await screen.findByRole("link", { name: "My account" })).toBeInTheDocument();
  });
});

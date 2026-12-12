import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const usePathname = vi.fn(() => "/banks/igcse");
vi.mock("next/navigation", () => ({ usePathname: () => usePathname() }));
vi.mock("@/app/auth/actions", () => ({ signOut: vi.fn() }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));
const track = vi.fn();
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: (...args: unknown[]) => track(...args), browserAccountId: () => "11111111-1111-4111-8111-111111111111" }));

import { SiteFrame } from "@/components/shell/SiteFrame";
import { resetShellStateForTests } from "@/components/shell/shell-state";

const state = { subjects: [{ slug: "igcse", name: "Mathematics 0580", tone: "math" }, { slug: "ib-chemistry-hl", name: "Chemistry HL", tone: "chemistry" }], plan: "free", offer: "upgrade", name: "Maya" };

beforeEach(() => {
  usePathname.mockReturnValue("/banks/igcse");
  resetShellStateForTests();
  window.sessionStorage.clear();
  window.localStorage.clear();
  delete document.documentElement.dataset.session;
  delete document.documentElement.dataset.sidebar;
  track.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(state), { status: 200 })));
  window.matchMedia = vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as unknown as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});
afterEach(() => vi.unstubAllGlobals());

const page = <SiteFrame pastPapers notes paperBoards={[]}><main id="main-content">Page</main></SiteFrame>;

describe("SiteFrame", () => {
  it("adds no shell markup for guests, so crawlers see the public page", () => {
    const { container } = render(page);
    expect(container.querySelector(".app-sidebar, .app-tabbar, .app-topbar, .app-skip-link")).toBeNull();
    expect(container.firstElementChild).toHaveAttribute("data-app", "");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("marks only app pages, and workspace pages separately", () => {
    usePathname.mockReturnValue("/pricing");
    const { container, rerender } = render(page);
    expect(container.firstElementChild).not.toHaveAttribute("data-app");
    usePathname.mockReturnValue("/dashboard");
    // A new element: React skips re-rendering an identical one.
    rerender(<SiteFrame><main>Page</main></SiteFrame>);
    expect(container.firstElementChild).toHaveAttribute("data-app", "");
    expect(container.firstElementChild).not.toHaveAttribute("data-workspace");
  });

  it("shows the sidebar to a signed-in student with their subjects, the current one marked", async () => {
    document.documentElement.dataset.session = "1";
    render(page);
    const nav = screen.getByRole("navigation", { name: "App" });
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(within(nav).getByRole("link", { name: "Topic practice" })).toHaveAttribute("href", "/practice");
    expect(within(nav).getByRole("link", { name: "Past papers" })).toHaveAttribute("href", "/past-papers");
    expect(within(nav).getByRole("link", { name: "Notes" })).toHaveAttribute("href", "/revision-notes");
    const subject = await within(nav).findByRole("link", { name: "Mathematics 0580" });
    expect(subject).toHaveAttribute("aria-current", "page");
    // The bank is marked through its subject, so Practice isn't marked as well.
    expect(within(nav).getByRole("link", { name: "Topic practice" })).not.toHaveAttribute("aria-current");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("link", { name: /^Upgrade/ })[0]).toHaveAttribute("href", "/pricing?from=sidebar");
  });

  it("shows Ambassador under Yours only to accepted ambassadors", async () => {
    document.documentElement.dataset.session = "1";
    usePathname.mockReturnValue("/ambassador/hub");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...state, ambassador: true }), { status: 200 })));
    const { unmount } = render(page);
    const nav = screen.getByRole("navigation", { name: "App" });
    const item = await within(nav).findByRole("link", { name: "Ambassador" });
    expect(item).toHaveAttribute("href", "/ambassador/hub");
    expect(item).toHaveAttribute("aria-current", "page");
    unmount();

    resetShellStateForTests();
    window.sessionStorage.clear();
    usePathname.mockReturnValue("/dashboard");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(state), { status: 200 })));
    render(page);
    const plain = screen.getByRole("navigation", { name: "App" });
    await within(plain).findByRole("link", { name: "Mathematics 0580" });
    expect(within(plain).queryByRole("link", { name: "Ambassador" })).toBeNull();
  });

  it("starts as the rail on a bank page and remembers the student's choice", () => {
    document.documentElement.dataset.session = "1";
    const { container } = render(page);
    expect(container.querySelector(".app-sidebar")).toHaveAttribute("data-rail", "");
    const toggle = screen.getByRole("button", { name: "Sidebar" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    act(() => { fireEvent.click(toggle); });
    expect(document.documentElement.dataset.sidebar).toBe("full");
    expect(window.localStorage.getItem("ppp-sidebar")).toBe("full");
  });

  it("names rail icons on hover and focus, hidden from screen readers (each link keeps its own label)", () => {
    document.documentElement.dataset.session = "1";
    const { container } = render(page);
    const practice = within(screen.getByRole("navigation", { name: "App" })).getByRole("link", { name: "Topic practice" });
    act(() => { fireEvent.pointerOver(practice); });
    const tip = container.querySelector(".app-rail-tip");
    expect(tip).toHaveTextContent("Topic practice");
    expect(tip).toHaveAttribute("aria-hidden", "true");
    act(() => { fireEvent.keyDown(practice, { key: "Escape" }); });
    expect(container.querySelector(".app-rail-tip")).toBeNull();
    act(() => { fireEvent.focus(practice); });
    expect(container.querySelector(".app-rail-tip")).toHaveTextContent("Topic practice");
    act(() => { fireEvent.pointerLeave(container.querySelector(".app-sidebar")!); });
    expect(container.querySelector(".app-rail-tip")).toBeNull();
  });

  it("toggles with ⌘\\ / Ctrl+\\, never a bare key (WCAG 2.1.4)", async () => {
    document.documentElement.dataset.session = "1";
    usePathname.mockReturnValue("/dashboard");
    render(<SiteFrame><input aria-label="Search" /></SiteFrame>);
    act(() => { fireEvent.keyDown(window, { key: "[" }); });
    act(() => { fireEvent.keyDown(window, { key: "\\" }); });
    expect(document.documentElement.dataset.sidebar).toBeUndefined();
    act(() => { fireEvent.keyDown(window, { key: "\\", ctrlKey: true }); });
    expect(document.documentElement.dataset.sidebar).toBe("rail");
    // The preference store hears the change through a MutationObserver: let it re-render first.
    await waitFor(() => expect(screen.getByRole("button", { name: "Sidebar" })).toHaveAttribute("aria-expanded", "false"));
    act(() => { fireEvent.keyDown(screen.getByLabelText("Search"), { key: "\\", metaKey: true }); });
    expect(document.documentElement.dataset.sidebar).toBe("full");
  });

  it("uses a cached answer instead of asking again", async () => {
    document.documentElement.dataset.session = "1";
    window.sessionStorage.setItem("ppp-shell:11111111-1111-4111-8111-111111111111", JSON.stringify({ at: Date.now(), state: { ...state, plan: "paid", offer: null } }));
    render(page);
    expect(await screen.findAllByRole("link", { name: "Chemistry HL" })).not.toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: /^Upgrade|Add a subject/ })).toBeNull();
  });

  it("tries again on the next page after a failed read, and reads afresh on account pages", async () => {
    document.documentElement.dataset.session = "1";
    vi.mocked(fetch).mockResolvedValueOnce(new Response("{}", { status: 503 }));
    usePathname.mockReturnValue("/dashboard");
    const { rerender } = render(<SiteFrame><main>A</main></SiteFrame>);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    usePathname.mockReturnValue("/practice");
    rerender(<SiteFrame><main>B</main></SiteFrame>);
    expect(await screen.findAllByRole("link", { name: "Chemistry HL" })).not.toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(2);
    usePathname.mockReturnValue("/account");
    rerender(<SiteFrame><main>C</main></SiteFrame>);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
  });

  it("gives phones a tab bar whose Me sheet holds the rest", () => {
    document.documentElement.dataset.session = "1";
    usePathname.mockReturnValue("/progress");
    render(page);
    const tabs = screen.getByRole("navigation", { name: "App tabs" });
    expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual(["Dashboard", "Topics", "Papers"]);
    const me = within(tabs).getByRole("button", { name: "Me" });
    expect(me).toHaveAttribute("aria-current", "page");
    fireEvent.click(me);
    expect(track).toHaveBeenCalledWith("nav_click", { surface: "tabbar", item: "me" });
  });
});

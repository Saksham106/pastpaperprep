import { act, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));
const track = vi.fn();
const seed = vi.fn();
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: (...args: unknown[]) => track(...args), browserAccountId: () => "user-1" }));
vi.mock("@/components/shell/shell-state", () => ({ seedShellState: (...args: unknown[]) => seed(...args) }));
// The strip has its own tests; here it stands in as one block.
vi.mock("@/components/DashboardAnnouncement", () => ({ DashboardAnnouncement: () => <aside aria-label="For you" />, DashboardAnnouncementWithPractice: () => <aside aria-label="For you" /> }));

import { HomeContent, type HomeSubject, type SubjectLineData } from "@/components/HomeContent";
import { BANKS, type BankSlug } from "@/lib/banks";

const subjects: HomeSubject[] = [
  { slug: "igcse" as BankSlug, name: "Mathematics 0580", tone: "math", status: "2016–2026", topicsHref: "/banks/igcse", notesHref: "/revision-notes/igcse-maths-0580" },
  { slug: "ib-chemistry-hl" as BankSlug, name: "Chemistry HL", tone: "chemistry", status: "Free: 2019–2020", topicsHref: "/banks/ib-chemistry-hl?free=1", notesHref: null },
];
const announcements = { userId: "user-1", candidates: [], boards: [], annualCheck: false };

beforeEach(() => {
  track.mockReset();
  seed.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ version: 1, subjects: [] }), { status: 200 })));
});

describe("HomeContent", () => {
  it("lists the student's subjects with their places and seeds the sidebar", () => {
    const shell = { subjects: [], plan: "paid" as const, offer: "add_subject" as const, name: "Maya" };
    render(<HomeContent subjects={subjects} shell={shell} accessibleBanks={["igcse" as BankSlug]} availableBanks={BANKS} newBanks={[]} announcements={announcements} tones={{}} />);
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "Your subjects" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByRole("link", { name: /^Practise / })).toHaveAttribute("href", "/banks/igcse");
    expect(within(rows[0]).getByRole("link", { name: /^Notes for / })).toHaveAttribute("href", "/revision-notes/igcse-maths-0580");
    expect(within(rows[1]).queryByRole("link", { name: /^Notes for / })).toBeNull();
    expect(within(rows[1]).getByText("Free: 2019–2020")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: /Topic practice/ })).toHaveAttribute("href", "/practice");
    // Never a second subject list; a plan without every subject gets the quiet add-a-subject line instead of Upgrade.
    expect(screen.queryByRole("region", { name: "Pick a subject" })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Upgrade/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Add a subject/ })).toHaveAttribute("href", "/pricing?from=dashboard");
    expect(seed).toHaveBeenCalledWith(shell);
  });

  it("swaps a practised subject's years for its last topic, and keeps free years", async () => {
    let resolve!: (lines: Record<string, SubjectLineData>) => void;
    const lines = new Promise<Record<string, SubjectLineData>>((done) => { resolve = done; });
    await act(async () => {
      render(<HomeContent subjects={subjects} shell={{ subjects: [], plan: "paid", offer: null, name: null }} accessibleBanks={["igcse" as BankSlug]} availableBanks={BANKS} newBanks={[]} announcements={announcements} tones={{}} lines={lines} />);
    });
    const rows = () => within(screen.getByRole("region", { name: "Your subjects" })).getAllByRole("listitem");
    // Years until the lines arrive.
    expect(within(rows()[0]).getByText("2016–2026")).toBeInTheDocument();
    const practise = (row: number) => within(rows()[row]).getByRole("link", { name: /^Practise/ });
    expect(practise(0)).toHaveAttribute("href", "/banks/igcse");
    await act(async () => { resolve({ igcse: { text: "Last: Algebra · today", href: "/banks/igcse?topic=Algebra" } }); });
    expect(await within(rows()[0]).findByText("Last: Algebra · today")).toBeInTheDocument();
    // Practise opens the topic the line names; a subject without a line keeps its own link.
    expect(practise(0)).toHaveAttribute("href", "/banks/igcse?topic=Algebra");
    expect(within(rows()[1]).getByText("Free: 2019–2020")).toBeInTheDocument();
    expect(practise(1)).toHaveAttribute("href", "/banks/ib-chemistry-hl?free=1");
  });

  it("sends a pass or grant without every subject to support, and All Access to Pepper credits", () => {
    const { unmount } = render(<HomeContent subjects={subjects} shell={{ subjects: [], plan: "paid", offer: "ask_subject", name: null }} accessibleBanks={[]} availableBanks={BANKS} newBanks={[]} announcements={announcements} tones={{}} />);
    expect(screen.getByText(/Email hello@pastpaperprep.com to add it/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Email us/ })).toHaveAttribute("href", "mailto:hello@pastpaperprep.com?subject=Add%20a%20subject");
    unmount();
    render(<HomeContent subjects={subjects} shell={{ subjects: [], plan: "paid", offer: "pepper_credits", name: null }} accessibleBanks={[]} availableBanks={BANKS} newBanks={[]} announcements={announcements} tones={{}} />);
    expect(screen.queryByRole("link", { name: /Add a subject|^Upgrade/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Get credits/ })).toHaveAttribute("href", "/account#pepper-credits");
  });

  it("shows no plan line when there's nothing to offer", () => {
    render(<HomeContent subjects={subjects} shell={{ subjects: [], plan: "paid", offer: null, name: null }} accessibleBanks={[]} availableBanks={BANKS} newBanks={[]} announcements={announcements} tones={{}} />);
    expect(screen.queryByRole("link", { name: /Add a subject|^Upgrade|Email us|Get credits/ })).toBeNull();
  });

  it("turns into the subject picker for a new account, with the plan line on free", () => {
    render(<HomeContent subjects={[]} shell={{ subjects: [], plan: "free", offer: "upgrade", name: null }} accessibleBanks={[]} availableBanks={BANKS} newBanks={[]} announcements={announcements} tones={{}} />);
    expect(screen.queryByRole("region", { name: "Your subjects" })).toBeNull();
    expect(screen.getByRole("region", { name: "Pick a subject" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^Upgrade/ })).toHaveLength(1);
  });
});

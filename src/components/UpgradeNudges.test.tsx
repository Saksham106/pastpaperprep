import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));

import { FeedDepthCard, FeedNotesCard, FeedPepperCard, FeedSaleCard, FeedTeaserCard, FeedTimelineCard, PracticeMilestone, useUpgradeView } from "@/components/UpgradeNudges";
import { PEPPER_OPEN_EVENT } from "@/lib/helper/site-config";
import { bankYearFacts } from "@/lib/upgrade-copy";

const facts = bankYearFacts("igcse")!;

afterEach(() => {
  track.mockClear();
  vi.restoreAllMocks();
});

describe("FeedTimelineCard", () => {
  it("shows free and paid years and links to the bank's plan", () => {
    const { container } = render(<FeedTimelineCard bank="igcse" shortName="Mathematics 0580" facts={facts} href="/pricing?product=bank_igcse" slot={1} />);
    expect(screen.getByRole("heading", { name: "Exams change. Practise the newest papers." })).toBeInTheDocument();
    expect(screen.getByText("2019–2026 papers, with every mark scheme, are on any plan.")).toBeInTheDocument();
    const chips = container.querySelectorAll(".upgrade-years li");
    expect(chips).toHaveLength(11);
    expect([...chips].filter((chip) => chip.classList.contains("is-paid")).map((chip) => chip.firstChild?.textContent)).toEqual(["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"]);
    expect(chips[0]).toHaveTextContent("2016 free");
    expect(chips[10]).toHaveTextContent("2026 on a plan");
    const link = screen.getByRole("link", { name: "Unlock Mathematics 0580 · $6/mo" });
    expect(link).toHaveAttribute("href", "/pricing?product=bank_igcse");
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith("upgrade_prompt_click", { bank: "igcse", placement: "feed_timeline" });
    expect(screen.queryByRole("button", { name: "Not now" })).not.toBeInTheDocument();
  });
});

describe("FeedTeaserCard", () => {
  it("teases the newest paid question without loading it", () => {
    const { container } = render(<FeedTeaserCard bank="igcse" question={{ year: 2026, session: "May/June", paper: 42, number: 7, marks: 6, primaryTopic: "Ratio" }} topicLabel="Ratio" href="/pricing?product=bank_igcse" slot={0} />);
    expect(container.querySelector(".question-meta")).toHaveTextContent("2026 May/June Paper 42 Question 7 6 marks");
    expect(screen.getByText("This is from the 2026 paper")).toBeInTheDocument();
    expect(screen.getByText("Practise the newest questions on Ratio, with mark schemes.")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("link", { name: "Unlock from $6/mo" })).toHaveAttribute("href", "/pricing?product=bank_igcse");
  });
});

describe("useUpgradeView", () => {
  function Probe({ tick }: { tick: number }) {
    const ref = useUpgradeView("igcse", "top_note");
    return <p ref={ref}>{tick}</p>;
  }

  it("reports a view once even when re-rendered", () => {
    const { rerender } = render(<Probe tick={1} />);
    rerender(<Probe tick={2} />);
    expect(track.mock.calls.filter(([name]) => name === "upgrade_prompt_view")).toEqual([["upgrade_prompt_view", { bank: "igcse", placement: "top_note" }]]);
  });
});

describe("PracticeMilestone", () => {
  it("celebrates ten answers and points at the newer years", () => {
    const onDismiss = vi.fn();
    render(<PracticeMilestone bank="igcse" facts={facts} href="/pricing?product=bank_igcse" onDismiss={onDismiss} />);
    expect(screen.getByText("10 practised. Nice.")).toBeInTheDocument();
    expect(screen.getByText("Keep going with 2019–2026 papers.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith("upgrade_prompt_dismiss", { bank: "igcse", placement: "practice_milestone" });
  });
});

describe("varied feed cards", () => {
  it("leads the depth card with its headline and shows free against plan counts", () => {
    render(<FeedDepthCard bank="ib-chemistry-hl" label="The mole and reacting quantities" headline="3× as many questions" free={47} paid={86} yearsLabel="2021–2026" explained shortName="Chemistry HL" href="/pricing?from=feed_depth" slot={0} />);
    expect(screen.getByRole("heading", { name: "3× as many questions on this topic" })).toBeInTheDocument();
    expect(screen.getByText(/A plan adds the 2021–2026 papers, each with its mark scheme and a worked explanation\./)).toBeInTheDocument();
    expect(screen.getByText("47")).toBeInTheDocument();
    expect(screen.getByText("86")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Unlock Chemistry HL · $6/mo" })).toHaveAttribute("href", "/pricing?from=feed_depth");
  });

  it("prices the sale per month against the normal annual rate", () => {
    render(<FeedSaleCard bank="ib-chemistry-hl" shortName="Chemistry HL" href="/pricing?from=feed_sale&interval=annual" slot={0} />);
    expect(screen.getByRole("heading")).toHaveTextContent("Chemistry HL for $3 a month $4");
    expect(screen.getByText(/25% off your first year on an annual plan, billed yearly/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Get the deal" }));
    expect(track).toHaveBeenCalledWith("upgrade_prompt_click", { bank: "ib-chemistry-hl", placement: "feed_sale" });
  });

  it("opens Pepper from its card and counts the click", () => {
    const opened = vi.fn();
    window.addEventListener(PEPPER_OPEN_EVENT, opened);
    render(<FeedPepperCard bank="ib-sl" slot={2} />);
    expect(screen.getByText("Free accounts get 150 credits a week. A plan gives you 700.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask Pepper" }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith("upgrade_prompt_click", { bank: "ib-sl", placement: "feed_pepper" });
    window.removeEventListener(PEPPER_OPEN_EVENT, opened);
  });

  it("links the free notes in the subject's colour", () => {
    render(<FeedNotesCard bank="ib-chemistry-hl" courseName="IB Chemistry" lessons={71} href="/revision-notes/ib-chemistry" tone="chemistry" slot={1} />);
    expect(screen.getByRole("heading", { name: "IB Chemistry notes, free" })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Free course notes" })).toHaveAttribute("data-subject-tone", "chemistry");
    expect(screen.getByRole("link", { name: "Open the notes" })).toHaveAttribute("href", "/revision-notes/ib-chemistry");
  });
});

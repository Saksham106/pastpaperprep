import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/product-analytics", async (importOriginal) => ({ ...(await importOriginal<object>()), trackProductEvent: track }));

import { QuestionExplorer } from "@/components/QuestionExplorer";
import { isPreviewQuestion } from "@/lib/access";
import { ANNUAL_SALE } from "@/lib/annual-sale";
import { prepareQuestionsForDelivery } from "@/lib/question-delivery";
import { loadBankQuestions } from "@/lib/question-fixtures";
import { freeAssetIds, freeAssetResponse, isFreeAssetRequest } from "../../test/free-asset-fetch";

const anonymous = { authenticated: false, bankAccess: false, canExportPdf: false };
const fullAccess = { authenticated: true, bankAccess: true, canExportPdf: true };
const state = (freeOnly: boolean) => ({ search: "", sort: "paper" as const, filters: {}, freeOnly, savedOnly: false, courseRoute: "all" as const, visible: 24 });

const bank = loadBankQuestions("igcse");
const freeQuestions = bank.filter((question) => isPreviewQuestion("igcse", question.id));
const paidQuestions = bank.filter((question) => !isPreviewQuestion("igcse", question.id));
const mixed = (freeCount = 30, paidCount = 30) => prepareQuestionsForDelivery([...freeQuestions.slice(0, freeCount), ...paidQuestions.slice(0, paidCount)], []);
const signRequests: string[][] = [];

describe("bank page upgrade nudges", () => {
  beforeEach(() => {
    signRequests.length = 0;
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.history.replaceState({}, "", "/banks/igcse");
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (isFreeAssetRequest(input)) {
        signRequests.push(freeAssetIds([[input]]));
        return freeAssetResponse(input);
      }
      if (String(input) === "/api/assets/sign") {
        const body = JSON.parse(String(init?.body));
        signRequests.push(body.requests.map((request: { questionId: string }) => request.questionId));
        return new Response(JSON.stringify({ expiresIn: 600, assets: body.requests.map((request: { questionId: string; kind: string }) => ({ ...request, urls: [`https://assets.example/${request.questionId}-${request.kind}.webp`] })) }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }));
  });

  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); track.mockClear(); });

  const listChildren = () => [...document.querySelectorAll(".question-list > *")];

  it("leads with the newest paid years in the top note", () => {
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    // The strip stacks a visitor and a member version in one slot (fixed height); the visitor one shows here.
    const note = document.querySelector('.free-value-variant[data-active="true"]')!;
    expect(document.querySelectorAll(".free-value-strip > .free-value-variant")).toHaveLength(2);
    expect(note).toHaveClass("is-upgrade");
    expect(note).toHaveTextContent("You’re practising 2016–2018 papers.");
    expect(note).toHaveTextContent("The 2019–2026 papers, including 2026, need a plan.");
    expect(within(note as HTMLElement).getByRole("link", { name: "Unlock from $6/mo" })).toHaveAttribute("href", "/pricing?product=bank_igcse&from=top_note");
    expect(track).toHaveBeenCalledWith("upgrade_prompt_view", { bank: "igcse", placement: "top_note" });
  });

  it("rotates the feed: a teaser after the 3rd question, then the free-account card (guests), the worksheet card and the timeline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-03-01T00:00:00Z")); // no paper is this year's, so no "just added" card
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const children = listChildren();
    expect(children.slice(0, 3).every((node) => node.matches("article.question-card"))).toBe(true);
    expect(children[3]).toHaveClass("is-teaser");
    expect(children.slice(4, 9).every((node) => node.matches("article.question-card"))).toBe(true);
    await waitFor(() => expect(children[9] ?? listChildren()[9]).toBeDefined());
    const settled = listChildren();
    expect(settled[9]).toHaveAttribute("aria-label", "Free account");
    expect(settled[15]).toHaveAttribute("aria-label", "Upgrade: printable worksheets");
    expect(settled[21]).toHaveAttribute("aria-label", "Upgrade: exam years");
    const newestPaidYear = Math.max(...paidQuestions.slice(0, 30).map((question) => question.year));
    expect(children[3].querySelector(".question-meta")).toHaveTextContent(String(newestPaidYear));
    expect(within(children[3] as HTMLElement).getByRole("link")).toHaveAttribute("href", "/pricing?product=bank_igcse&from=feed_teaser");
    expect(within(settled[21] as HTMLElement).getByRole("link")).toHaveAttribute("href", "/pricing?product=bank_igcse&from=feed_timeline");
    await waitFor(() => expect(signRequests.length).toBeGreaterThan(0));
    const paidIds = new Set(paidQuestions.map((question) => question.id));
    expect(signRequests.flat().some((id) => paidIds.has(id))).toBe(false);
  });

  it("offers no way to switch the in-feed cards off", () => {
    window.sessionStorage.setItem("ppp:feed-nudge-dismissed", "1"); // the old session flag is ignored
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const cards = document.querySelectorAll("aside.upgrade-card");
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(within(card as HTMLElement).queryByRole("button", { name: "Not now" })).toBeNull();
    window.sessionStorage.removeItem("ppp:feed-nudge-dismissed");
  });

  it("never nudges someone who has the bank", () => {
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={fullAccess} initialState={state(false)} />);
    // Members see their own line in the same slot; the visitor version (and any upgrade link) is hidden from them.
    const active = document.querySelector('.free-value-variant[data-active="true"]')!;
    expect(active).toHaveClass("is-member");
    expect(active).toHaveTextContent("Your plan includes every");
    expect(document.querySelector('.free-value-variant[data-active="false"]')).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector('a[href*="from=top_note"]')).toBeNull();
    expect(document.querySelectorAll('aside.upgrade-card')).toHaveLength(0);
    expect(track.mock.calls.some(([name]) => String(name).startsWith("upgrade_prompt"))).toBe(false);
  });

  it("shows no in-feed card when fewer than three questions are listed", () => {
    render(<QuestionExplorer questions={mixed(2, 5)} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    expect(document.querySelectorAll('aside.upgrade-card')).toHaveLength(0);
  });

  it("leaves the teaser out when no paid question matches and never shows one kind twice in a row", () => {
    render(<QuestionExplorer questions={mixed(30, 0)} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const children = listChildren();
    const asides = children.filter((node) => node.matches('aside.upgrade-card'));
    expect(children.indexOf(asides[0])).toBe(3);
    expect(asides.some((node) => node.classList.contains("is-teaser"))).toBe(false);
    const labels = asides.map((node) => node.getAttribute("aria-label"));
    expect(labels.slice(0, 3)).toEqual(["Upgrade: printable worksheets", "Free account", "Upgrade: exam years"]);
    expect(labels.every((label, i) => i === 0 || label !== labels[i - 1])).toBe(true);
  });

  it("leads with this year's papers once the bank has them", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const newest = Math.max(...paidQuestions.slice(0, 30).map((question) => question.year));
    vi.setSystemTime(new Date(`${newest}-11-30T00:00:00Z`));
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const card = listChildren()[3] as HTMLElement;
    expect(card).toHaveAttribute("aria-label", "Upgrade: newest papers");
    expect(card).toHaveTextContent(new RegExp(`The (\\S+ )?${newest} papers are in`));
    expect(within(card).getByRole("link")).toHaveAttribute("href", "/pricing?product=bank_igcse&from=feed_new_papers");
  });

  it("leads a picked subtopic with its depth card, and puts a live sale first", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T12:00:00Z"));
    const counts = new Map<string, [number, number]>();
    for (const question of bank) for (const label of question.subtopics.slice(0, 1)) {
      const entry = counts.get(label) ?? [0, 0];
      entry[isPreviewQuestion("igcse", question.id) ? 0 : 1] += 1;
      counts.set(label, entry);
    }
    const [label] = [...counts].find(([, [free, paid]]) => free >= 6 && paid > free * 1.5)!;
    const questions = prepareQuestionsForDelivery(bank.filter((question) => question.subtopics.includes(label)), []);
    const view = render(<QuestionExplorer questions={questions} bankSlug="igcse" access={anonymous} initialState={{ ...state(true), filters: { subtopics: [label] } }} />);
    const first = () => document.querySelector(".question-list > aside") as HTMLElement;
    expect(first()).toHaveAttribute("aria-label", "Upgrade: more questions on this topic");
    expect(first().querySelector("h3")).toHaveTextContent(/^\d+× as many questions on this topic$/);
    view.unmount();
    document.documentElement.setAttribute("data-annual-sale", "live");
    try {
      render(<QuestionExplorer questions={questions} bankSlug="igcse" access={anonymous} initialState={{ ...state(true), filters: { subtopics: [label] } }} />);
      expect(first()).toHaveAttribute("aria-label", "Black Friday offer");
      expect(within(first()).getByRole("link", { name: "Get the deal" })).toHaveAttribute("href", "/pricing?product=bank_igcse&from=feed_sale&interval=annual");
    } finally {
      document.documentElement.removeAttribute("data-annual-sale");
    }
  });

  it("keeps the server's first-paint teaser in the first slot after the index loads", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const newest = Math.max(...paidQuestions.slice(0, 30).map((question) => question.year));
    vi.setSystemTime(new Date(`${newest}-11-30T00:00:00Z`)); // a "just added" card would otherwise lead
    const [teaser] = paidQuestions;
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} initialTeasers={[{ id: teaser.id, year: teaser.year, session: teaser.session, paper: teaser.paper, number: teaser.number, marks: teaser.marks, primaryTopic: teaser.primaryTopic }]} />);
    expect(listChildren()[3]).toHaveClass("is-teaser");
  });

  it("drops the sale card from an open tab once the sale ends", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(ANNUAL_SALE.endsAt - 30_000));
    document.documentElement.setAttribute("data-annual-sale", "live");
    try {
      render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
      expect(screen.getByRole("complementary", { name: "Black Friday offer" })).toBeInTheDocument();
      act(() => { vi.advanceTimersByTime(61_000); });
      expect(screen.queryByRole("complementary", { name: "Black Friday offer" })).toBeNull();
    } finally {
      document.documentElement.removeAttribute("data-annual-sale");
    }
  });

  it("returns keyboard focus to the worksheet card's button when the PDF dialog closes", () => {
    render(<QuestionExplorer questions={mixed(30, 0)} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const button = screen.getAllByRole("button", { name: "Build a worksheet" })[0];
    button.focus();
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "Saving PDFs needs paid access" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close PDF access message" }));
    expect(document.activeElement).toBe(button);
  });

  it("opens the PDF upgrade dialog from the worksheet card and tracks it under its own placement", () => {
    render(<QuestionExplorer questions={mixed(30, 0)} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Build a worksheet" })[0]);
    expect(screen.getByRole("dialog", { name: "Saving PDFs needs paid access" })).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith("upgrade_prompt_click", { bank: "igcse", placement: "feed_pdf" });
  });

  it("prices locked cards by year in the full-bank preview", () => {
    render(<QuestionExplorer questions={mixed(5, 30)} bankSlug="igcse" access={anonymous} initialState={state(false)} />);
    expect(document.querySelector(".free-value-strip")).toHaveTextContent("Locked questions include the 2019–2026 papers.");
    const locked = document.querySelector(".question-locked") as HTMLElement;
    expect(locked).toHaveTextContent(/20\d\d paper · on any plan/);
    expect(locked).toHaveTextContent("Unlock 30 more Mathematics 0580 questions with mark schemes and PDFs.");
    expect(within(locked).getByRole("link", { name: "Unlock from $6/mo" })).toHaveAttribute("href", "/pricing?product=bank_igcse&from=locked_card");
    expect(within(locked).getByRole("link", { name: "Unlock from $6/mo" })).toHaveClass("button", "primary");
    expect(document.querySelectorAll('aside.upgrade-card')).toHaveLength(0);
  });

  it("celebrates the 10th revealed answer once per bank", async () => {
    const withAnswers = freeQuestions.filter((question) => question.markschemeImageCount > 0 || question.solution).slice(0, 12);
    const { unmount } = render(<QuestionExplorer questions={prepareQuestionsForDelivery(withAnswers, [])} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const buttons = screen.getAllByRole("button", { name: "Show answer" });
    for (const button of buttons.slice(0, 9)) { fireEvent.click(button); await waitFor(() => expect(button).toHaveTextContent("Hide answer")); }
    expect(screen.queryByText("10 practised. Nice.")).not.toBeInTheDocument();
    fireEvent.click(buttons[9]);
    expect(await screen.findByText("10 practised. Nice.")).toBeInTheDocument();
    unmount();
    render(<QuestionExplorer questions={prepareQuestionsForDelivery(withAnswers, [])} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Show answer" })[10]);
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Hide answer" })).toHaveLength(1));
    expect(screen.queryByText("10 practised. Nice.")).not.toBeInTheDocument();
  });

  it("sends the PDF upgrade prompt to the bank's plan", () => {
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    fireEvent.click(screen.getByRole("button", { name: "Save PDF" }));
    const dialog = screen.getByRole("dialog", { name: /saving pdfs needs paid access/i });
    const link = within(dialog).getByRole("link", { name: "View plans" });
    expect(link).toHaveAttribute("href", "/pricing?product=bank_igcse&from=pdf_dialog");
    fireEvent.click(link);
    expect(track).toHaveBeenCalledWith("upgrade_prompt_click", { bank: "igcse", placement: "pdf_dialog" });
  });

  it("does not claim locked IB science questions are only the newest years", () => {
    const chemistry = loadBankQuestions("ib-chemistry-hl");
    const questions = prepareQuestionsForDelivery([...chemistry.filter((q) => isPreviewQuestion("ib-chemistry-hl", q.id)).slice(0, 5), ...chemistry.filter((q) => !isPreviewQuestion("ib-chemistry-hl", q.id)).slice(0, 5)], []);
    render(<QuestionExplorer questions={questions} bankSlug="ib-chemistry-hl" access={anonymous} initialState={state(false)} />);
    expect(document.querySelector(".free-value-strip")).toHaveTextContent("Locked questions include the 2021–2026 papers.");
  });

  it("waits for the full question index before counting or teasing paid questions", () => {
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => String(input).includes("bank-index") ? new Promise<Response>(() => {}) : Promise.resolve(new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200 }))));
    const { unmount } = render(<QuestionExplorer questions={mixed(5, 30)} bankSlug="igcse" indexUrl="/bank-index/igcse.json" access={anonymous} initialState={state(false)} />);
    expect(document.querySelector(".question-locked")).toHaveTextContent("Unlock every Mathematics 0580 question with mark schemes and PDFs.");
    unmount();
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" indexUrl="/bank-index/igcse.json" access={anonymous} initialState={state(true)} />);
    expect(document.querySelectorAll('aside.upgrade-card')).toHaveLength(0);
  });

  it("reports each in-feed slot once per page even when filters remount it", () => {
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const teaserViews = () => track.mock.calls.filter(([name, props]) => name === "upgrade_prompt_view" && props.placement === "feed_teaser").length;
    const teasersShown = document.querySelectorAll(".is-teaser").length;
    expect(teaserViews()).toBe(teasersShown);
    const firstCardBefore = document.querySelector(".question-list > article")?.textContent;
    fireEvent.click(screen.getByRole("button", { name: /sort/i }));
    fireEvent.click(screen.getByRole("option", { name: /topic/i }));
    expect(document.querySelector(".question-list > article")?.textContent).not.toBe(firstCardBefore);
    expect(document.querySelector(".is-teaser")).not.toBeNull();
    expect(teaserViews()).toBe(teasersShown);
  });

  it("counts distinct questions toward the practice milestone", async () => {
    const withAnswers = freeQuestions.filter((question) => question.markschemeImageCount > 0 || question.solution).slice(0, 3);
    render(<QuestionExplorer questions={prepareQuestionsForDelivery(withAnswers, [])} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const button = screen.getAllByRole("button", { name: "Show answer" })[0];
    for (let round = 0; round < 10; round += 1) {
      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveTextContent("Hide answer"));
      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveTextContent("Show answer"));
    }
    expect(screen.queryByText("10 practised. Nice.")).not.toBeInTheDocument();
  });

  it("labels each in-feed card for screen readers", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-03-01T00:00:00Z")); // no "just added" card, so the timeline fits before the guest gate
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    expect(screen.getAllByRole("complementary", { name: "Upgrade: newest paper" })[0]).toHaveClass("is-teaser");
    expect((await screen.findAllByRole("complementary", { name: "Free account" }))[0]).toHaveClass("is-signup");
    expect((await screen.findAllByRole("complementary", { name: "Upgrade: exam years" }))[0]).toHaveClass("is-timeline");
  });

  it("shows the practice milestone under the answer that reached ten and announces it", async () => {
    const withAnswers = freeQuestions.filter((question) => question.markschemeImageCount > 0 || question.solution).slice(0, 12);
    render(<QuestionExplorer questions={prepareQuestionsForDelivery(withAnswers, [])} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const buttons = screen.getAllByRole("button", { name: "Show answer" });
    for (const button of buttons.slice(0, 10)) { fireEvent.click(button); await waitFor(() => expect(button).toHaveTextContent("Hide answer")); }
    const milestone = await screen.findByText("10 practised. Nice.");
    expect(milestone.closest(".upgrade-milestone")?.previousElementSibling).toBe(buttons[9].closest("article"));
    expect([...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === "10 practised. Nice. Unlock the newer papers from a plan.")).toBe(true);
  });

  it("counts the PDF upgrade prompt once per page and ignores clicks before access is known", () => {
    const { unmount } = render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} initialState={state(true)} />);
    const views = () => track.mock.calls.filter(([name, props]) => name === "upgrade_prompt_view" && props.placement === "pdf_dialog").length;
    fireEvent.click(screen.getByRole("button", { name: "Save PDF" }));
    fireEvent.click(screen.getByRole("button", { name: /close pdf access message/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save PDF" }));
    expect(views()).toBe(1);
    unmount();
    track.mockClear();
    vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => String(input).includes("/api/banks/bootstrap") ? new Promise<Response>(() => {}) : Promise.resolve(new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200 }))));
    render(<QuestionExplorer questions={mixed()} bankSlug="igcse" access={anonymous} bootstrapUrl="/api/banks/bootstrap?bank=igcse" initialState={state(true)} />);
    fireEvent.click(screen.getByRole("button", { name: "Save PDF" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(views()).toBe(0);
  });
});

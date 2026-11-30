import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import mathsJson from "@/data/production/cbse-10-maths.json";
import scienceJson from "@/data/production/cbse-10-science.json";
import economicsJson from "@/data/production/cbse-12-economics.json";
import aliases from "@/data/question-id-aliases.json";
import { PaperBuilder } from "@/components/PaperBuilder";
import { QuestionExplorer } from "@/components/QuestionExplorer";
import { cbseSetOfQuestionId } from "@/lib/cbse-sets.mjs";
import { CBSE_10_SCIENCE_GROUPS, CBSE_12_ECONOMICS_PARTS, CBSE_TOPICS } from "@/lib/cbse";
import { defaultRouteSelection, matchesCourseRoute, resolveCourseRoute, routeConfigFor } from "@/lib/course-route";
import { parseExplorerState } from "@/lib/explorer-state";
import { filterQuestions, questionPrintings, routeZones } from "@/lib/question-filter";
import { publicMetadataToQuestion, toPublicQuestionMetadata, type PublicBankIndex } from "@/lib/question-index";
import { normalizeBankQuestions, type UnifiedQuestion } from "@/lib/questions";
import type { BankSlug } from "@/lib/banks";

vi.mock("@/lib/worksheet-export", () => ({ exportWorksheetPdf: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => null }));

type Rows = { questions: Record<string, unknown>[] };
/** Real rows as the explorer gets them: normalized, through the public index metadata, back to questions. */
function indexed(bank: BankSlug, rows: Rows) {
  const metadata = normalizeBankQuestions(bank, rows.questions as never).map(toPublicQuestionMetadata);
  return { metadata, questions: metadata.map((question) => publicMetadataToQuestion(question, bank)) };
}
const maths = indexed("cbse-10-maths", mathsJson as unknown as Rows);
const science = indexed("cbse-10-science", scienceJson as unknown as Rows);
const economics = indexed("cbse-12-economics", economicsJson as unknown as Rows);
const fullAccess = { authenticated: true, bankAccess: true, canExportPdf: true };
const SHARED = "cbse10m-2025-m-111-q29";

/** Every question printed in a set, from the runtime and its alias ids: the set filter must find exactly these. */
function printedIn(bank: BankSlug, questions: UnifiedQuestion[], zone: string) {
  const ids = new Set(questions.filter((question) => question.zone === zone).map((question) => question.id));
  for (const [alias, canonical] of Object.entries((aliases as { banks: Record<string, Record<string, string>> }).banks[bank])) {
    if (cbseSetOfQuestionId(bank, alias)?.zone === zone) ids.add(canonical);
  }
  return ids;
}

describe("CBSE sets: a shared question is found under every set it is printed in (real rows)", () => {
  it("lists the Basic printing of a question shared with Standard", () => {
    const shared = maths.questions.find((question) => question.id === SHARED)!;
    expect(shared).toMatchObject({ paper: 1, zone: "30/1/1", syllabusRoute: "both" });
    expect(questionPrintings(shared)).toContainEqual({ year: 2025, session: "Main", zone: "430/1/1", paper: 2 });
  });

  it("finds it under the 2025 Main Basic set 430/1/1 on the Basic tab", () => {
    const basic = maths.questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "basic"));
    const found = filterQuestions(basic, { years: ["2025"], sessions: ["Main"], zones: ["430/1/1"] });
    expect(found.map((question) => question.id)).toContain(SHARED);
    // Year, session and set hold on one printing: its Basic printing is 2025 Main, not 2024.
    expect(filterQuestions(basic, { years: ["2024"], zones: ["430/1/1"] }).map((question) => question.id)).not.toContain(SHARED);
  });

  it.each([["cbse-10-maths", maths], ["cbse-10-science", science]] as const)("%s: each set shows exactly the questions printed in it", (bank, { questions }) => {
    const zones = new Set(questions.flatMap((question) => questionPrintings(question).map((printing) => printing.zone)));
    for (const zone of zones) {
      const found = new Set(filterQuestions(questions, { zones: [zone] }).map((question) => question.id));
      expect(found, zone).toEqual(printedIn(bank, questions, zone));
    }
  });

  it("scopes the Set choices to the level: Basic lists only 430/… sets, Standard only 30/… sets", () => {
    const route = (value: "standard" | "basic") => maths.questions.filter((question) => matchesCourseRoute(question.syllabusRoute, value));
    const basic = routeZones("cbse-10-maths", route("basic"), "basic");
    const standard = routeZones("cbse-10-maths", route("standard"), "standard");
    expect(basic.length).toBeGreaterThan(0);
    expect(basic.every((zone) => zone.startsWith("430/"))).toBe(true);
    expect(standard.every((zone) => /^30\//.test(zone))).toBe(true);
    expect(routeZones("cbse-10-maths", maths.questions, "all").sort()).toEqual([...basic, ...standard].sort());
  });
});

describe("CBSE Class 10 Maths explorer: switching level resets an incompatible set", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
  });
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

  it("drops the Standard set on Basic, then finds the shared question under Basic 430/1/1", async () => {
    // The 2025 Main sets 30/1/1 and 430/1/1, real rows.
    const sets = new Set(["30/1/1", "430/1/1"]);
    const questions = maths.questions.filter((question) => question.year === 2025 && question.session === "Main" && questionPrintings(question).some((printing) => sets.has(printing.zone)));
    window.history.replaceState({}, "", `/banks/cbse-10-maths?route=standard&zone=${encodeURIComponent("30/1/1")}`);
    render(<QuestionExplorer questions={questions} bankSlug="cbse-10-maths" access={fullAccess} hydrateFromLocation />);
    const level = screen.getByRole("radiogroup", { name: "Level" });
    // All | Standard | Basic: one three-part row (the layout and its sliding highlight follow the three buttons), not
    // the two-button Core | Extended picker, which wrapped them into a 2x2 grid with the highlight on the wrong cell.
    expect(level.className).toBe("course-route-picker is-segmented");
    expect(within(level).getAllByRole("radio").map((radio) => (radio as HTMLInputElement).value)).toEqual(["all", "standard", "basic"]);
    await waitFor(() => expect(within(level).getByRole("radio", { name: /^standard/i })).toBeChecked());
    const inStandardSet = filterQuestions(questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "standard")), { zones: ["30/1/1"] }).length;
    expect(screen.getByText(`${inStandardSet} questions`)).toBeInTheDocument();

    // The opening level is drawn in place; the highlight glides only once the student switches.
    const options = level.querySelector(".course-route-options")!;
    expect(options.hasAttribute("data-animate")).toBe(false);
    fireEvent.click(within(level).getByRole("radio", { name: /^basic/i }));
    expect(options.hasAttribute("data-animate")).toBe(true);
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("route")).toBe("basic"));
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("zone")).toBeNull());
    const basic = questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "basic"));
    expect(screen.getByText(`${basic.length} questions`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Set: 430/1/1" }));
    const inBasicSet = filterQuestions(basic, { zones: ["430/1/1"] });
    expect(inBasicSet.map((question) => question.id)).toContain(SHARED);
    await waitFor(() => expect(screen.getByText(`${inBasicSet.length} questions`)).toBeInTheDocument());
    // Basic lists only Basic sets, though the shared question is also printed in Standard 30/1/1.
    expect(screen.getAllByRole("checkbox", { name: /^Set: / }).every((box) => /^Set: 430\//.test(box.getAttribute("aria-label") ?? box.closest("label")!.textContent!))).toBe(true);
    expect(screen.queryByRole("checkbox", { name: "Set: 30/1/1" })).not.toBeInTheDocument();
  });
});

describe("CBSE Class 10 Science tabs", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

  it("reopens on the remembered tab, as IGCSE remembers the tier; a link's filters or route still decide", () => {
    expect(parseExplorerState({}, { bank: "cbse-10-science" }).courseRoute).toBe("all");
    expect(parseExplorerState({}, { bank: "cbse-10-science", rememberedRoute: "physics" }).courseRoute).toBe("physics");
    expect(parseExplorerState({ route: "all" }, { bank: "cbse-10-science", rememberedRoute: "physics" }).courseRoute).toBe("all");
    expect(parseExplorerState({ topic: "Light - Reflection and Refraction" }, { bank: "cbse-10-science", rememberedRoute: "biology" }).courseRoute).toBe("all");
    // Every tab is paper 1, so a paper filter names no tab.
    expect(parseExplorerState({ paper: "1" }, { bank: "cbse-10-science" }).courseRoute).toBe("all");
  });

  it("opens the explorer on the stored tab, listing only its chapters' questions", async () => {
    window.localStorage.setItem("ppp-route:cbse-10-science", "physics");
    window.history.replaceState({}, "", "/banks/cbse-10-science");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
    const physics = CBSE_10_SCIENCE_GROUPS.find((group) => group.label === "Physics")!;
    const questions = science.questions.filter((question) => question.year === 2023 && question.session === "Main");
    render(<QuestionExplorer questions={questions} bankSlug="cbse-10-science" access={fullAccess} hydrateFromLocation />);
    const tabs = screen.getByRole("radiogroup", { name: "Science" });
    expect(tabs.className).toBe("course-route-picker is-paper-tabs");
    await waitFor(() => expect(within(tabs).getByRole("radio", { name: /^physics/i })).toBeChecked());
    const expected = questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "physics"));
    expect(expected.length).toBeGreaterThan(0);
    expect(expected.every((question) => (physics.chapters as readonly string[]).includes(question.primaryTopic))).toBe(true);
    expect(screen.getByText(`${expected.length} questions`)).toBeInTheDocument();
  });

  it("shows no Core/Extended controls in the worksheet builder: the chapter picker chooses the science", async () => {
    const index: PublicBankIndex = { version: 1, bank: "cbse-10-science", questions: science.metadata };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(index)));
    render(<PaperBuilder banks={[{ slug: "cbse-10-science", label: "CBSE Class 10 Science", indexUrl: "/idx/cbse-10-science.json" }]} />);
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Topics" })).getAllByRole("listitem").length).toBeGreaterThan(0));
    expect(screen.queryByRole("group", { name: "Your Cambridge route" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Core" })).not.toBeInTheDocument();
  });
});

describe("CBSE Class 12 Economics part tabs in the explorer (real rows)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
  });
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

  it("opens on All; the Macroeconomics tab lists only its five chapters, though one of its questions also tags an IED chapter", async () => {
    window.history.replaceState({}, "", "/banks/cbse-12-economics");
    render(<QuestionExplorer questions={economics.questions} bankSlug="cbse-12-economics" access={fullAccess} hydrateFromLocation />);
    const parts = screen.getByRole("radiogroup", { name: "Part" });
    expect(parts.className).toBe("course-route-picker is-segmented");
    await waitFor(() => expect(within(parts).getByRole("radio", { name: /^all/i })).toBeChecked());
    const topics = () => screen.getAllByRole("checkbox", { name: /^Topics: / }).map((box) => (box.getAttribute("aria-label") ?? box.closest("label")!.textContent!).replace(/^Topics: /, ""));
    expect(topics()).toHaveLength(13);
    fireEvent.click(within(parts).getByRole("radio", { name: /^macroeconomics/i }));
    await waitFor(() => expect(topics()).toEqual([...CBSE_12_ECONOMICS_PARTS[0].chapters]));
    fireEvent.click(within(parts).getByRole("radio", { name: /^indian economic development/i }));
    await waitFor(() => expect(topics()).toEqual([...CBSE_12_ECONOMICS_PARTS[1].chapters]));
  });
});

describe("CBSE Class 12 Accountancy route tabs (before its data lands)", () => {
  const units = CBSE_TOPICS["cbse-12-accountancy"];
  const [partA, optionI, optionII] = units.map((unit) => unit.chapters);
  // One question per chapter: Part A on paper 1 printed in both route papers, Option I on paper 1, Option II on paper 2.
  const rows = [
    ...partA.map((topic, index) => ({ id: `cbse12acc-2024-m-111-q${index + 1}`, number: index + 1, paper: 1, year: 2024, session: "Main", zone: "67/1/1", primaryTopic: topic, syllabusRoute: "both" })),
    ...optionI.map((topic, index) => ({ id: `cbse12acc-2024-m-111-q${27 + index}`, number: 27 + index, paper: 1, year: 2024, session: "Main", zone: "67/1/1", primaryTopic: topic })),
    ...optionII.map((topic, index) => ({ id: `cbse12acc-2024-m-211-q${27 + index}`, number: 27 + index, paper: 2, year: 2024, session: "Main", zone: "67/1/1", primaryTopic: topic })),
  ];
  const questions = normalizeBankQuestions("cbse-12-accountancy", rows as never);
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); window.localStorage.clear(); });

  it("routes Part A to both options and each option's chapters to its own paper, opening on Financial Statements", () => {
    const config = routeConfigFor("cbse-12-accountancy")!;
    expect(config.options.map((option) => [option.id, option.label, option.papers])).toEqual([["afs", "Financial Statements", [1]], ["ca", "Computerised Accounting", [2]]]);
    expect(config).toMatchObject({ allLast: true, showAll: true, scopesTopics: true, hidesPaperFilter: true });
    expect(defaultRouteSelection("cbse-12-accountancy")).toBe("afs");
    expect(resolveCourseRoute("cbse-12-accountancy", 1)).toBe("afs");
    expect(resolveCourseRoute("cbse-12-accountancy", 2)).toBe("ca");
    expect(resolveCourseRoute("cbse-12-accountancy", 1, "both")).toBe("both");
    expect(questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "afs")).map((question) => question.primaryTopic)).toEqual([...partA, ...optionI]);
    expect(questions.filter((question) => matchesCourseRoute(question.syllabusRoute, "ca")).map((question) => question.primaryTopic)).toEqual([...partA, ...optionII]);
  });

  it("shows Financial Statements · Computerised Accounting · All in one row, with each route's chapters only", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
    window.history.replaceState({}, "", "/banks/cbse-12-accountancy");
    render(<QuestionExplorer questions={questions} bankSlug="cbse-12-accountancy" access={fullAccess} hydrateFromLocation />);
    const routes = screen.getByRole("radiogroup", { name: "Part B option" });
    expect(routes.className).toBe("course-route-picker is-segmented");
    expect(within(routes).getAllByRole("radio").map((radio) => (radio as HTMLInputElement).value)).toEqual(["afs", "ca", "all"]);
    await waitFor(() => expect(within(routes).getByRole("radio", { name: /^financial statements/i })).toBeChecked());
    const topics = () => screen.getAllByRole("checkbox", { name: /^Topics: / }).map((box) => (box.getAttribute("aria-label") ?? box.closest("label")!.textContent!).replace(/^Topics: /, ""));
    expect(topics()).toEqual([...partA, ...optionI]);
    fireEvent.click(within(routes).getByRole("radio", { name: /^computerised accounting/i }));
    await waitFor(() => expect(topics()).toEqual([...partA, ...optionII]));
    fireEvent.click(within(routes).getByRole("radio", { name: /^all/i }));
    await waitFor(() => expect(topics()).toHaveLength(14));
    expect(window.localStorage.getItem("ppp-route:cbse-12-accountancy")).toBe("all");
  });

  it("offers the questions that partly cover a chapter no question is mainly on, instead of an empty list", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ expiresIn: 600, assets: [] }), { status: 200, headers: { "content-type": "application/json" } })));
    window.history.replaceState({}, "", "/banks/cbse-12-accountancy?route=ca");
    // "Use of Spreadsheet in Business Applications" (topic 13) only as a secondary topic, as in the real 2023-26 papers.
    const [, spreadsheet, applications] = optionII;
    const tagged = normalizeBankQuestions("cbse-12-accountancy", [
      ...rows.filter((row) => row.primaryTopic !== applications),
      { id: "cbse12acc-2025-m-211-q31", number: 31, paper: 2, year: 2025, session: "Main", zone: "67/1/1", primaryTopic: spreadsheet, secondaryTopics: [applications] },
    ] as never);
    render(<QuestionExplorer questions={tagged} bankSlug="cbse-12-accountancy" access={fullAccess} hydrateFromLocation />);
    await waitFor(() => expect(within(screen.getByRole("radiogroup", { name: "Part B option" })).getByRole("radio", { name: /^computerised accounting/i })).toBeChecked());
    fireEvent.click(screen.getByRole("checkbox", { name: `Topics: ${applications}` }));
    expect(await screen.findByText(`No questions are mainly on ${applications}.`)).toBeInTheDocument();
    expect(screen.getByText("1 question partly covers it.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show it" }));
    await waitFor(() => expect(screen.getByText("1 question")).toBeInTheDocument());
    expect(screen.getByRole("checkbox", { name: "Include questions that partly cover a topic" })).toBeChecked();
  });
});

import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hasFreeTier, isPreviewQuestion } from "@/lib/access";
import type { BankSlug } from "@/lib/banks";
import { routeConfigFor } from "@/lib/course-route";
import { serializeExplorerState } from "@/lib/explorer-state";
import { checkArtifact, HELPER_ARTIFACT_LIMITS, HELPER_MAX_ARTIFACTS, type HelperArtifact } from "@/lib/helper/artifacts";
import { helperBoard } from "@/lib/helper/config";
import { HELPER_SITE_BOARDS, HELPER_SITE_MAX_NAVIGATIONS } from "@/lib/helper/site-config";
import { loadBuilderQuestions, planPracticeSet } from "@/lib/helper/site-builder";
import { safeHelperPath } from "@/lib/helper/site-paths";
import { findSyllabusCode } from "@/lib/helper/syllabus-codes";
import { loadBankQuestions } from "@/lib/question-loader";
import { upgradeHref } from "@/lib/upgrade-copy";
import type { UnifiedQuestion } from "@/lib/questions";
import type { BuilderQuestion } from "@/lib/builder-topics";
import { matchTopics, searchSite, validSearchIndex, validSearchPapers, type SearchIndex, type SearchPapers, type SearchSubject, type SearchTopic } from "@/lib/site-search";
import { SEARCH_INDEX_VERSION } from "@/lib/site-search";
import type { BankFacets, SearchFacets, SearchPage, SearchPages } from "@/lib/site-facets";

// The site helper's tools. Every one reads build-time metadata (public/search/*.json): subject names, topic labels,
// counts, paper names and links. None returns question text, images or mark schemes, so nothing paid can leak here.

/** `pages` are articles and published notes; `destinations` is every exact path open_page may open. */
export type SiteData = { index: SearchIndex; papers: SearchPapers; facets: SearchFacets; pages: SearchPage[]; destinations: ReadonlySet<string> };

/** Fixed pages open_page may open, besides the generated ones. */
export const HELPER_STATIC_PAGES: readonly SearchPage[] = [
  { path: "/", label: "Home" },
  { path: "/dashboard", label: "All question banks" },
  { path: "/past-papers", label: "Past-paper library" },
  { path: "/revision-notes", label: "Revision notes" },
  { path: "/worksheets", label: "My worksheets" },
  { path: "/worksheets/build", label: "Build a paper" },
  { path: "/articles", label: "Articles" },
  { path: "/pricing", label: "Plans" },
  { path: "/faq", label: "FAQ" },
  { path: "/grade-thresholds", label: "Grade thresholds" },
  { path: "/updates", label: "What's new" },
  { path: "/progress", label: "Your progress" },
  { path: "/account", label: "Your plan and credits" },
  { path: "/account/billing", label: "Subscription and billing" },
  { path: "/account/referrals", label: "Referrals" },
  { path: "/account/security", label: "Account settings" },
  { path: "/login", label: "Sign in or create an account" },
  { path: "/refund-policy", label: "Refund policy" },
  { path: "/terms", label: "Terms" },
  { path: "/privacy", label: "Privacy" },
  { path: "/ambassador", label: "Student ambassadors" },
  { path: "/teachers", label: "For teachers" },
];
export type SiteNavigation = { kind: "bank" | "page" | "build"; path: string; label: string; bank?: string };

type Reader = (name: string) => Promise<string>;
const readPublicSearch: Reader = (name) => readFile(join(process.cwd(), "public", "search", name), "utf8");

let cached: Promise<SiteData> | undefined;

/** Loads the three search files once per instance. A missing paper or facet file degrades to empty, not an error. */
export function loadSiteData(read: Reader = readPublicSearch): Promise<SiteData> {
  if (read !== readPublicSearch) return parseSiteData(read);
  cached ??= parseSiteData(read);
  void cached.catch(() => { cached = undefined; });
  return cached;
}

async function parseSiteData(read: Reader): Promise<SiteData> {
  const [indexText, papersText, facetsText, pagesText] = await Promise.all([read("index.json"), read("papers.json").catch(() => ""), read("facets.json").catch(() => ""), read("pages.json").catch(() => "")]);
  const index = JSON.parse(indexText) as unknown;
  if (!validSearchIndex(index)) throw new Error("Search index is missing or out of date");
  const papers = papersText ? JSON.parse(papersText) as unknown : null;
  const facets = facetsText ? JSON.parse(facetsText) as SearchFacets | null : null;
  const pagesFile = pagesText ? JSON.parse(pagesText) as SearchPages | null : null;
  const boardOn = (bank: string) => HELPER_SITE_BOARDS[helperBoard(bank)];
  const kept: Omit<SiteData, "destinations"> = {
    index: { ...index, subjects: index.subjects.filter((s) => boardOn(s.bank)), topics: index.topics.filter((t) => boardOn(t.bank)) },
    papers: validSearchPapers(papers) ? { ...papers, papers: papers.papers.filter((p) => boardOn(p.bankSlug)) } : { version: SEARCH_INDEX_VERSION, papers: [] },
    facets: facets && facets.version === SEARCH_INDEX_VERSION && facets.banks ? facets : { version: SEARCH_INDEX_VERSION, banks: {} },
    pages: pagesFile && pagesFile.version === SEARCH_INDEX_VERSION && Array.isArray(pagesFile.pages) ? pagesFile.pages.filter((page) => typeof page?.path === "string" && typeof page.label === "string") : [],
  };
  return { ...kept, destinations: siteDestinations(kept) };
}

/** Every exact path open_page may open: fixed pages, subjects, topic pages, full papers, articles and notes. */
export function siteDestinations(data: Omit<SiteData, "destinations">): ReadonlySet<string> {
  const paths = [
    ...HELPER_STATIC_PAGES.filter((page) => page.path !== "/past-papers" || data.papers.papers.length).map((page) => page.path),
    ...data.index.subjects.flatMap((s) => [s.practiceHref, s.papersHref ?? ""]),
    ...data.index.topics.map((t) => t.href),
    ...data.papers.papers.map((p) => p.href),
    ...data.pages.map((page) => page.path),
  ];
  return new Set(paths.filter((path) => path && safeHelperPath(path)));
}

// ---------- tool definitions (stable order and bytes: they sit in the cached prefix) ----------

const string = (description: string) => ({ type: "string", description });
const strings = (description: string) => ({ type: "array", items: { type: "string" }, description });

export const SITE_TOOLS: Anthropic.Beta.BetaToolUnion[] = [
  {
    name: "search_site",
    description: "Find subjects (question banks), syllabus topics and subtopics, plus articles and revision-notes pages, by the student's words, e.g. \"vectors\", \"igcse physics\", \"0625 electricity\", \"AA HL calculus notes\". Returns bank ids, topic labels, question counts and links. Use it first whenever you don't already know the exact bank id, topic label or page.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        query: string("A few words: a subject, syllabus code, level or topic."),
        bank: string("Optional bank id to search topics in just that bank, or an empty string."),
      },
      required: ["query", "bank"],
      additionalProperties: false,
    },
  },
  {
    name: "bank_details",
    description: "One question bank's exact filter values: its topics with subtopics and counts, the years, paper numbers and sessions it has, and its routes (Core/Extended or paper tabs). Call it before open_bank whenever you will filter by anything.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { bank: string("The bank id, e.g. \"igcse\" or \"ib-hl\", from search_site.") },
      required: ["bank"],
      additionalProperties: false,
    },
  },
  {
    name: "find_past_papers",
    description: "Find full past papers (question paper and mark scheme together) in the free past-paper library by the student's description, e.g. \"0580 may june 2024 paper 22\", \"AA HL 2023 paper 1 TZ2\", \"IGCSE chemistry 2022 paper 4\". Returns titles and links.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { query: string("Subject or syllabus code plus any of year, session, paper, variant, time zone, Core/Extended.") },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "open_bank",
    description: "Open a question bank for the student with filters applied. Every topic, subtopic, year, paper, session and route must be an exact value from bank_details. Use empty arrays or strings for filters the student didn't ask for. search narrows to questions containing those words (e.g. \"photoelectric\").",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        bank: string("The bank id."),
        topics: strings("Topic labels (top-level)."),
        subtopics: strings("Subtopic labels."),
        years: strings("Years, e.g. \"2023\"."),
        papers: strings("Paper numbers, e.g. \"2\"."),
        sessions: strings("Sessions, e.g. \"June\"."),
        route: string("A route id from bank_details, or an empty string."),
        search: string("Words to search question text for, or an empty string."),
        free_only: { type: "boolean", description: "Only free questions. True only when the student asks for free ones." },
        label: string("A short name for what you opened, e.g. \"Vectors · 2023 · Paper 2\"."),
      },
      required: ["bank", "topics", "subtopics", "years", "papers", "sessions", "route", "search", "free_only", "label"],
      additionalProperties: false,
    },
  },
  {
    name: "build_practice_set",
    description: "Build a practice set (a worksheet of real past-paper questions) for the student and open it in the paper builder, ready for them to check and save to My worksheets. Use it when they ask for practice, a set, a worksheet, a mock, or a number of questions on something. Topics and subtopics must be exact labels from bank_details. Questions are picked at random from those that match. Up to 50 questions or 200 marks. For \"N from each\" (e.g. 10 questions on each of five subtopics), list them all and set per_unit_amount: one call builds the whole set. For a mock of one paper, set paper and use size_kind \"marks\" with that paper's usual total. There are no difficulty ratings: offer topics, years or marks instead of \"hard\". Building needs a plan that covers the subject.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        bank: string("The bank id."),
        topics: strings("Topic labels, or empty for every topic."),
        subtopics: strings("Subtopic labels, or empty."),
        year_from: string("First year, e.g. \"2022\", or an empty string."),
        year_to: string("Last year, or an empty string."),
        route: string("\"core\", \"extended\" or an empty string (Cambridge Core/Extended banks only)."),
        paper: string("A paper number for a one-paper mock, e.g. \"2\", or an empty string."),
        size_kind: { type: "string", enum: ["questions", "marks"], description: "Count questions or marks." },
        size_amount: { type: "integer", description: "How many questions (1-50) or marks (1-200) in total." },
        per_unit_amount: { type: "integer", description: "0, or how many questions (or marks) to take from EACH listed topic and subtopic, for \"N from each\" requests. When above 0, size_amount is ignored." },
      },
      required: ["bank", "topics", "subtopics", "year_from", "year_to", "route", "paper", "size_kind", "size_amount", "per_unit_amount"],
      additionalProperties: false,
    },
  },
  {
    name: "open_page",
    description: "Open a page that is not a filtered question bank: a link from a tool result (full paper, topic page, subject, article or notes page), or one of /dashboard (all question banks), /past-papers, /revision-notes, /worksheets (My worksheets), /worksheets/build, /articles, /pricing, /faq, /grade-thresholds, /updates. The path must match exactly; anything else is refused.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        path: string("A site path starting with /, e.g. \"/past-papers\"."),
        label: string("A short name for the page."),
      },
      required: ["path", "label"],
      additionalProperties: false,
    },
  },
  {
    name: "syllabus_code",
    description: "Look up an official syllabus code the student mentions (e.g. \"D2.1\", \"A1.1\", \"E2.7\", \"14.6\", \"5.2.3\") in one bank. Returns how many questions are tagged with exactly that code, where it sits in the bank's topics, and a link to the bank filtered to just that code, which you can open with open_page. Use it whenever a student names a code instead of guessing the nearest subtopic.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        bank: string("The bank id, from search_site or the page the student is on."),
        code: string("The code as the student wrote it, e.g. \"d2.1\"."),
      },
      required: ["bank", "code"],
      additionalProperties: false,
    },
  },
  {
    name: "suggest_options",
    description: "Show buttons under your reply instead of acting. pages: up to 3 pages the student might want, shown as cards they can tap (nothing opens by itself); use them when you're not sure which page they want, or to suggest a next step (the free full paper, a topic page, notes, plans). Paths follow the same rules as open_page. replies: up to 4 short answers to a question you're asking (e.g. \"SL\", \"HL\"), each a few words; tapping one sends it. Call it at most once per reply, after your lookups.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        pages: {
          type: "array",
          description: "Pages to offer, or empty.",
          items: {
            type: "object",
            properties: { path: string("A site path exactly as a tool returned it, or one listed for open_page."), label: string("A short name for the page.") },
            required: ["path", "label"],
            additionalProperties: false,
          },
        },
        replies: strings("Short answers the student can tap, or empty."),
      },
      required: ["pages", "replies"],
      additionalProperties: false,
    },
  },
  {
    name: "show_artifact",
    description: `Show a visual under your reply: a graph, a labelled diagram, a flowchart or cycle, or a small interactive demo. kind "svg": one <svg> element with a viewBox (graphs, geometry, labelled diagrams, field lines). kind "mermaid": Mermaid syntax (flowcharts, cycles, processes, timelines, classifications). kind "html": body HTML with inline <style> and <script> (sliders, step-throughs, a graph whose parameters the student changes). It runs sandboxed with no network: no external files, images, fonts or links. Limits: svg ${HELPER_ARTIFACT_LIMITS.svg}, mermaid ${HELPER_ARTIFACT_LIMITS.mermaid}, html ${HELPER_ARTIFACT_LIMITS.html} characters; at most ${HELPER_MAX_ARTIFACTS} per reply.`,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["svg", "mermaid", "html"], description: "svg for a static drawing, mermaid for a chart of boxes and arrows, html for anything interactive." },
        title: string("A short title shown above the visual, e.g. \"y = x² − 4x + 3\"."),
        content: string("The SVG element, the Mermaid source, or the HTML body."),
      },
      required: ["kind", "title", "content"],
      additionalProperties: false,
    },
  },
];

// ---------- execution ----------

/** offers: pages shown as cards only; replies: quick answers shown as buttons. */
/** artifact: a visual shown under the reply. */
export type ToolOutcome = { content: string; isError?: boolean; navigation?: SiteNavigation; offers?: SiteNavigation[]; replies?: string[]; artifact?: HelperArtifact };
export type ToolContext = {
  data: SiteData;
  navigations: number;
  /** Whether suggest_options already ran for this message. */
  suggested?: boolean;
  /** Visuals shown so far this message. */
  artifacts?: number;
  /** Exact links tools found this message beyond the fixed destinations (syllabus-code filters): open_page accepts them. */
  found?: Set<string>;
  /** Test hook: a bank's questions. */
  bankQuestions?: (bank: BankSlug) => Promise<readonly UnifiedQuestion[]>;
  /** Whether the student's plan covers a bank (the paper builder's own rule). Missing means no. */
  canBuild?: (bank: string) => boolean;
  /** Test hooks: the builder's questions for a bank, and the seed. */
  builderQuestions?: (bank: BankSlug) => Promise<BuilderQuestion[] | null>;
  seed?: () => number;
};

const error = (content: string): ToolOutcome => ({ content, isError: true });
const json = (value: unknown): ToolOutcome => ({ content: JSON.stringify(value) });
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 20) : []);

const subjectSummary = (s: SearchSubject) => ({
  bank: s.bank, name: s.name, questions: s.questionCount,
  ...(s.practiceHref ? { practice: s.practiceHref } : {}),
  ...(s.papersHref ? { fullPapers: s.papersHref, paperCount: s.paperCount } : {}),
});
const topicSummary = (t: SearchTopic) => ({ bank: t.bank, ...(t.parent ? { subtopic: t.label, topic: t.parent } : { topic: t.label }), questions: t.count, link: t.href });

function subjectFor(data: SiteData, bank: string): SearchSubject | undefined {
  return data.index.subjects.find((s) => s.bank === bank && s.practiceHref);
}

const PAGE_FILLER = new Set(["the", "and", "of", "for", "notes", "note", "article", "articles", "on", "about"]);
/** Articles and notes whose title contains every word of the query (ignoring filler), shortest titles first. */
function matchPages(pages: readonly SearchPage[], query: string, limit = 4): SearchPage[] {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !PAGE_FILLER.has(word));
  if (!words.length) return [];
  return pages.filter((page) => { const label = page.label.toLowerCase(); return words.every((word) => label.includes(word)); })
    .sort((a, b) => a.label.length - b.label.length).slice(0, limit);
}

function searchSiteTool(data: SiteData, input: Record<string, unknown>): ToolOutcome {
  const query = text(input.query, 120);
  if (!query) return error("Give a few words to search for.");
  const bank = text(input.bank, 80);
  if (bank) {
    if (!subjectFor(data, bank)) return error(`No bank "${bank}". Search without a bank to find its id.`);
    const topics = matchTopics(data.index.topics.filter((t) => t.bank === bank), query, 10);
    return json({ topics: topics.map(topicSummary), ...(topics.length ? {} : { note: "No topic matched; try bank_details for the full list." }) });
  }
  const results = searchSite(data.index, null, query);
  const topics = results.topics.length ? results.topics : matchTopics(data.index.topics, query, 8);
  const pages = matchPages(data.pages, query);
  if (!results.subjects.length && !topics.length && !pages.length) return json({ subjects: [], topics: [], note: "Nothing matched. Try a subject name, a syllabus code or a shorter topic word." });
  return json({ subjects: results.subjects.map(subjectSummary), topics: topics.map(topicSummary), ...(pages.length ? { pages: pages.map((page) => ({ title: page.label, link: page.path })) } : {}) });
}

function bankDetailsTool(data: SiteData, input: Record<string, unknown>): ToolOutcome {
  const bank = text(input.bank, 80);
  const subject = subjectFor(data, bank);
  if (!subject) return error(`No bank "${bank}". Use search_site to find the bank id.`);
  const topics = data.index.topics.filter((t) => t.bank === bank);
  const routes = routeConfigFor(bank);
  const facets: BankFacets | undefined = data.facets.banks[bank];
  return json({
    ...subjectSummary(subject),
    topics: topics.filter((t) => !t.parent).map((t) => ({
      topic: t.label, questions: t.count,
      subtopics: topics.filter((s) => s.parent === t.label).slice(0, 30).map((s) => s.label),
    })),
    ...(facets ? { years: facets.years.map(String), papers: facets.papers.map(String), sessions: facets.sessions } : {}),
    ...(routes ? { routes: routes.options.map((o) => ({ route: o.id, name: o.label, detail: o.detail })) } : {}),
  });
}

function findPapersTool(data: SiteData, input: Record<string, unknown>): ToolOutcome {
  const query = text(input.query, 120);
  if (!query) return error("Describe the paper: subject or code, year, session, paper.");
  if (!data.papers.papers.length) return json({ papers: [], note: "The full-paper library isn't available here." });
  const results = searchSite(data.index, data.papers, query);
  if (!results.papers.length) {
    const subjects = results.subjects.filter((s) => s.papersHref).map((s) => ({ name: s.name, library: s.papersHref }));
    return json({ papers: [], note: "No exact paper matched. Check the subject, year, session and paper number.", ...(subjects.length ? { subjects } : {}) });
  }
  return json({ papers: results.papers.map((p) => ({ title: p.title, detail: p.detail, link: p.href })) });
}

/** Case-insensitive match to the bank's own values; returns the canonical spelling, or null for an unknown one. */
function canonical(values: readonly string[], wanted: readonly string[]): { ok: string[]; unknown: string[] } {
  const byLower = new Map(values.map((v) => [v.toLowerCase(), v]));
  const ok: string[] = [];
  const unknown: string[] = [];
  for (const value of wanted) {
    const hit = byLower.get(value.toLowerCase());
    if (hit) ok.push(hit); else unknown.push(value);
  }
  return { ok: [...new Set(ok)], unknown };
}

function navigate(context: ToolContext, navigation: SiteNavigation): ToolOutcome {
  if (context.navigations >= HELPER_SITE_MAX_NAVIGATIONS) return error("You've already opened pages for this message. Answer the student now.");
  context.navigations += 1;
  return { content: JSON.stringify({ opened: navigation.path, label: navigation.label }), navigation };
}

/** Builds the bank URL with the explorer's own serializer, after checking every value against the bank's real ones. */
export function bankPath(data: SiteData, input: Record<string, unknown>): { path: string; label: string; bank: string } | { error: string } {
  const bank = text(input.bank, 80);
  const subject = subjectFor(data, bank);
  if (!subject) return { error: `No bank "${bank}". Use search_site to find the bank id.` };
  const topics = data.index.topics.filter((t) => t.bank === bank);
  const facets = data.facets.banks[bank];
  const checks = {
    topics: canonical(topics.filter((t) => !t.parent).map((t) => t.label), list(input.topics)),
    subtopics: canonical(topics.filter((t) => t.parent).map((t) => t.label), list(input.subtopics)),
    years: canonical((facets?.years ?? []).map(String), list(input.years)),
    papers: canonical((facets?.papers ?? []).map(String), list(input.papers)),
    sessions: canonical(facets?.sessions ?? [], list(input.sessions)),
  };
  const unknown = Object.entries(checks).filter(([, check]) => check.unknown.length).map(([key, check]) => `${key}: ${check.unknown.join(", ")}`);
  if (unknown.length) return { error: `These aren't in ${subject.name}: ${unknown.join("; ")}. Use exact values from bank_details.` };
  const routeValue = text(input.route, 40);
  const route = routeConfigFor(bank)?.options.find((o) => o.id === routeValue.toLowerCase());
  if (routeValue && !route) return { error: `"${routeValue}" isn't a route in ${subject.name}. Use a route id from bank_details, or an empty string.` };
  const search = text(input.search, 100);
  const freeOnly = input.free_only === true;
  const params = serializeExplorerState({
    search,
    sort: "paper",
    filters: {
      ...(checks.topics.ok.length ? { topics: checks.topics.ok } : {}),
      ...(checks.subtopics.ok.length ? { subtopics: checks.subtopics.ok } : {}),
      ...(checks.years.ok.length ? { years: checks.years.ok } : {}),
      ...(checks.papers.ok.length ? { papers: checks.papers.ok } : {}),
      ...(checks.sessions.ok.length ? { sessions: checks.sessions.ok } : {}),
    },
    freeOnly,
    savedOnly: false,
    courseRoute: route?.id ?? "all",
    visible: 24,
  }, { bank });
  // No route asked for: let the bank pick its own (a paper filter on an A Level bank opens that paper's tab).
  if (!route) params.delete("route");
  // Banks with free years default visitors to free questions only; show everything that matches unless asked.
  if (hasFreeTier(bank as BankSlug)) params.set("free", freeOnly ? "1" : "0");
  const query = params.toString();
  const label = text(input.label, 80) || subject.name;
  return { path: `/banks/${bank}${query ? `?${query}` : ""}`, label, bank };
}

function openBankTool(context: ToolContext, input: Record<string, unknown>): ToolOutcome {
  const built = bankPath(context.data, input);
  if ("error" in built) return error(built.error);
  const path = safeHelperPath(built.path);
  if (!path) return error("That filter can't be opened as a link. Use fewer or simpler filters.");
  return navigate(context, { kind: "bank", path, label: built.label, bank: built.bank });
}

/** A path open_page and suggest_options may use: a fixed destination, or a link a tool found for this message. */
const knownPath = (context: ToolContext, path: string) => (context.data.destinations.has(path) || context.found?.has(path) === true) && Boolean(safeHelperPath(path));

function openPageTool(context: ToolContext, input: Record<string, unknown>): ToolOutcome {
  const path = text(input.path, 600);
  // Only exact, known destinations: an invented path under an allowed section is refused, never guessed at.
  if (!knownPath(context, path)) {
    if (path.startsWith("/past-papers") && !context.data.papers.papers.length) return error("The full-paper library isn't available here. Offer the question bank instead.");
    if (path.startsWith("/banks/")) return error("Use open_bank for question banks, a topic link exactly as a tool returned it, or syllabus_code first for a syllabus-code link.");
    return error("That page doesn't exist. Use a link exactly as a tool returned it, or one of the pages listed for open_page.");
  }
  const pathname = path.split("?")[0];
  const bank = pathname.startsWith("/banks/") ? pathname.split("/")[2] : undefined;
  return navigate(context, { kind: "page", path, label: text(input.label, 80) || "Page", ...(bank ? { bank } : {}) });
}

/** Most page cards and quick replies Pepper may offer under one reply. */
export const HELPER_MAX_OFFERS = 3;
export const HELPER_MAX_TOOL_REPLIES = 4;

function suggestOptionsTool(context: ToolContext, input: Record<string, unknown>): ToolOutcome {
  if (context.suggested) return error("You've already offered options for this message. Write your reply now.");
  const pages = Array.isArray(input.pages) ? input.pages.filter(isRecord).slice(0, HELPER_MAX_OFFERS + 2) : [];
  const offers: SiteNavigation[] = [];
  const refused: string[] = [];
  for (const page of pages) {
    const path = text(page.path, 600);
    if (!knownPath(context, path)) { refused.push(path || "(empty)"); continue; }
    if (offers.some((offer) => offer.path === path) || offers.length >= HELPER_MAX_OFFERS) continue;
    const pathname = path.split("?")[0];
    const bank = pathname.startsWith("/banks/") ? pathname.split("/")[2] : undefined;
    offers.push({ kind: "page", path, label: text(page.label, 80) || "Page", ...(bank ? { bank } : {}) });
  }
  const replies = [...new Set(list(input.replies).filter((reply) => reply.length <= 40))].slice(0, HELPER_MAX_TOOL_REPLIES);
  if (!offers.length && !replies.length) {
    return error(refused.length ? `Those pages don't exist (${refused.slice(0, 3).join(", ")}). Use links exactly as a tool returned them.` : "Give at least one page or reply.");
  }
  context.suggested = true;
  return {
    content: JSON.stringify({ shown: { pages: offers.map((offer) => offer.label), replies }, ...(refused.length ? { skipped: refused.slice(0, 3) } : {}), note: "Shown as buttons under your reply. Mention them briefly; don't repeat the links." }),
    ...(offers.length ? { offers } : {}),
    ...(replies.length ? { replies } : {}),
  };
}

/** Official syllabus code to the bank's own exact filter. */
export async function syllabusCodeTool(context: ToolContext, input: Record<string, unknown>): Promise<ToolOutcome> {
  const bank = text(input.bank, 80);
  const subject = subjectFor(context.data, bank);
  if (!subject) return error(`No bank "${bank}". Use search_site to find the bank id.`);
  const questions = await (context.bankQuestions ?? loadBankQuestions)(bank as BankSlug);
  // What this student can open: everything with a plan for the bank, otherwise the free questions.
  const covered = context.canBuild?.(bank) === true;
  const result = findSyllabusCode(questions, bank, text(input.code, 40), (question) => covered || isPreviewQuestion(bank as BankSlug, question.id));
  if (!result) return error("That isn't a syllabus code. Pass the code as written, e.g. \"D2.1\" or \"14.6\".");
  if (!result.tagged) return json({ code: result.code, matches: [], note: `${subject.name} isn't tagged by syllabus code. Use bank_details and pick the subtopic that covers it; say it's the closest match.` });
  if (!result.matches.length) return json({ code: result.code, matches: [], note: `No ${subject.name} questions are tagged ${result.code}. Check the code and the bank (SL/HL, Core/Extended, the syllabus year), or use bank_details for the nearest subtopic.` });
  context.found ??= new Set();
  const matches = result.matches.map((match) => ({ tag: match.ref, questions: match.questions, open: match.open, topic: match.topic, subtopics: match.subtopics, link: match.link }));
  if (!result.matches.some((match) => match.open)) {
    // A filter with nothing they can open is a page of locked cards: offer the free full papers and the plans instead.
    const papers = subject.papersHref && safeHelperPath(subject.papersHref) ? subject.papersHref : null;
    const plans = upgradeHref(bank, "pepper_locked");
    for (const path of [papers, plans]) if (path) context.found.add(path);
    return json({
      code: result.code,
      matches: matches.map((match) => ({ tag: match.tag, questions: match.questions, open: match.open, topic: match.topic, subtopics: match.subtopics })),
      ...(papers ? { fullPapers: papers } : {}),
      plans,
      note: `None of the ${result.code} questions are open to this student (they're outside the free years and their plan doesn't cover ${subject.name}), so don't open the filter. Say so plainly, then offer ${papers ? "the free full past papers (every paper with its mark scheme) and " : ""}the plans with suggest_options.`,
    });
  }
  for (const match of result.matches) context.found.add(match.link);
  return json({
    code: result.code,
    matches,
    note: `Each link opens the bank filtered to exactly this code (open it with open_page). "open" is how many of the questions this student can open${covered ? "" : "; the rest are locked, so mention a plan covers them all"}. Several matches are usually Core and Extended versions: pick the student's, or ask.`,
  });
}

/** A visual under the reply: checked here, drawn in a sandbox in the browser. */
function showArtifactTool(context: ToolContext, input: Record<string, unknown>): ToolOutcome {
  if ((context.artifacts ?? 0) >= HELPER_MAX_ARTIFACTS) return error(`You've already shown ${HELPER_MAX_ARTIFACTS} visuals for this message. Write your reply now.`);
  const checked = checkArtifact(input);
  if ("error" in checked) return error(checked.error);
  context.artifacts = (context.artifacts ?? 0) + 1;
  return {
    content: JSON.stringify({ shown: checked.artifact.title, note: "Shown under your reply (the student sees it below your words). Refer to it (\"the graph below\") rather than describing it line by line, and don't repeat its source." }),
    artifact: checked.artifact,
  };
}

const quote = (value: unknown) => `“${text(value, 40)}”`;

/** What Pepper shows while a tool runs: a few plain words, never raw JSON. */
export function siteToolStep(name: string, input: unknown, data: SiteData): string {
  const fields = isRecord(input) ? input : {};
  const subject = (bank: unknown) => data.index.subjects.find((s) => s.bank === bank)?.name;
  switch (name) {
    case "search_site": return `Searching ${quote(fields.query)}`;
    case "bank_details": return `Checking ${subject(fields.bank) ?? "the bank"}`;
    case "find_past_papers": return `Looking for ${quote(fields.query)}`;
    case "build_practice_set": return `Building a set from ${subject(fields.bank) ?? "the bank"}`;
    case "open_bank": return `Opening ${subject(fields.bank) ?? "the bank"}`;
    case "open_page": return `Opening ${text(fields.label, 40) || "the page"}`;
    case "suggest_options": return "Picking options";
    case "syllabus_code": return `Looking up ${text(fields.code, 20) || "the code"}`;
    case "show_artifact": return `Drawing ${text(fields.title, 40) || "a visual"}`;
    default: return "Working";
  }
}

const year = (value: unknown) => { const raw = text(value, 4); return /^\d{4}$/.test(raw) ? Number(raw) : undefined; };

/** Builds a practice set with the paper builder's own code and opens it in the builder. Saving stays the student's. */
export async function buildPracticeSetTool(context: ToolContext, input: Record<string, unknown>): Promise<ToolOutcome> {
  const bank = text(input.bank, 80);
  const subject = subjectFor(context.data, bank);
  if (!subject) return error(`No bank "${bank}". Use search_site to find the bank id.`);
  // Same rule as the builder page: only banks the student's plan covers. Free questions stay on the bank page.
  if (!context.canBuild?.(bank)) return error(`Building practice sets is part of a plan that covers ${subject.name}. Offer the free questions (open_bank with free_only) or the plans page instead.`);
  const kind = input.size_kind === "marks" ? "marks" : input.size_kind === "questions" ? "questions" : null;
  const amount = typeof input.size_amount === "number" ? input.size_amount : NaN;
  if (!kind) return error("size_kind must be \"questions\" or \"marks\".");
  const routeValue = text(input.route, 20).toLowerCase();
  if (routeValue && routeValue !== "core" && routeValue !== "extended") return error("route must be \"core\", \"extended\" or empty.");
  const paperValue = text(input.paper, 3);
  if (paperValue && !/^\d{1,2}$/.test(paperValue)) return error("paper must be a paper number or empty.");
  const questions = await (context.builderQuestions ?? loadBuilderQuestions)(bank as BankSlug);
  if (!questions) return error(`The paper builder isn't available for ${subject.name}.`);
  const planned = planPracticeSet(questions, {
    bank: bank as BankSlug,
    topics: list(input.topics),
    subtopics: list(input.subtopics),
    yearFrom: year(input.year_from),
    yearTo: year(input.year_to),
    route: (routeValue || "all") as "all" | "core" | "extended",
    ...(paperValue ? { paper: Number(paperValue) } : {}),
    size: { kind, amount },
    ...(typeof input.per_unit_amount === "number" && input.per_unit_amount > 0 ? { perUnit: input.per_unit_amount } : {}),
    seed: (context.seed ?? randomSeed)(),
  }, subject.name);
  if (!planned.ok) return error(planned.error);
  const path = safeHelperPath(planned.path);
  if (!path) return error("That set is too large to open as a link. Pick fewer topics.");
  const outcome = navigate(context, { kind: "build", path, label: planned.label, bank });
  if (outcome.isError) return outcome;
  return { ...outcome, content: JSON.stringify({ built: planned.label, questions: planned.questions, marks: planned.marks, years: planned.years, papers: planned.papers, note: "Opened in the paper builder. The student checks it and saves it to My worksheets there." }) };
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** Runs one tool call. Inputs are untrusted model output: every field is re-checked here, whatever the schema says. */
export function runSiteTool(name: string, input: unknown, context: ToolContext): ToolOutcome {
  if (!isRecord(input)) return error("Tool input must be an object.");
  switch (name) {
    case "search_site": return searchSiteTool(context.data, input);
    case "bank_details": return bankDetailsTool(context.data, input);
    case "find_past_papers": return findPapersTool(context.data, input);
    case "open_bank": return openBankTool(context, input);
    case "open_page": return openPageTool(context, input);
    case "suggest_options": return suggestOptionsTool(context, input);
    case "show_artifact": return showArtifactTool(context, input);
    default: return error(`Unknown tool ${name}.`);
  }
}

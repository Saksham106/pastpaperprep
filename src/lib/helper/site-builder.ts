import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { BankSlug } from "@/lib/banks";
import { PUBLIC_BANK_INDEX_FILES } from "@/lib/bank-index-manifest";
import { buildTopicIndex, selectionMatcher, type BuilderQuestion, type TopicIndex, type TopicNode } from "@/lib/builder-topics";
import { parseBuilderState, serializeBuilderState } from "@/lib/builder-url";
import { deriveCourseRoute, matchesCourseRoute, routeConfigFor, supportsCourseRoute } from "@/lib/course-route";
import { shuffled } from "@/lib/paper-builder";
import { MAX_DRAFT_QUESTIONS, reconcileDraft, type DraftTarget } from "@/lib/paper-draft";
import type { PublicBankIndex } from "@/lib/question-index";

// Pepper's practice sets are built with the paper builder's own code (src/components/PaperBuilder.tsx), on the same
// public bank index the builder loads, so the set Pepper describes is exactly the one the builder shows from the link:
// same pool, same topic index, same seeded draft. Saving stays in the builder, with its own checks.

export const MAX_SET_MARKS = 200;

type Reader = (file: string) => Promise<string>;
const readBankIndex: Reader = (file) => readFile(join(process.cwd(), "public", "bank-index", file), "utf8");
const cache = new Map<string, Promise<BuilderQuestion[]>>();

/** The questions the builder can use for a bank: as it loads them (images and positive marks only). */
export function loadBuilderQuestions(bank: BankSlug, read: Reader = readBankIndex): Promise<BuilderQuestion[] | null> {
  const file = (PUBLIC_BANK_INDEX_FILES as Partial<Record<string, string>>)[bank];
  if (!file) return Promise.resolve(null);
  const load = async () => {
    const index = JSON.parse(await read(file)) as PublicBankIndex;
    if (index.version !== 1 || index.bank !== bank || !Array.isArray(index.questions)) throw new Error("Bank index unavailable");
    return index.questions
      .filter((question) => question.questionImageCount > 0 && Number.isInteger(question.marks) && question.marks! > 0)
      .map((question) => ({ ...question, bankSlug: bank }));
  };
  if (read !== readBankIndex) return load();
  let entry = cache.get(file);
  if (!entry) {
    entry = load();
    cache.set(file, entry);
    void entry.catch(() => { if (cache.get(file) === entry) cache.delete(file); });
  }
  return entry;
}

export type PracticeSetInput = {
  bank: BankSlug;
  topics: string[];
  subtopics: string[];
  yearFrom?: number;
  yearTo?: number;
  route: "all" | "core" | "extended";
  /** A mock of one paper: the target applies to that paper only. */
  paper?: number;
  size: { kind: "questions" | "marks"; amount: number };
  /** "N from each": this many questions (or marks) from every listed topic and subtopic; size.amount is then ignored. */
  perUnit?: number;
  seed: number;
};

export type PracticeSet =
  | { ok: true; path: string; label: string; questions: number; marks: number; years: [number, number]; papers: number[] }
  | { ok: false; error: string };

const norm = (value: string) => value.trim().toLowerCase();

/** One topic or subtopic the student asked for: its builder keys (for the link) and which questions it holds. */
export type Unit = { label: string; keys: string[]; match: (question: BuilderQuestion) => boolean };

/**
 * Picks the builder's topic-tree nodes for the given labels; unknown labels are reported, never dropped. A subtopic can
 * also be one of the bank page's own subtopic names (what bank_details lists): the maths builders group subtopics by
 * syllabus section instead (0580 "3D trigonometry" sits inside "Pythagoras' theorem and trigonometry"), so such a name
 * takes exactly the questions tagged with it, and the builder sections those questions sit in go in the link.
 */
function resolveUnits(index: TopicIndex, questions: readonly BuilderQuestion[], topics: readonly string[], subtopics: readonly string[]) {
  const { tree } = index;
  const units: Unit[] = [];
  const unknown: string[] = [];
  const raw = (key: string) => key.slice(2).split("␟").pop() ?? "";
  const byKey = (key: string): Unit => {
    const matches = selectionMatcher(index, new Set([key]), "main");
    const node = tree.flatMap((item) => [item, ...item.subtopics]).find((item) => item.key === key);
    return { label: node?.label ?? raw(key), keys: [key], match: (question) => matches(question.id) };
  };
  for (const wanted of topics) {
    const node = tree.find((item) => norm(item.label) === norm(wanted) || norm(raw(item.key)) === norm(wanted));
    if (node) units.push(byKey(node.key)); else unknown.push(wanted);
  }
  for (const wanted of subtopics) {
    const node = tree.flatMap((item) => item.subtopics).find((item) => norm(item.label) === norm(wanted) || norm(raw(item.key)) === norm(wanted));
    if (node) { units.push(byKey(node.key)); continue; }
    const tagged = new Set(questions.filter((question) => question.subtopics?.some((value) => norm(value) === norm(wanted))).map((question) => question.id));
    if (!tagged.size) { unknown.push(wanted); continue; }
    // The builder sections most of those questions sit in (at most two, to keep the link short): the link lists the
    // chosen questions themselves, so these only label the set in the builder.
    const counts = new Map<string, number>();
    for (const id of tagged) for (const key of index.mainKeysById.get(id) ?? []) counts.set(key, (counts.get(key) ?? 0) + 1);
    const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
    const sections = ranked.filter((key) => key.startsWith("s:"));
    const keys = (sections.length ? sections : ranked).slice(0, 2);
    const label = questions.flatMap((question) => question.subtopics ?? []).find((value) => norm(value) === norm(wanted)) ?? wanted;
    units.push({ label, keys, match: (question) => tagged.has(question.id) });
  }
  // As in the builder, a topic and its own subtopics never combine: the subtopics are the more specific ask, and keeping
  // the whole topic too would let every question in it match ("indices like this" must not pull in all of Number).
  const narrowed = new Set(units.flatMap((unit) => unit.keys).filter((key) => key.startsWith("s:")).map((key) => key.slice(2).split("␟")[0]));
  const kept = units.filter((unit) => !(unit.keys.length === 1 && unit.keys[0].startsWith("t:") && narrowed.has(unit.keys[0].slice(2))));
  return { units: kept, keys: [...new Set(kept.flatMap((unit) => unit.keys))], unknown };
}

/** Most unit orders tried for a marks target before calling it impossible. */
const MARKS_ORDER_TRIES = 8;

/**
 * Shares questions out so each unit gets `perUnit` of its own. Question counts are an exact matching (a set that can be
 * made always is); mark totals try the scarcest unit first, then other orders, before giving up.
 */
export function allocatePerUnit(units: readonly Unit[], pool: readonly BuilderQuestion[], kind: "questions" | "marks", perUnit: number, seed: number):
  { ok: true; draft: { ids: string[]; totalMarks: number } } | { ok: false; short: Unit } {
  const candidates = units.map((unit, index) => shuffled(pool.filter((question) => unit.match(question)), (seed + index) >>> 0));
  const marksOf = (ids: readonly string[]) => ids.reduce((sum, id) => sum + (pool.find((question) => question.id === id)?.marks ?? 0), 0);
  const scarcest = units.map((_, index) => index).sort((a, b) => candidates[a].length - candidates[b].length || a - b);
  if (kind === "questions") {
    // Kuhn's augmenting paths over perUnit slots per unit.
    const owner = new Map<string, number>();
    const slots = scarcest.flatMap((unit) => Array.from({ length: perUnit }, () => unit));
    const slotIds: Array<string | null> = slots.map(() => null);
    const tryAssign = (slot: number, seen: Set<string>): boolean => {
      for (const question of candidates[slots[slot]]) {
        if (seen.has(question.id)) continue;
        seen.add(question.id);
        const holder = owner.get(question.id);
        if (holder === undefined || tryAssign(holder, seen)) {
          owner.set(question.id, slot);
          slotIds[slot] = question.id;
          return true;
        }
      }
      return false;
    };
    for (let slot = 0; slot < slots.length; slot += 1) {
      if (!tryAssign(slot, new Set())) return { ok: false, short: units[slots[slot]] };
    }
    const ids = units.flatMap((_, unit) => slotIds.filter((id, slot): id is string => slots[slot] === unit && id !== null));
    return { ok: true, draft: { ids, totalMarks: marksOf(ids) } };
  }
  const orders = [scarcest, units.map((_, index) => index), ...Array.from({ length: MARKS_ORDER_TRIES }, (_, attempt) => shuffled(scarcest, (seed + 7919 * (attempt + 1)) >>> 0))];
  let short = units[scarcest[0]];
  for (const order of orders.slice(0, MARKS_ORDER_TRIES)) {
    const picked = new Map<number, string[]>();
    const used = new Set<string>();
    let failed: number | null = null;
    for (const unit of order) {
      const part = reconcileDraft([], candidates[unit].filter((question) => !used.has(question.id)), { kind: "marks", amount: perUnit }, (seed + unit) >>> 0, false);
      if (!part.exact || !part.ids.length) { failed = unit; break; }
      picked.set(unit, part.ids);
      for (const id of part.ids) used.add(id);
    }
    if (failed === null) {
      const ids = units.flatMap((_, unit) => picked.get(unit) ?? []);
      return { ok: true, draft: { ids, totalMarks: marksOf(ids) } };
    }
    if (order === scarcest) short = units[failed];
  }
  return { ok: false, short };
}

/** The selection plus the builder sections of any picked question it doesn't already admit (sections first). */
export function linkKeys(index: TopicIndex, keys: readonly string[], ids: readonly string[]): string[] {
  const out = new Set(keys);
  const admits = () => selectionMatcher(index, out, "main");
  for (const id of ids) {
    if (admits()(id)) continue;
    const main = index.mainKeysById.get(id) ?? [];
    const sections = main.filter((key) => key.startsWith("s:"));
    for (const key of (sections.length ? sections : main).slice(0, 1)) out.add(key);
  }
  return [...out];
}

/** What the paper builder does with the link on first load: the same pool and reconcile, from the parsed link. */
export function replaysExactly(query: string, index: TopicIndex, basePool: readonly BuilderQuestion[], draft: { ids: string[]; totalMarks: number }): boolean {
  const state = parseBuilderState(new URLSearchParams(query));
  const match = selectionMatcher(index, new Set(state.selection), state.partial ? "any" : "main");
  const pool = basePool.filter((question) => match(question.id));
  const replay = reconcileDraft(state.ids, pool, state.target, state.seed ?? 0, state.reordered);
  return replay.totalMarks === draft.totalMarks && replay.ids.length === draft.ids.length && new Set(replay.ids).size === new Set([...replay.ids, ...draft.ids]).size;
}

/** Topic and subtopic names to suggest after an unknown one: the bank's own, shortened. */
function knownNames(tree: readonly TopicNode[]): string {
  return tree.map((node) => node.subtopics.length ? `${node.label} (${node.subtopics.slice(0, 12).map((item) => item.label).join(", ")})` : node.label).join("; ");
}

/**
 * Plans a practice set exactly as the builder would build it from the link, or explains why it can't be made.
 * An impossible target is refused (with what is available), never quietly underfilled.
 */
export function planPracticeSet(questions: readonly BuilderQuestion[], input: PracticeSetInput, subjectName: string): PracticeSet {
  const { bank, size } = input;
  const perUnit = input.perUnit && input.perUnit > 0 ? input.perUnit : 0;
  if (!questions.length) return { ok: false, error: `${subjectName} has no questions the paper builder can use.` };
  if (!Number.isInteger(perUnit || size.amount) || (perUnit || size.amount) < 1) return { ok: false, error: "Ask for at least 1 question or mark." };
  if (input.yearFrom && input.yearTo && input.yearFrom > input.yearTo) return { ok: false, error: "The first year is after the last year." };

  const topicIndex = buildTopicIndex(questions, bank);
  const selection = resolveUnits(topicIndex, questions, input.topics, input.subtopics);
  if (selection.unknown.length) {
    return { ok: false, error: `These aren't topics or subtopics in the ${subjectName} paper builder: ${selection.unknown.join(", ")}. Use names from bank_details, or these: ${knownNames(topicIndex.tree)}.` };
  }
  if (perUnit && input.paper !== undefined) return { ok: false, error: "\"From each\" amounts can't be combined with a one-paper mock. Build the mock, or drop the paper." };
  if (perUnit && selection.units.length < 2) return { ok: false, error: "\"From each\" needs two or more topics or subtopics. For one, set size_amount and leave per_unit_amount at 0." };
  const total = perUnit ? perUnit * selection.units.length : size.amount;
  if (size.kind === "questions" && total > MAX_DRAFT_QUESTIONS) return { ok: false, error: `A practice set holds at most ${MAX_DRAFT_QUESTIONS} questions${perUnit ? ` (${perUnit} from each of ${selection.units.length} is ${total})` : ""}.` };
  if (size.kind === "marks" && total > MAX_SET_MARKS) return { ok: false, error: `A practice set holds at most ${MAX_SET_MARKS} marks${perUnit ? ` (${perUnit} from each of ${selection.units.length} is ${total})` : ""}.` };

  // The builder's own pool: route (Core/Extended only), years, then topics (main topic only).
  const routed = supportsCourseRoute(bank) && !routeConfigFor(bank)?.hidesPaperFilter;
  const route = routed ? input.route : "all";
  const inRoute = (paper: number) => route === "all" || matchesCourseRoute(deriveCourseRoute(bank, paper), route);
  const basePool = questions.filter((question) => inRoute(question.paper) && (!input.yearFrom || question.year >= input.yearFrom) && (!input.yearTo || question.year <= input.yearTo));
  const pool = selection.units.length ? basePool.filter((question) => selection.units.some((unit) => unit.match(question))) : basePool;
  if (input.paper !== undefined && !questions.some((question) => question.paper === input.paper && inRoute(question.paper))) {
    return { ok: false, error: `${subjectName} has no Paper ${input.paper}${route !== "all" ? ` in the ${route} route` : ""}.` };
  }
  const paperPool = input.paper !== undefined ? pool.filter((question) => question.paper === input.paper) : pool;
  if (!paperPool.length) return { ok: false, error: "No questions match those choices. Widen the years or topics." };

  const target: DraftTarget = input.paper !== undefined
    ? { kind: "papers", targets: [{ paper: input.paper, mode: size.kind, amount: size.amount }] }
    : { kind: size.kind, amount: total };
  let draft: { ids: string[]; totalMarks: number };
  if (perUnit) {
    // Each unit gets its own questions, never shared, so "10 from each" really gives each its 10. Shared questions are
    // shared out jointly, so the order the units were named in never decides whether the set can be made.
    const allocated = allocatePerUnit(selection.units, pool, size.kind, perUnit, input.seed);
    if (!allocated.ok) {
      const unitPool = pool.filter((question) => allocated.short.match(question));
      const marks = unitPool.reduce((sum, question) => sum + (question.marks ?? 0), 0);
      return { ok: false, error: `${allocated.short.label} has ${unitPool.length} questions (${marks} marks) that aren't needed by the other picks, so ${perUnit} ${size.kind} from it can't be met exactly. Offer fewer from each, or wider years.` };
    }
    draft = allocated.draft;
  } else {
    const whole = reconcileDraft([], pool, target, input.seed, false);
    if (!whole.exact || !whole.ids.length) {
      const available = paperPool.length;
      const marks = paperPool.reduce((sum, question) => sum + (question.marks ?? 0), 0);
      return { ok: false, error: `Only ${available} matching questions (${marks} marks) exist, so ${size.amount} ${size.kind} can't be met exactly. Offer a smaller set or wider choices.` };
    }
    draft = whole;
  }
  const labels = selection.units.map((unit) => unit.label);

  const byId = new Map(questions.map((question) => [question.id, question]));
  const chosen = draft.ids.map((id) => byId.get(id)!).filter(Boolean);
  const years = chosen.map((question) => question.year);
  // The builder keeps a linked question only while its topic filters admit it. A subtopic with no builder node is
  // linked through sections, so the link names every section a picked question sits in, not just the commonest ones.
  const keys = linkKeys(topicIndex, selection.keys, draft.ids);
  const query = serializeBuilderState({
    bank, route, ...(input.yearFrom ? { from: input.yearFrom } : {}), ...(input.yearTo ? { to: input.yearTo } : {}),
    // The chosen questions go in the link too: the builder keeps listed questions as they are, so it shows exactly
    // this set (its first draft runs before the link's topics apply, so the seed alone could pick differently).
    selection: keys, target, seed: input.seed, ids: draft.ids, removed: [], reordered: false, partial: false,
  });
  // Replays the builder on the link: if it would show a different set, say so rather than describe the wrong one.
  if (!replaysExactly(query, topicIndex, basePool, draft)) {
    return { ok: false, error: "That set can't be opened exactly in the paper builder. Try fewer topics or a smaller set." };
  }
  const first = input.yearFrom ?? Math.min(...years), last = input.yearTo ?? Math.max(...years);
  const span = input.yearFrom || input.yearTo ? (first === last ? String(first) : `${first}–${last}`) : "";
  const label = [
    `${chosen.length} ${chosen.length === 1 ? "question" : "questions"}`,
    labels.length ? labels.slice(0, 2).join(", ") + (labels.length > 2 ? "…" : "") : subjectName,
    input.paper !== undefined ? `Paper ${input.paper}` : "",
    span,
    `${draft.totalMarks} marks`,
  ].filter(Boolean).join(" · ");
  return {
    ok: true,
    path: `/worksheets/build?${query}`,
    label,
    questions: chosen.length,
    marks: draft.totalMarks,
    years: [Math.min(...years), Math.max(...years)],
    papers: [...new Set(chosen.map((question) => question.paper))].sort((a, b) => a - b),
  };
}

import { closestMarks, examOrder, shuffled, type PaperCandidate } from "@/lib/paper-builder";

export { examOrder };
export const MAX_DRAFT_QUESTIONS = 50;
export type PaperDraftTarget = { paper: number; mode: "questions" | "marks"; amount: number };
export type DraftTarget =
  | { kind: "questions"; amount: number }
  | { kind: "marks"; amount: number }
  | { kind: "papers"; targets: PaperDraftTarget[] };
export type DraftResult = { ids: string[]; totalMarks: number; exact: boolean; shortBy: number };

const marksOf = (questions: readonly PaperCandidate[]) => questions.reduce((sum, question) => sum + (question.marks ?? 0), 0);
const paperSeed = (seed: number, paper: number) => (seed ^ Math.imul(paper, 2654435761)) >>> 0;

/** Fill one target from a pool, keeping what is already chosen. Returns the questions and the shortfall. */
function fill(kept: PaperCandidate[], pool: readonly PaperCandidate[], mode: "questions" | "marks", amount: number, seed: number, room: number) {
  // Questions trimmed below are free to come back, so the pool to top up from is worked out after trimming.
  const restAfter = (result: readonly PaperCandidate[]) => {
    const chosen = new Set(result.map((question) => question.id));
    return shuffled(pool.filter((question) => !chosen.has(question.id)), seed);
  };
  if (mode === "questions") {
    const wanted = Math.min(amount, room);
    const result = kept.slice(0, wanted);
    for (const question of restAfter(result)) { if (result.length >= wanted) break; result.push(question); }
    return { result, shortBy: amount - result.length };
  }
  const attempt = (start: PaperCandidate[]) => {
    const result = start.slice(0, room);
    while (result.length && marksOf(result) > amount) result.pop();
    const need = amount - marksOf(result);
    // The exact total when one exists, otherwise the closest total under it.
    if (need > 0 && result.length < room) result.push(...closestMarks(restAfter(result), need, room - result.length));
    return { result, shortBy: amount - marksOf(result) };
  };
  const first = attempt(kept);
  if (first.shortBy === 0 || !kept.length) return first;
  // Keeping every earlier pick can make the target unreachable when a different set hits it: release picks from the
  // end, one at a time, and take the first selection that lands exactly (fewest changes).
  for (let count = Math.min(kept.length, room) - 1; count >= 0; count -= 1) {
    const retry = attempt(kept.slice(0, count));
    if (retry.shortBy === 0) return retry;
  }
  return first;
}

/** Keep the questions that still fit the choices, then trim or top up to the target. */
export function reconcileDraft(current: readonly string[], pool: readonly PaperCandidate[], target: DraftTarget, seed: number, manualOrder: boolean): DraftResult {
  const byId = new Map(pool.map((question) => [question.id, question]));
  const kept = current.map((id) => byId.get(id)).filter((question): question is PaperCandidate => Boolean(question));
  let chosen: PaperCandidate[] = [];
  let shortBy = 0;
  if (target.kind === "papers") {
    for (const { paper, mode, amount } of [...target.targets].sort((a, b) => a.paper - b.paper)) {
      const filled = fill(kept.filter((question) => question.paper === paper), pool.filter((question) => question.paper === paper),
        mode, amount, paperSeed(seed, paper), MAX_DRAFT_QUESTIONS - chosen.length);
      chosen.push(...filled.result);
      shortBy += filled.shortBy;
    }
  } else {
    const filled = fill(kept, pool, target.kind, target.amount, seed, MAX_DRAFT_QUESTIONS);
    chosen = filled.result;
    shortBy = filled.shortBy;
  }
  if (manualOrder) {
    const picked = new Set(chosen.map((question) => question.id));
    const keptIds = new Set(kept.map((question) => question.id));
    chosen = [...kept.filter((question) => picked.has(question.id)), ...chosen.filter((question) => !keptIds.has(question.id))];
  } else chosen = examOrder(chosen);
  return { ids: chosen.map((question) => question.id), totalMarks: marksOf(chosen), exact: shortBy === 0, shortBy };
}

/** Another matching question for this slot: same marks first for a marks target, then same topic, then same paper. */
export function swapCandidate(paperIds: readonly string[], id: string, pool: readonly PaperCandidate[], target: DraftTarget, seed: number): string | null {
  const outgoing = pool.find((question) => question.id === id);
  if (!outgoing) return null;
  const inPaper = new Set(paperIds);
  let candidates = pool.filter((question) => !inPaper.has(question.id));
  if (target.kind === "papers") candidates = candidates.filter((question) => question.paper === outgoing.paper);
  const marksTarget = target.kind === "marks" || (target.kind === "papers" && target.targets.some((item) => item.paper === outgoing.paper && item.mode === "marks"));
  const tiers = [
    ...(marksTarget ? [(question: PaperCandidate) => question.marks === outgoing.marks] : []),
    (question: PaperCandidate) => question.primaryTopic === outgoing.primaryTopic,
    (question: PaperCandidate) => question.paper === outgoing.paper,
    () => true,
  ];
  for (const tier of tiers) {
    const options = candidates.filter(tier);
    if (options.length) return shuffled(options, seed)[0].id;
  }
  return null;
}

/** Removing a question shrinks the target, so the live paper does not simply refill the gap. */
export function lowerTarget(target: DraftTarget, removed: PaperCandidate): DraftTarget {
  const marks = removed.marks ?? 0;
  if (target.kind === "questions") return { kind: "questions", amount: Math.max(0, target.amount - 1) };
  if (target.kind === "marks") return { kind: "marks", amount: Math.max(0, target.amount - marks) };
  return {
    kind: "papers",
    targets: target.targets
      .map((item) => item.paper !== removed.paper ? item : { ...item, amount: Math.max(0, item.amount - (item.mode === "questions" ? 1 : marks)) })
      .filter((item) => item.amount > 0),
  };
}

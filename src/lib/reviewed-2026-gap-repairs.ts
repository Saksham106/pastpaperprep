import repairs from "@/data/reviewed-2026-gap-repairs.json";
import type { BankSlug } from "@/lib/banks";

type ImageRepair = { bank: string; id: string; oldPaths: string[]; appendPaths: string[]; sourceQuestionId: string; reason: string };
type TextRepair = { bank: string; id: string; oldTextFingerprint: string; oldTextSha256: string; replacements: { from: string; to: string; count: number }[]; reason: string };

/** FNV-1a, as the 0654 additive overlay uses: synchronous and safe in the browser. Tests also pin SHA-256. */
function textFingerprint(text: string): string {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
  return hash.toString(16);
}

const key = (bank: string, id: string) => `${bank}\u0000${id}`;
const imageRepairs = new Map((repairs.questionImages as ImageRepair[]).map((entry) => [key(entry.bank, entry.id), entry]));
const textRepairs = new Map((repairs.accessibleText as TextRepair[]).map((entry) => [key(entry.bank, entry.id), entry]));
if (repairs.schema !== "reviewed-2026-gap-repairs-v1" || imageRepairs.size !== repairs.questionImages.length || textRepairs.size !== repairs.accessibleText.length) {
  throw new Error("Reviewed 2026 gap repairs: invalid or duplicate entries");
}

/**
 * Reviewed 2026 gap-paper repairs (PR #593 review): a question that needs a reference page the booklet prints once
 * (0654 Paper 6 Q4 and the Notes for use in qualitative analysis, which segmentation attached to Q6) gets that same
 * stored crop appended. Bound to the exact raw path list; a stale list fails closed. Other questions are unchanged.
 */
export function reviewed2026GapQuestionPaths(bank: BankSlug, questionId: string, paths: readonly string[]): string[] {
  const entry = imageRepairs.get(key(bank, questionId));
  if (!entry) return [...paths];
  if (JSON.stringify(paths) !== JSON.stringify(entry.oldPaths) || !entry.appendPaths.length || entry.appendPaths.some((path) => paths.includes(path))) {
    throw new Error(`Reviewed 2026 gap crop repair disagrees with ${bank}:${questionId}`);
  }
  return [...paths, ...entry.appendPaths];
}

/**
 * Served transcript repairs for printed symbols the PDF text layer lost (a tick extracted as "3", fraction bars,
 * an exponent, an assignment arrow, flowchart shapes). Bound to the raw text's fingerprint (SHA-256 in tests); each
 * replacement must occur exactly as often as reviewed, so any drift fails closed.
 */
export function reviewed2026GapText(bank: BankSlug, questionId: string, text: string): string {
  const entry = textRepairs.get(key(bank, questionId));
  if (!entry) return text;
  if (textFingerprint(text) !== entry.oldTextFingerprint) {
    throw new Error(`Reviewed 2026 gap text repair disagrees with ${bank}:${questionId}`);
  }
  let repaired = text;
  for (const { from, to, count } of entry.replacements) {
    if (repaired.split(from).length - 1 !== count) throw new Error(`Reviewed 2026 gap text repair count drift ${bank}:${questionId}`);
    repaired = repaired.split(from).join(to);
  }
  return repaired;
}

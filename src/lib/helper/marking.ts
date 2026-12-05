// Browser-safe: reads the score line the helper puts first in a marking reply.

/** Reads "Mark: X / Y" off the start of a marking reply, for analytics. */
export function parseMarkLine(text: string): { score: number; total: number } | null {
  const match = /^\s*\**\s*Mark:\s*(\d{1,3}(?:\.\d)?)\s*\/\s*(\d{1,3})\b/i.exec(text);
  if (!match) return null;
  const score = Number(match[1]);
  const total = Number(match[2]);
  return Number.isFinite(score) && Number.isFinite(total) && total > 0 && score <= total ? { score, total } : null;
}

export type MarkPoint = { earned: boolean; code?: string; part?: string };

const POINT_LINE = /^\s*(?:[-*•]\s*)?(?:\*\*)?\s*([✓✔✗✘❌])\s*(?:\*\*)?\s*(.*)$/u;
// Mark codes as mark schemes print them: M1, A1, B2, dM1, M1dep, C1, SC1, ft-style suffixes are left off.
const CODE = /^(?:\*\*)?((?:d|dep\s*)?[A-Z]{1,2}\d{1,2}(?:\s*dep)?)\b/;
const PART = /\(([a-z]{1,2}|[ivx]{1,4})\)(?:\s*\(([ivx]{1,4})\))?/;
/** A cap on stored points: a real question has well under this many. */
export const MAX_MARK_POINTS = 60;

/**
 * Pepper's marking reply as a score: the "Mark: X / Y" line plus one point per ✓/✗ line ("✗ A1 (b) wrong sign").
 * Null without a valid score line. The points are kept as written; the score line is the authority.
 */
export function parseMarkReply(text: string): { earned: number; available: number; points: MarkPoint[] } | null {
  const mark = parseMarkLine(text);
  if (!mark) return null;
  const points: MarkPoint[] = [];
  for (const line of text.split("\n").slice(1)) {
    const match = POINT_LINE.exec(line);
    if (!match) continue;
    const rest = match[2].trim();
    const code = CODE.exec(rest)?.[1]?.replace(/\s+/g, "");
    const part = PART.exec(rest);
    points.push({
      earned: match[1] === "✓" || match[1] === "✔",
      ...(code ? { code } : {}),
      ...(part ? { part: part[2] ? `${part[1]}(${part[2]})` : part[1] } : {}),
    });
    if (points.length >= MAX_MARK_POINTS) break;
  }
  return { earned: mark.score, available: mark.total, points };
}

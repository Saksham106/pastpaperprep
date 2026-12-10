import type { BankSlug } from "@/lib/banks";
import * as rule from "@/lib/mcq-papers.mjs";

// Client-safe: which papers are multiple choice. The rule lives in mcq-papers.mjs so the public bank index
// (scripts/generate-bank-index.mjs) applies exactly the same one. Answer letters stay server-only in mcq-answer-letters.ts.

export const MCQ_ANSWER_BANKS = rule.MCQ_ANSWER_BANKS as readonly BankSlug[];

export function isMcqAnswerBank(bank: string): bank is BankSlug {
  return rule.isMcqAnswerBank(bank);
}

/** `format` is only known on raw rows; CBSE rows without it never count. */
export function isMcqRow(bank: BankSlug, raw: { marks?: unknown; component?: unknown; format?: unknown }): boolean {
  return rule.isMcqRow(bank, raw);
}

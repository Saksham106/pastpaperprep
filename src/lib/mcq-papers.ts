import type { BankSlug } from "@/lib/banks";
import { CBSE_BANKS } from "@/lib/cbse";

// Client-safe: which papers are multiple choice. Answer letters stay server-only in mcq-answer-letters.ts.

/**
 * Banks with multiple-choice papers, and the components that hold them. A row is MCQ only when
 * its own data says so: a one-mark question on one of these components (IGCSE sciences papers
 * 1–2, 0455 Paper 1, IB sciences Paper 1/1A). IB Paper 1B, IB Paper 3 one-markers, 0606 and
 * every maths or IB Economics paper never qualify.
 */
const MCQ_COMPONENTS: Partial<Record<BankSlug, (component: string) => boolean>> = {
  "igcse-biology-0610": (component) => /^[12]\d$/.test(component),
  "igcse-chemistry-0620": (component) => /^[12]\d$/.test(component),
  "igcse-physics-0625": (component) => /^[12]\d$/.test(component),
  "igcse-coordinated-sciences-0654": (component) => /^[12]\d$/.test(component),
  "igcse-economics-0455": (component) => component === "P1",
  "ib-biology-hl": (component) => component === "P1" || component === "P1A",
  "ib-biology-sl": (component) => component === "P1" || component === "P1A",
  "ib-chemistry-hl": (component) => component === "P1" || component === "P1A",
  "ib-chemistry-sl": (component) => component === "P1" || component === "P1A",
  "ib-physics-hl": (component) => component === "P1" || component === "P1A",
  "ib-physics-sl": (component) => component === "P1" || component === "P1A",
  // A Level Physics 9702: Paper 1 (components 11-14) is the multiple-choice paper.
  "a-level-physics-9702": (component) => /^1\d$/.test(component),
  // A Level Chemistry 9701: likewise Paper 1 (components 11-14).
  "a-level-chemistry-9701": (component) => /^1\d$/.test(component),
  // A Level Biology 9700: likewise Paper 1 (components 11-14).
  "a-level-biology-9700": (component) => /^1\d$/.test(component),
  // A Level Economics 9708: Paper 1 (AS, components 11-14) and Paper 3 (A Level, 31-34) are multiple choice.
  "a-level-economics-9708": (component) => /^[13]\d$/.test(component),
};

/**
 * CBSE banks: a CBSE "component" is a set code ("55/1/1"), so a row is MCQ when its own `format` says so (Section A
 * multiple choice, including Assertion-Reason), at one mark.
 */
const MCQ_FORMAT_BANKS: ReadonlySet<string> = new Set(CBSE_BANKS);

export const MCQ_ANSWER_BANKS = [...Object.keys(MCQ_COMPONENTS), ...MCQ_FORMAT_BANKS] as BankSlug[];

export function isMcqAnswerBank(bank: string): bank is BankSlug {
  return Object.hasOwn(MCQ_COMPONENTS, bank) || MCQ_FORMAT_BANKS.has(bank);
}

/** `format` is only known on raw rows; CBSE rows without it never count. */
export function isMcqRow(bank: BankSlug, raw: { marks?: unknown; component?: unknown; format?: unknown }): boolean {
  if (MCQ_FORMAT_BANKS.has(bank)) return raw.marks === 1 && raw.format === "multiple_choice";
  const component = MCQ_COMPONENTS[bank];
  return Boolean(component) && raw.marks === 1 && typeof raw.component === "string" && component!(raw.component);
}

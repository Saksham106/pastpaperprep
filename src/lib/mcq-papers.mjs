// Which questions are multiple choice: the single rule for the app (src/lib/mcq-papers.ts re-exports it with types)
// and the public bank index (scripts/generate-bank-index.mjs), so both carry the same `multipleChoice` flag.
// Client-safe. Answer letters stay server-only in mcq-answer-letters.ts.

/**
 * Banks with multiple-choice papers, and the components that hold them. A row is MCQ only when its own data says
 * so: a one-mark question on one of these components (IGCSE sciences papers 1–2, 0455 Paper 1, IB sciences Paper
 * 1/1A, A Level sciences Paper 1, 9708 Papers 1 and 3). IB Paper 1B, IB Paper 3 one-markers, 0606 and every maths or
 * IB Economics paper never qualify.
 * @type {Readonly<Record<string, (component: string) => boolean>>}
 */
const MCQ_COMPONENTS = Object.freeze({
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
});

/**
 * CBSE banks (the same list as CBSE_BANKS in src/lib/cbse.ts; a test keeps them equal). A CBSE "component" is a set
 * code ("55/1/1"), so a row is MCQ when its own `format` says so (Section A multiple choice, including
 * Assertion-Reason), at one mark.
 */
const MCQ_FORMAT_BANKS = Object.freeze(["cbse-10-maths", "cbse-10-science", "cbse-12-physics", "cbse-12-chemistry", "cbse-12-maths", "cbse-12-biology", "cbse-12-economics", "cbse-12-accountancy"]);

export const MCQ_FORMAT_BANK_LIST = MCQ_FORMAT_BANKS;
export const MCQ_ANSWER_BANKS = Object.freeze([...Object.keys(MCQ_COMPONENTS), ...MCQ_FORMAT_BANKS]);

/** @param {string} bank */
export function isMcqAnswerBank(bank) {
  return Object.hasOwn(MCQ_COMPONENTS, bank) || MCQ_FORMAT_BANKS.includes(bank);
}

/**
 * `format` is only known on raw rows; CBSE rows without it never count.
 * @param {string} bank
 * @param {{ marks?: unknown, component?: unknown, format?: unknown }} raw
 * @returns {boolean}
 */
export function isMcqRow(bank, raw) {
  if (MCQ_FORMAT_BANKS.includes(bank)) return raw.marks === 1 && raw.format === "multiple_choice";
  const component = Object.hasOwn(MCQ_COMPONENTS, bank) ? MCQ_COMPONENTS[bank] : undefined;
  return Boolean(component) && raw.marks === 1 && typeof raw.component === "string" && component(raw.component);
}

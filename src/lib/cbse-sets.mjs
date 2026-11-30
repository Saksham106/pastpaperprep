// CBSE set membership. A question printed in several sets (another set of the same exam, or Class 10 Maths' other level)
// is one canonical row; its other printings are alias ids (src/data/question-id-aliases.json). The Set, Year and Session
// filters must find it under every printing, so each canonical row carries the other sets it appears in (`alsoIn`).
// Plain .mjs so the bank-index generator and the app share it.

/** Set-code prefix per bank and level digit (Class 10 Maths: 1 = Standard 30/…, 2 = Basic 430/…). */
const SET_PREFIXES = Object.freeze({
  "cbse-10-maths": { 1: "30", 2: "430" },
  "cbse-10-science": { 1: "31" },
  "cbse-12-physics": { 1: "55" },
  "cbse-12-chemistry": { 1: "56" },
  "cbse-12-biology": { 1: "57" },
  "cbse-12-maths": { 1: "65" },
  "cbse-12-economics": { 1: "58" },
  // Accountancy prints each set once per route paper (1 Financial Statements, 2 Computerised Accounting): same set code.
  "cbse-12-accountancy": { 1: "67", 2: "67" },
});
const SESSIONS = Object.freeze({ m: "Main", c: "Compartment", e: "Second exam" });

/**
 * The year, session, set and paper of a CBSE question id ("cbse10m-2025-m-211-q29" -> 2025, Main, 430/1/1, paper 2:
 * Class 10 Maths Basic), or null. The paper is the level digit (Standard 1, Basic 2; 1 for one-paper banks).
 * @param {string} bank
 * @param {string} id
 * @returns {{ year: number, session: string, zone: string, paper: number } | null}
 */
export function cbseSetOfQuestionId(bank, id) {
  const prefixes = SET_PREFIXES[bank];
  const match = /^cbse\d{2}[a-z]+-(\d{4})-([mce])-([12])([0-9a-z])([0-9a-z])-q\d+(?:-or)?$/.exec(id);
  const prefix = match && prefixes?.[match[3]];
  if (!match || !prefix) return null;
  return { year: Number(match[1]), session: SESSIONS[match[2]], zone: `${prefix}/${match[4].toUpperCase()}/${match[5]}`, paper: Number(match[3]) };
}

const reverseCache = new WeakMap();
/** @param {Record<string, string>} block alias id -> canonical id */
function aliasesByCanonical(block) {
  let reverse = reverseCache.get(block);
  if (!reverse) {
    reverse = new Map();
    for (const [alias, canonical] of Object.entries(block)) reverse.set(canonical, [...(reverse.get(canonical) ?? []), alias]);
    reverseCache.set(block, reverse);
  }
  return reverse;
}

/**
 * The other sets a canonical CBSE question is printed in, from its alias ids: unique, in year/session/set order, without
 * the row's own set. Empty for other banks and for questions printed once. Throws on an alias id it cannot read, so the
 * index never silently drops a printing.
 * @param {string} bank
 * @param {{ id: string, year: number, session: string, zone: string }} question
 * @param {Record<string, string> | undefined} aliasBlock the bank's alias ids (alias -> canonical)
 * @returns {{ year: number, session: string, zone: string, paper: number }[]}
 */
export function cbseAlsoIn(bank, question, aliasBlock) {
  if (!SET_PREFIXES[bank] || !aliasBlock) return [];
  const own = `${question.year}|${question.session}|${question.zone}`;
  const seen = new Map();
  for (const alias of aliasesByCanonical(aliasBlock).get(question.id) ?? []) {
    const set = cbseSetOfQuestionId(bank, alias);
    if (!set) throw new Error(`${bank}: cannot read the set of alias ${alias}`);
    const key = `${set.year}|${set.session}|${set.zone}`;
    if (key !== own) seen.set(key, set);
  }
  return [...seen.values()].sort((a, b) => a.year - b.year || a.session.localeCompare(b.session) || a.zone.localeCompare(b.zone, undefined, { numeric: true }));
}

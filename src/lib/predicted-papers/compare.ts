import type { AnswerSpec, Board, PredictedQuestion } from './types';

/** What the blind solver sees: the question only. No answers, scheme or worked solution. */
export type SolverPacket = { number: number; stem: string; diagramPng: string | null; parts: { label: string; text: string; marks: number }[]; calculator: boolean; packetId?: string };
export type SolverAnswer = { label: string; answer: string };
export type Agreement = 'agree' | 'disagree' | 'needs-sympy' | 'not-checkable';

export function toSolverPacket(q: PredictedQuestion, diagramPng: string | null, calculator: boolean): SolverPacket {
  return { number: q.number, stem: q.stem, diagramPng, parts: q.parts.map(({ label, text, marks }) => ({ label, text, marks })), calculator };
}

const SUPERSCRIPT: Record<string, string> = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
const VULGAR: Record<string, string> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };

/** Canonical text: LaTeX and Unicode maths folded to plain ASCII, spaces and `$` removed, lower case. */
export function canonical(raw: string): string {
  let s = raw.trim().replace(/\$/g, '').replace(/−/g, '-').replace(/\\left|\\right|\\,|\\!|\\;/g, '');
  s = s.replace(/(\d)([½¼¾⅓⅔])/g, (_, d, f) => `(${d}+${VULGAR[f]})`).replace(/[½¼¾⅓⅔]/g, f => VULGAR[f]);
  s = s.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, run => `^${[...run].map(c => SUPERSCRIPT[c]).join('')}`);
  s = s.replace(/\\begin\{[pb]matrix\}([\s\S]*?)\\end\{[pb]matrix\}/g, (_, body: string) => `(${body.split(/\\\\/).map(x => x.trim()).join(',')})`);
  s = s.replace(/\\(?:mathbf|boldsymbol|bm|vec|overrightarrow|underline)\{([^{}]*)\}/g, '$1').replace(/\\pm|±/g, '±');
  s = s.replace(/√\s*(\d+(?:\.\d+)?|\([^()]*\)|[a-z])/g, (_, r) => `sqrt(${r.replace(/^\((.*)\)$/, '$1')})`);
  for (let i = 0; i < 3; i++) s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)');
  s = s.replace(/\\times|\\cdot|×|·/g, '*').replace(/\\pi|π/g, 'pi').replace(/\\%/g, '%').replace(/\\degree|\^\\circ|\^\{\\circ\}|\\circ/g, '°');
  s = s.replace(/(\d)\s*x\s*10\s*\^/gi, '$1*10^');
  s = s.replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
  s = s.replace(/[{}]/g, '').replace(/\s+/g, '').toLowerCase();
  s = s.replace(/\((-?\d+(?:\.\d+)?)\)/g, '$1');
  return s;
}

const ASSIGNMENT = /^([a-z][a-z0-9]*)=(?!=)/;
const UNIT = /^(°|deg|degrees|%|[a-z]{1,5}(\^?[23])?(\/[a-z]{1,4}(\^?[23])?)?)$/;

/** Splits "x=3" into ['x', '3']; no variable gives [null, text]. */
function splitAssignment(text: string): [string | null, string] {
  const m = ASSIGNMENT.exec(text);
  return m ? [m[1], text.slice(m[0].length)] : [null, text];
}

/** Numeric value of a canonical answer (plain numbers, fractions, standard form, sqrt, pi), ignoring a trailing unit; null if not numeric. */
export function numericValue(text: string): number | null {
  const [, value] = splitAssignment(text);
  const m = /^([-+0-9.*/^()]|sqrt|pi)+/.exec(value);
  if (!m) return null;
  const rest = value.slice(m[0].length);
  if (rest && !UNIT.test(rest)) return null;
  const expr = m[0].replace(/sqrt(\d+(?:\.\d+)?)/g, 'sqrt($1)').replace(/(\d)(sqrt|pi|\()/g, '$1*$2').replace(/\)(\d|sqrt|pi|\()/g, ')*$1').replace(/\^/g, '**').replace(/sqrt/g, 'Math.sqrt').replace(/pi/g, 'Math.PI');
  if (!/^[-+0-9.*/()\sMathsqrtPI]+$/.test(expr)) return null;
  try {
    const v = Function(`"use strict"; return (${expr});`)() as unknown;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const roundSf = (v: number, sf: number) => (v === 0 ? 0 : Number(v.toPrecision(sf)));
const roundDp = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;
function sigFigs(text: string): number {
  const digits = (/[0-9.]+/.exec(splitAssignment(text)[1])?.[0] ?? '').replace('.', '').replace(/^0+/, '');
  return digits.length;
}
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Default accuracy when a question doesn't state one: Cambridge and IB accept 3 significant figures of a longer value. */
function numbersAgree(expected: number, gotText: string, sf?: number, dp?: number): boolean {
  const got = numericValue(gotText);
  if (got === null) return false;
  if (sf !== undefined) return roundSf(got, sf) === roundSf(expected, sf);
  if (dp !== undefined) return roundDp(got, dp) === roundDp(expected, dp);
  // The 3 s.f. allowance only applies when the key itself is longer than 3 s.f.; a round key (142, 1250) must be matched exactly.
  return close(got, expected) || (roundSf(expected, 3) !== expected && sigFigs(gotText) >= 3 && roundSf(got, 3) === roundSf(expected, 3));
}

/** Units a solver may append to an exact answer ("4√5 cm", "36π − 72 cm²"). */
const TRAILING_UNIT = /(mm|cm|km|m|kg|g|ml|l)(\^[23])?$|°$|degrees$/;

const PLAIN_NUMBER = /^-?(\d+(\.\d+)?(\*10\^-?\d+)?|\d+\/\d+)$/;

function itemsAgree(expected: string, got: string): boolean {
  const [ev, eText] = splitAssignment(canonical(expected));
  const [gv, gText] = splitAssignment(canonical(got));
  if (ev && gv && ev !== gv) return false;
  if (eText === gText || (TRAILING_UNIT.test(gText) && !TRAILING_UNIT.test(eText) && gText.replace(TRAILING_UNIT, '') === eText)) return true;
  const e = numericValue(eText);
  return e !== null && PLAIN_NUMBER.test(eText) && numbersAgree(e, gText);
}

/** Splits a list answer on commas, semicolons, "or", "and" and new lines, keeping coordinate pairs like (1, 2) whole. */
function splitItems(text: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = '';
  for (const piece of text.split(/(\(|\)|,|;|\bor\b|\band\b|\n)/i)) {
    if (piece === '(') depth += 1;
    if (piece === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && /^(,|;|or|and|\n)$/i.test(piece)) { items.push(current); current = ''; } else current += piece;
  }
  items.push(current);
  return items.map(s => s.trim()).filter(Boolean);
}

/** Whether the blind solver's final answer matches the mark scheme's answer for one part. */
export function answersAgree(expected: AnswerSpec, got: string, _board: Board): Agreement {
  if (expected.kind === 'show' || expected.kind === 'drawing') return 'not-checkable';
  if (/^\s*problem\b/i.test(got)) return 'disagree';
  const g = canonical(got);
  switch (expected.kind) {
    case 'number':
      return numbersAgree(expected.value, g, expected.sf, expected.dp) ? 'agree' : 'disagree';
    case 'exact':
      return [expected.value, ...(expected.accept ?? [])].some(v => itemsAgree(v, got)) ? 'agree' : 'disagree';
    case 'expression': {
      // One expression only: a list ("x = 3 or x = -2") or a different variable on the left never agrees.
      if (splitItems(got).length > 1 || (g.match(/=/g) ?? []).length > 1) return 'disagree';
      const [ev, eText] = splitAssignment(canonical(expected.value));
      const [gv, gText] = splitAssignment(g);
      if (ev && gv && ev !== gv) return 'disagree';
      return eText === gText ? 'agree' : 'needs-sympy';
    }
    case 'set': {
      const items = splitItems(got);
      if (items.length !== expected.values.length) return 'disagree';
      const left = [...items];
      for (const value of expected.values) {
        const i = left.findIndex(item => itemsAgree(value, item));
        if (i < 0) return 'disagree';
        left.splice(i, 1);
      }
      return 'agree';
    }
  }
}

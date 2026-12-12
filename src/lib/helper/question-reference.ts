// Rules before AI: a student who names one exact past-paper question ("2026 May paper 2 TZ1 question 3", "0625/42/M/J/24
// Q5") gets that question attached, with its mark scheme and worked explanation, instead of a guess. When the name fits
// several questions, Pepper asks for the one missing piece (time zone, variant, session...) rather than picking.

/** The few fields of a question the rules match on (a subset of UnifiedQuestion). */
export type ReferenceQuestion = {
  id: string;
  year: number;
  session: string;
  paper: number;
  zone: string;
  component: string;
  number: number;
  option?: string;
};

export type QuestionReference = {
  /** Cambridge syllabus code ("0625"): names the subject, so it outranks the bank on screen. */
  syllabus?: string;
  year?: number;
  session?: SessionGroup;
  /** Cambridge component with its variant, e.g. "42". */
  component?: string;
  /** A paper without its variant, e.g. "2" or IB's "1a". */
  paper?: string;
  /** "tz1" or "variant 2", lower case without spaces. */
  zone?: string;
  number?: number;
  /** IB Paper 3 option, set only from the answer to "which option?". */
  option?: string;
};

type SessionGroup = "feb-march" | "may-june" | "oct-nov";
type AskField = "year" | "session" | "paper" | "zone" | "option";

export type ReferenceMatch<Q extends ReferenceQuestion> =
  | { kind: "one"; question: Q }
  | { kind: "ask"; field: AskField; options: string[]; reply: string }
  | { kind: "none" };

/** Opens every clarifying question, so the next message can be read as its answer. */
export const ASK_PREFIX = "To pull up that exact question,";

const SESSION_WORDS: Array<[RegExp, SessionGroup]> = [
  [/\b(?:feb(?:ruary)?|mar(?:ch)?|f\s*\/\s*m)\b/, "feb-march"],
  // "may" only as a month, not "may I ask" or "maybe".
  [/\b(?:may(?!\s+(?:i|be|have|not|need|want|help|we|you|get|say)\b)|june?|m\s*\/\s*j|summer)\b/, "may-june"],
  [/\b(?:oct(?:ober)?|nov(?:ember)?|o\s*\/\s*n|winter)\b/, "oct-nov"],
];
const SESSION_LETTER: Record<string, SessionGroup> = { m: "feb-march", s: "may-june", w: "oct-nov" };

/** Reads a question reference out of free text. Null unless it names a question number plus a year or paper. */
export function parseQuestionReference(input: string): QuestionReference | null {
  // "2026may" and "may2026" are typed glued together; split years from words so the rules below see them.
  let text = ` ${input.toLowerCase().replace(/\b(20\d{2})(?=[a-z])/g, "$1 ").replace(/([a-z])(20\d{2})\b/g, "$1 $2").replace(/\s+/g, " ")} `;
  const ref: QuestionReference = {};
  const take = (pattern: RegExp) => {
    const match = pattern.exec(text);
    if (match) text = text.replace(match[0], " ");
    return match;
  };

  // Cambridge codes: 0625/42/M/J/24 and 0625_s24_qp_42.
  const slash = take(/\b(\d{4})\s*\/\s*(\d{2})\s*\/\s*(f\s*\/?\s*m|m\s*\/?\s*j|o\s*\/?\s*n)\s*\/\s*(\d{2})\b/);
  if (slash) {
    ref.syllabus = slash[1];
    ref.component = slash[2];
    ref.session = ({ f: "feb-march", m: "may-june", o: "oct-nov" } as const)[slash[3][0] as "f" | "m" | "o"];
    ref.year = 2000 + Number(slash[4]);
  }
  const file = take(/\b(\d{4})_([msw])(\d{2})_(?:qp|ms)_(\d{2})\b/);
  if (file) {
    ref.syllabus = file[1];
    ref.session = SESSION_LETTER[file[2]];
    ref.year = 2000 + Number(file[3]);
    ref.component = file[4];
  }

  if (!ref.syllabus) {
    const code = take(/\b([09]\d{3})\b/);
    if (code) ref.syllabus = code[1];
  }

  const question = take(/\b(?:question|ques|qn|qu|q)\s*(?:no\.?|number|#)?\s*\.?\s*(\d{1,2})(?:\s*\(?[a-h]\)?)?\b/);
  if (question) ref.number = Number(question[1]);

  ref.year ??= (() => {
    const year = take(/\b(20[0-3]\d)\b/);
    if (year) return Number(year[1]);
    const short = take(/\b([msw])(\d{2})\b/);
    if (short) { ref.session = SESSION_LETTER[short[1]]; return 2000 + Number(short[2]); }
    return undefined;
  })();
  if (!ref.session) {
    for (const [pattern, group] of SESSION_WORDS) {
      if (pattern.test(text)) { ref.session = group; break; }
    }
  }

  const zone = take(/\b(?:tz|time\s*zone)\s*([0-3])\b/);
  if (zone) ref.zone = `tz${zone[1]}`;
  const variant = take(/\bvariant\s*([1-4])\b/);
  if (variant) ref.zone = `variant${variant[1]}`;

  if (!ref.component) {
    const paper = take(/\b(?:paper|p)\s*(\d)\s*([ab]|[1-4])?\b/);
    if (paper) {
      if (paper[2] && /\d/.test(paper[2])) ref.component = `${paper[1]}${paper[2]}`;
      else ref.paper = `${paper[1]}${paper[2] ?? ""}`;
    }
  }

  if (!ref.number || !(ref.year || ref.paper || ref.component)) return null;
  return ref;
}

const sessionGroup = (session: string): SessionGroup =>
  /^(feb|mar)/i.test(session) ? "feb-march" : /^(may|jun)/i.test(session) ? "may-june" : "oct-nov";
const compact = (value: string) => value.toLowerCase().replace(/\s+/g, "");

function matchesPaper(question: ReferenceQuestion, ref: QuestionReference): boolean {
  if (ref.component && compact(question.component) !== ref.component) return false;
  if (ref.paper) {
    const component = compact(question.component).replace(/^p/, "");
    // "Paper 1" names every variant (11, 12, 13) and both halves of IB's 1A/1B.
    const paperOnly = /^\d$/.test(ref.paper) && String(question.paper) === ref.paper;
    if (component !== ref.paper && !paperOnly) return false;
  }
  return true;
}

/** Every question in the bank that fits what the student named. */
export function questionsMatching<Q extends ReferenceQuestion>(questions: readonly Q[], ref: QuestionReference): Q[] {
  return questions.filter((question) =>
    question.number === ref.number &&
    (!ref.year || question.year === ref.year) &&
    (!ref.session || sessionGroup(question.session) === ref.session) &&
    (!ref.zone || compact(question.zone) === ref.zone) &&
    (!ref.option || question.option === ref.option) &&
    matchesPaper(question, ref));
}

const listOr = (values: string[]) => values.length <= 1 ? values.join("") : `${values.slice(0, -1).join(", ")} or ${values.at(-1)}`;
const naturalSort = (values: string[]) => [...values].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

/** The fields that tell candidates apart, in the order a student would answer them. */
const ASK_FIELDS: Array<{ field: AskField; value: (question: ReferenceQuestion) => string; prompt: (options: string) => string }> = [
  { field: "year", value: (q) => String(q.year), prompt: (options) => `which year is it: ${options}?` },
  { field: "session", value: (q) => q.session, prompt: (options) => `which session is it: ${options}?` },
  { field: "paper", value: (q) => q.component || `Paper ${q.paper}`, prompt: (options) => `which paper is it: ${options}?` },
  { field: "zone", value: (q) => q.zone, prompt: (options) => `which ${/tz/i.test(options) ? "time zone" : "variant"} is it: ${options}?` },
  { field: "option", value: (q) => q.option ?? "", prompt: (options) => `which option is it: ${options}?` },
];

/**
 * One question, a question to ask, or nothing. A candidate the student was just working on wins outright: it is on
 * their screen, so "question 3" means that one.
 */
export function matchQuestionReference<Q extends ReferenceQuestion>(questions: readonly Q[], ref: QuestionReference, recentId?: string | null): ReferenceMatch<Q> {
  const candidates = questionsMatching(questions, ref);
  if (!candidates.length) return { kind: "none" };
  if (candidates.length === 1) return { kind: "one", question: candidates[0] };
  const recent = recentId ? candidates.find((question) => question.id === recentId) : undefined;
  if (recent) return { kind: "one", question: recent };
  for (const { field, value, prompt } of ASK_FIELDS) {
    const options = naturalSort([...new Set(candidates.map(value))].filter(Boolean));
    if (options.length > 1 && options.length <= 8) {
      return { kind: "ask", field, options, reply: `${ASK_PREFIX} ${prompt(listOr(options))}` };
    }
  }
  return { kind: "none" };
}

/** The asked field's answer in a short reply ("tz1", "it's 42", "November"), or null when it isn't one of the options. */
export function answerToAsk(text: string, options: readonly string[]): string | null {
  const said = compact(text);
  const hits = options.filter((option) => {
    const wanted = compact(option);
    if (said.includes(wanted)) return true;
    // "1" for "TZ1" or "Variant 1", "nov" for "November", "p2" for "P2".
    const bare = wanted.replace(/^(tz|variant|p)/, "");
    return bare.length > 0 && (said === bare || said === `p${bare}` || (wanted.length > 3 && said.startsWith(wanted.slice(0, 3)) && said.length <= wanted.length));
  });
  return hits.length === 1 ? hits[0] : null;
}

/** Narrows a reference by the answer to a clarifying question. */
export function withAnswer(ref: QuestionReference, field: AskField, answer: string): QuestionReference {
  switch (field) {
    case "year": return { ...ref, year: Number(answer) };
    case "session": return { ...ref, session: sessionGroup(answer) };
    case "zone": return { ...ref, zone: compact(answer) };
    case "paper": {
      const component = compact(answer);
      return /^paper\d$/.test(component) ? { ...ref, paper: component.slice(5), component: undefined } : { ...ref, component, paper: undefined };
    }
    case "option": return { ...ref, option: answer };
  }
}

/** Short words that point at the question the student has open, when they don't name it. */
// Also "the graph" / "this diagram", a bare "explain" or "I don't get it", and "how do I send you the question":
// site chats on bank pages that asked these got "I can't see the question" (ux-review 2026-12-10).
const THIS_QUESTION = /\b(?:this|that|the same)\s+(?:question|q|one|part|problem|mark ?scheme)\b|\bpart\s*\(?[a-h]\)?(?:\s*\(?(?:i{1,3}|iv|v)\)?)?(?=[\s?.,!]|$)|\b(?:can|could|would|will) i (?:say|write|put|get|use)\b|\bwould (?:this|that|it|my answer) (?:get|score|earn|be)\b|\bhow many marks\b|\b(?:this|that|the)\s+(?:graph|diagram|figure|table|picture|image|data|qt|qn)\b|^\s*(?:pls\s+|please\s+)?(?:explain|help|help me|hint|i\s+don'?t\s+(?:get|understand)(?:\s+(?:it|this))?|how\s+do\s+(?:i|you)\s+(?:do|solve|start)\s+(?:it|this))\W*$|\bsend\s+(?:you|u)\s+(?:the\s+|a\s+|my\s+)?(?:q|qt|qn|question|problem)\b/i;

export function pointsAtOpenQuestion(text: string): boolean {
  return THIS_QUESTION.test(text);
}

/** How a question is named in Pepper's header: "2026 May · Paper 2 · TZ1 · Question 3". */
export function referenceLabel(question: ReferenceQuestion): string {
  const paper = question.component && /^\d{2}$/.test(question.component) ? `Paper ${question.component}` : `Paper ${question.component && /^P\d[AB]$/i.test(question.component) ? question.component.slice(1) : question.paper}`;
  const zone = /^TZ[1-3]$/i.test(question.zone) ? ` · ${question.zone.toUpperCase()}` : "";
  return `${question.year} ${question.session} · ${paper}${zone} · Question ${question.number}`;
}

/** A link that opens the bank on that question's paper, scrolled to the question. */
export function questionFocusPath(bank: string, question: ReferenceQuestion): string {
  const params = new URLSearchParams();
  params.set("year", String(question.year));
  params.set("session", question.session);
  params.set("paper", String(question.paper));
  if (question.zone) params.set("zone", question.zone);
  params.set("focus", question.id);
  return `/banks/${bank}?${params.toString()}`;
}

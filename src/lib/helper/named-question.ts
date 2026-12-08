import "server-only";
import { getBank, type BankSlug } from "@/lib/banks";
import { BANK_CATALOG } from "@/lib/catalog";
import { HELPER_BOARDS, helperBoard } from "@/lib/helper/config";
import { ASK_PREFIX, answerToAsk, matchQuestionReference, parseQuestionReference, pointsAtOpenQuestion, questionFocusPath, referenceLabel, withAnswer, type QuestionReference, type ReferenceMatch } from "@/lib/helper/question-reference";
import type { HelperTurn } from "@/lib/helper/request";
import { loadBankQuestions } from "@/lib/question-loader";
import type { UnifiedQuestion } from "@/lib/questions";
import { fullPaperHrefs, fullPaperQuestionHref } from "@/lib/paper-question-links";
import { getWholePaperSummaries, wholePaperArchiveEnabled } from "@/lib/whole-paper-archive";

// The site chat has no question attached. When the student names one exactly, or talks about "this question" right after
// working on one, the rules find it so Pepper answers from its mark scheme and explanation instead of guessing.

export type NamedQuestion =
  /** onScreen: it's the question they were just working on, so nothing needs opening. */
  | { kind: "attach"; bank: BankSlug; bankTitle: string; questionId: string; number: number; label: string; focusPath: string; onScreen: boolean }
  /** options: the answers to the question asked, offered as buttons. */
  | { kind: "ask"; reply: string; options: string[] }
  /** "This question" with several on screen and none open: the student picks one. */
  | { kind: "choose"; reply: string; options: Array<{ bank: BankSlug; questionId: string; label: string }> };

/** Cards offered when several questions are on screen. */
const MAX_CHOICES = 5;

/** The bank the student is looking at, from a /banks/<slug>... page. */
export function pageBank(page: string): string | null {
  const match = /^\/banks\/([a-z0-9-]+)/.exec(page);
  return match ? match[1] : null;
}

function helperBank(slug: string | null | undefined): BankSlug | null {
  if (!slug || !getBank(slug)) return null;
  return HELPER_BOARDS[helperBoard(slug as BankSlug)] ? slug as BankSlug : null;
}

/** Pepper asks one thing at a time; a student may answer a few in a row ("May", then "TZ1"). */
const MAX_ASK_ROUNDS = 4;

/**
 * The reference the student is talking about: in the latest message, or (when the latest answers Pepper's clarifying
 * questions) in the message that started them, with every answer since, oldest first.
 */
function currentReference(messages: readonly HelperTurn[]): { ref: QuestionReference; answers: string[] } | null {
  const latest = messages.at(-1)?.text ?? "";
  const named = parseQuestionReference(latest);
  if (named) return { ref: named, answers: [] };
  const answers: string[] = [];
  let index = messages.length - 1;
  while (answers.length < MAX_ASK_ROUNDS && index >= 2 && messages[index].role === "user" && messages[index - 1].role === "assistant" && messages[index - 1].text.startsWith(ASK_PREFIX)) {
    answers.unshift(messages[index].text);
    index -= 2;
    const ref = messages[index].role === "user" ? parseQuestionReference(messages[index].text) : null;
    if (ref) return { ref, answers };
  }
  return null;
}

/** Each answer narrows the field Pepper asked about at that step. Null when an answer isn't one of the options. */
function applyAnswers<Q extends UnifiedQuestion>(questions: readonly Q[], start: QuestionReference, answers: readonly string[], recentId: string | undefined): ReferenceMatch<Q> | null {
  let ref = start;
  let match = matchQuestionReference(questions, ref, recentId);
  for (const text of answers) {
    if (match.kind !== "ask") break;
    const answer = answerToAsk(text, match.options);
    if (!answer) return null;
    ref = withAnswer(ref, match.field, answer);
    match = matchQuestionReference(questions, ref, recentId);
  }
  return match;
}

/** The one bank Pepper helps with that teaches this syllabus code, or null. */
function bankForSyllabus(code: string): BankSlug | null {
  const banks = BANK_CATALOG.filter((entry) => entry.syllabusCode === code).map((entry) => helperBank(entry.slug)).filter((slug): slug is BankSlug => Boolean(slug));
  return banks.length === 1 ? banks[0] : null;
}

/**
 * What the rules make of the student's message: a question to attach, a clarifying question to ask, or null for the
 * model to handle as usual. Only banks Pepper helps with; the caller checks access when it loads the question.
 * A syllabus code names the subject: "0625/42/M/J/24 Q5" on the Maths bank opens Physics, never a Maths question.
 */
export async function resolveNamedQuestion(input: { messages: readonly HelperTurn[]; page: string; recent?: { bank: string; questionId: string }; visible?: readonly string[] }): Promise<NamedQuestion | null> {
  const latest = input.messages.at(-1)?.text ?? "";
  const here = pageBank(input.page);
  // The question they were working on counts only on its own bank's page.
  const recent = input.recent && (!here || here === input.recent.bank) ? input.recent : undefined;
  const found = currentReference(input.messages);
  const code = found?.ref.syllabus;
  const bank = code ? bankForSyllabus(code) : helperBank(here ?? recent?.bank);
  if (!bank) return null;
  const recentId = recent?.bank === bank ? recent.questionId : undefined;
  // "This question" with none open: the questions on their screen (only on this bank's page).
  const visible = !found && !recentId && here === bank && input.visible?.length && pointsAtOpenQuestion(latest) ? input.visible : null;
  const pointing = !found && recentId && pointsAtOpenQuestion(latest);
  if (!found && !pointing && !visible) return null;

  const questions = await loadBankQuestions(bank);
  const attach = (question: UnifiedQuestion): NamedQuestion => ({
    kind: "attach", bank, bankTitle: getBank(bank)?.title ?? bank, questionId: question.id, number: question.number, label: referenceLabel(question), focusPath: questionFocusPath(bank, question), onScreen: question.id === recentId,
  });

  if (found) {
    const match = applyAnswers(questions, found.ref, found.answers, recentId);
    if (match?.kind === "one") return attach(match.question);
    if (match?.kind === "ask") return { kind: "ask", reply: match.reply, options: match.options };
    return null;
  }
  if (visible) {
    const byId = new Map(questions.map((question) => [question.id, question]));
    const shown = visible.map((id) => byId.get(id)).filter((question): question is UnifiedQuestion => Boolean(question)).slice(0, MAX_CHOICES);
    if (shown.length === 1) return { ...attach(shown[0]) as Extract<NamedQuestion, { kind: "attach" }>, onScreen: true };
    if (shown.length > 1) return { kind: "choose", reply: "Which one do you mean? Tap it and I'll take a look.", options: shown.map((question) => ({ bank, questionId: question.id, label: referenceLabel(question) })) };
    return null;
  }
  const open = questions.find((question) => question.id === recentId);
  return open ? attach(open) : null;
}

/** The question in the free full past paper (question paper and mark scheme), when the library has its paper. */
export async function fullPaperLink(bank: BankSlug, questionId: string, number: number): Promise<string | null> {
  if (!await wholePaperArchiveEnabled()) return null;
  return fullPaperQuestionHref(fullPaperHrefs(getWholePaperSummaries(bank)), questionId, number) ?? null;
}

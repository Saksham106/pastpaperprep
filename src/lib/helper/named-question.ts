import "server-only";
import { getBank, type BankSlug } from "@/lib/banks";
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
  | { kind: "ask"; reply: string };

/** The bank the student is looking at, from a /banks/<slug>... page. */
export function pageBank(page: string): string | null {
  const match = /^\/banks\/([a-z0-9-]+)/.exec(page);
  return match ? match[1] : null;
}

function helperBank(slug: string | null | undefined): BankSlug | null {
  if (!slug || !getBank(slug)) return null;
  return HELPER_BOARDS[helperBoard(slug as BankSlug)] ? slug as BankSlug : null;
}

/** The answer to Pepper's own clarifying question, read together with the message it asked about. */
function answeredAsk(questions: readonly UnifiedQuestion[], messages: readonly HelperTurn[], recentId: string | undefined): { ref: QuestionReference; match: ReferenceMatch<UnifiedQuestion> } | null {
  if (messages.length < 3) return null;
  const asked = messages[messages.length - 2];
  const named = messages[messages.length - 3];
  if (asked.role !== "assistant" || !asked.text.startsWith(ASK_PREFIX) || named.role !== "user") return null;
  let ref = parseQuestionReference(named.text);
  if (!ref) return null;
  let match = matchQuestionReference(questions, ref, recentId);
  if (match.kind !== "ask") return null;
  const answer = answerToAsk(messages[messages.length - 1].text, match.options);
  if (!answer) return null;
  ref = withAnswer(ref, match.field, answer);
  match = matchQuestionReference(questions, ref, recentId);
  return { ref, match };
}

/**
 * What the rules make of the student's message: a question to attach, a clarifying question to ask, or null for the
 * model to handle as usual. Only banks Pepper helps with; the caller checks access when it loads the question.
 */
export async function resolveNamedQuestion(input: { messages: readonly HelperTurn[]; page: string; recent?: { bank: string; questionId: string } }): Promise<NamedQuestion | null> {
  const latest = input.messages.at(-1)?.text ?? "";
  const here = pageBank(input.page);
  // The question they were working on counts only on its own bank's page.
  const recent = input.recent && (!here || here === input.recent.bank) ? input.recent : undefined;
  const bank = helperBank(here ?? recent?.bank);
  if (!bank) return null;
  const recentId = recent?.bank === bank ? recent.questionId : undefined;

  const ref = parseQuestionReference(latest);
  const pointing = !ref && recentId && pointsAtOpenQuestion(latest);
  const replying = input.messages.length >= 3 && input.messages.at(-2)?.text.startsWith(ASK_PREFIX);
  if (!ref && !pointing && !replying) return null;

  const questions = await loadBankQuestions(bank);
  const attach = (question: UnifiedQuestion): NamedQuestion => ({
    kind: "attach", bank, bankTitle: getBank(bank)?.title ?? bank, questionId: question.id, number: question.number, label: referenceLabel(question), focusPath: questionFocusPath(bank, question), onScreen: question.id === recentId,
  });

  const answered = replying ? answeredAsk(questions, input.messages, recentId) : null;
  const match = answered?.match ?? (ref ? matchQuestionReference(questions, ref, recentId) : null);
  if (match?.kind === "one") return attach(match.question);
  if (match?.kind === "ask") return { kind: "ask", reply: match.reply };
  if (pointing) {
    const open = questions.find((question) => question.id === recentId);
    if (open) return attach(open);
  }
  return null;
}

/** The question in the free full past paper (question paper and mark scheme), when the library has its paper. */
export async function fullPaperLink(bank: BankSlug, questionId: string, number: number): Promise<string | null> {
  if (!await wholePaperArchiveEnabled()) return null;
  return fullPaperQuestionHref(fullPaperHrefs(getWholePaperSummaries(bank)), questionId, number) ?? null;
}

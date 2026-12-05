import "server-only";
import type { BankSlug } from "@/lib/banks";
import type { HelperContext } from "@/lib/helper/context";
import { parseMarkReply } from "@/lib/helper/marking";
import { canScore } from "@/lib/helper/prompt";
import { gradeFromMarks, type QuestionResult } from "@/lib/practice-results";
import { recordPracticeResult } from "@/lib/practice-results-server";

/**
 * A finished marking reply becomes a practice result, by rules: only when Pepper had the full mark scheme and its
 * "Mark: X / Y" line is out of the question's own marks. Anything else saves nothing.
 */
export async function savePepperMark(userId: string, question: { bank: BankSlug; questionId: string }, context: Pick<HelperContext, "marks" | "omitted" | "mcqAnswer" | "markschemeImages">, reply: string, record = recordPracticeResult): Promise<QuestionResult | null> {
  if (!canScore(context)) return null;
  const mark = parseMarkReply(reply);
  if (!mark || (context.marks !== null && mark.available !== context.marks)) return null;
  const grade = gradeFromMarks(mark.earned, mark.available);
  const saved = await record({ userId, bank: question.bank, questionId: question.questionId, source: "pepper", grade, marks: mark });
  if (!saved) {
    console.error(JSON.stringify({ event: "practice_result_failed", source: "pepper", bank: question.bank }));
    return null;
  }
  return { grade, source: "pepper", earned: mark.earned, available: mark.available };
}

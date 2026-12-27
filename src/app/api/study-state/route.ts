import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { getBank, type BankSlug } from "@/lib/banks";
import { loadBankAssetManifest } from "@/lib/asset-manifest";
import { createClient } from "@/lib/supabase/server";
import { currentQuestionId, retiredQuestionIds } from "@/lib/question-id-aliases";
import { isGrade, type Grade, type QuestionResult } from "@/lib/practice-results";
import { clearPracticeResult, currentPracticeResult, recordPracticeResult } from "@/lib/practice-results-server";

type StudyAction = "save" | "unsave" | "attempt" | "grade" | "ungrade";
type StudyRequest = { bank?: unknown; questionId?: unknown; action?: unknown; grade?: unknown; stamp?: unknown };
const ACTIONS = new Set<StudyAction>(["save", "unsave", "attempt", "grade", "ungrade"]);

async function handlePOST(request: Request) {
  let body: StudyRequest;
  try {
    body = await request.json() as StudyRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.bank !== "string" ||
    !getBank(body.bank) ||
    typeof body.questionId !== "string" ||
    typeof body.action !== "string" ||
    !ACTIONS.has(body.action as StudyAction) ||
    (body.action === "grade" && !isGrade(body.grade)) ||
    // A clear names the pick the card showed (grade + saved time), so a stale tab or a retry can't remove another.
    // Without a stamp nothing is removed; the card gets the saved result (with its stamp) back.
    (body.action === "ungrade" && (!isGrade(body.grade) || (body.stamp !== undefined && (typeof body.stamp !== "string" || !body.stamp || body.stamp.length > 64))))
  ) {
    return NextResponse.json({ error: "Invalid study update" }, { status: 400 });
  }

  const bank = body.bank as BankSlug;
  const questionId = currentQuestionId(bank, body.questionId);
  const manifest = await loadBankAssetManifest(bank).catch(() => null);
  if (!manifest) return NextResponse.json({ error: "Study progress could not be updated" }, { status: 503 });
  if (!manifest.has(questionId)) {
    return NextResponse.json({ error: "Unknown question" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const record = { user_id: userId, bank_slug: bank, question_id: questionId };
  let error: { message?: string } | null = null;
  let graded: QuestionResult | null = null;

  if (body.action === "save") {
    ({ error } = await supabase.from("saved_questions").upsert(record, {
      onConflict: "user_id,bank_slug,question_id",
      ignoreDuplicates: true,
    }));
  } else if (body.action === "unsave") {
    ({ error } = await supabase
      .from("saved_questions")
      .delete()
      .eq("user_id", userId)
      .eq("bank_slug", bank)
      .in("question_id", [questionId, ...retiredQuestionIds(bank, questionId)]));
  } else if (body.action === "ungrade") {
    // Tapping the selected pick again takes it back; the card then shows the result before it (or none).
    const cleared = await clearPracticeResult({ userId, bank, questionId, grade: body.grade as Grade, stamp: body.stamp as string | undefined });
    if (!cleared.ok) return NextResponse.json({ error: "Study progress could not be updated" }, { status: 503 });
    return NextResponse.json({ saved: false, attempted: true, result: cleared.result });
  } else if (body.action === "attempt") {
    ({ error } = await supabase.from("attempts").upsert(record, {
      onConflict: "user_id,bank_slug,question_id",
      ignoreDuplicates: true,
    }));
  } else if (isGrade(body.grade)) {
    // No separate attempts upsert: public.record_practice_result already inserts the attempt (on conflict do nothing)
    // in the same transaction, so a grade still counts as practised.
    const saved = await recordPracticeResult({ userId, bank, questionId, source: "self", grade: body.grade });
    if (!saved) error = { message: "result" };
    // Send back the saved row (with its stamp, so the pick can be cleared later); the tap itself if that read fails.
    else graded = await currentPracticeResult({ userId, bank, questionId }).catch(() => null);
  }

  if (error) return NextResponse.json({ error: "Study progress could not be updated" }, { status: 503 });
  return NextResponse.json({
    saved: body.action === "save",
    attempted: body.action === "attempt" || body.action === "grade",
    ...(body.action === "grade" ? { result: graded ?? { grade: body.grade, source: "self" } } : {}),
  });
}

export const POST = withFailureReporting("/api/study-state", handlePOST);

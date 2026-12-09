import { NextResponse } from "next/server";
import { isPlainRecord, withPrivateNoStore } from "@/lib/private-response";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createClient } from "@/lib/supabase/server";
import { getBank, type BankSlug } from "@/lib/banks";
import { hasBankAccess } from "@/lib/access";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { validateWorksheet, withCurrentQuestionIds } from "@/lib/worksheets";
import { MAX_SET_QUESTIONS, setPartTitle } from "@/lib/worksheet-split";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PARTS = 20;
const FIELDS = ["id", "bank_slug", "title", "question_ids", "content_mode", "revision", "created_at", "updated_at"] as const;
type Row = Record<(typeof FIELDS)[number], unknown> & { bank_slug: string; question_ids: string[] };

// Loaded lazily, as in ../route.ts: only saves pay the loader's import cost.
async function loadQuestions(bank: BankSlug) {
  const { loadBankQuestions } = await import("@/lib/question-loader");
  return loadBankQuestions(bank);
}

/**
 * Saves a selection bigger than one set as several sets in one all-or-nothing write. When `source` is given,
 * that set (at its expected revision) becomes part 1. `operationId` makes a retry return the sets already
 * made instead of making more. Titles are numbered here, from the name.
 */
async function handlePOST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!isPlainRecord(parsed)) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    body = parsed;
  } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  if (typeof body.operationId !== "string" || !UUID.test(body.operationId)) return NextResponse.json({ error: "Invalid operation" }, { status: 400 });
  const source = body.source === undefined || body.source === null ? null : body.source;
  if (source !== null && (!isPlainRecord(source) || typeof source.id !== "string" || !UUID.test(source.id) || !Number.isInteger(source.revision) || Number(source.revision) < 1)) {
    return NextResponse.json({ error: "Invalid worksheet" }, { status: 400 });
  }
  const parts = body.parts;
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > MAX_PARTS) return NextResponse.json({ error: "Invalid split" }, { status: 400 });
  const total = parts.reduce((sum: number, part) => sum + (Array.isArray(part) ? part.length : 0), 0);
  if (parts.length !== Math.ceil(total / MAX_SET_QUESTIONS)) return NextResponse.json({ error: "Invalid split" }, { status: 400 });
  if (typeof body.name !== "string") return NextResponse.json({ error: "Invalid name" }, { status: 400 });
  const name = body.name.trim();
  if (!name) return NextResponse.json({ error: "Name must be 1–80 characters" }, { status: 400 });
  let definitions;
  try {
    definitions = parts.map((questionIds, index) => validateWorksheet({ bank: body.bank, name: setPartTitle(name, index + 1, parts.length), questionIds, contentMode: body.contentMode }));
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid worksheet" }, { status: 400 }); }
  const allIds = definitions.flatMap((definition) => definition.questionIds);
  if (new Set(allIds).size !== allIds.length) return NextResponse.json({ error: "A question can only be in one set" }, { status: 400 });

  const client = await createClient();
  const { data: claims } = await client.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const bank = definitions[0].bank;
  if (!getBank(bank)) return NextResponse.json({ error: "Invalid bank" }, { status: 400 });
  const [access, questions] = await Promise.all([fetchAccessEntitlements(client as never, userId), loadQuestions(bank)]);
  if (access.error) return NextResponse.json({ error: "Access could not be verified" }, { status: 503 });
  if (!hasBankAccess(bank, access.rows as never)) return NextResponse.json({ error: "A current bank subscription is required" }, { status: 403 });
  const canonical = new Set(questions.map((question) => question.id));
  if (allIds.some((id) => !canonical.has(id))) return NextResponse.json({ error: "One or more questions are no longer available" }, { status: 400 });

  const { data, error } = await client.rpc("save_worksheet_split", {
    p_operation_id: body.operationId,
    p_bank_slug: bank,
    p_titles: definitions.map((definition) => definition.name),
    p_parts: definitions.map((definition) => definition.questionIds),
    p_content_mode: definitions[0].contentMode,
    p_source_id: source ? source.id : null,
    p_source_revision: source ? Number(source.revision) : null,
  });
  if (error) {
    if (error.code === "40001") return NextResponse.json({ error: "Worksheet changed elsewhere; reload before saving" }, { status: 409 });
    if (error.code === "22023") return NextResponse.json({ error: "Invalid split" }, { status: 400 });
    return NextResponse.json({ error: "Worksheets could not be saved" }, { status: 503 });
  }
  const rows = (Array.isArray(data) ? data : []) as Row[];
  if (rows.length !== definitions.length) return NextResponse.json({ error: "Worksheets could not be saved" }, { status: 503 });
  const worksheets = rows.map((row) => withCurrentQuestionIds(Object.fromEntries(FIELDS.map((field) => [field, row[field]])) as Row));
  return NextResponse.json({ worksheets }, { status: 201 });
}

export const POST = withFailureReporting("/api/worksheets/split", withPrivateNoStore(handlePOST));

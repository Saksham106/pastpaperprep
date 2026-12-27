import { NextResponse } from "next/server";
import { isPlainRecord, withPrivateNoStore } from "@/lib/private-response";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createClient } from "@/lib/supabase/server";
import { getBank } from "@/lib/banks";
import { hasBankAccess } from "@/lib/access";
import { loadBankAssetManifest } from "@/lib/asset-manifest";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { validateWorksheet, withCurrentQuestionIds } from "@/lib/worksheets";

async function identity() {
  const client = await createClient();
  const { data } = await client.auth.getClaims();
  return { client, userId: typeof data?.claims?.sub === "string" ? data.claims.sub : null };
}

async function handleGET() {
  const { client, userId } = await identity();
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  // Independent reads: run them together.
  const [access, { data, error }] = await Promise.all([
    fetchAccessEntitlements(client as never, userId),
    client.from("saved_worksheets").select("id,bank_slug,title,question_ids,content_mode,revision,created_at,updated_at").eq("user_id", userId).order("updated_at", { ascending: false }),
  ]);
  if (access.error) return NextResponse.json({ error: "Access could not be verified" }, { status: 503 });
  if (error) return NextResponse.json({ error: "Worksheets unavailable" }, { status: 503 });
  return NextResponse.json({ worksheets: (data ?? []).filter((worksheet) => hasBankAccess(worksheet.bank_slug, access.rows as never)).map(withCurrentQuestionIds) });
}

async function handlePOST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!isPlainRecord(parsed)) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    body = parsed;
  } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  let definition;
  try { definition = validateWorksheet({ bank: body.bank, name: body.name ?? body.title, questionIds: body.questionIds, contentMode: body.contentMode }); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid worksheet" }, { status: 400 }); }
  const { client, userId } = await identity();
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const bank = getBank(definition.bank);
  if (!bank) return NextResponse.json({ error: "Invalid bank" }, { status: 400 });
  const [access, manifest] = await Promise.all([fetchAccessEntitlements(client as never, userId), loadBankAssetManifest(definition.bank).catch(() => null)]);
  if (access.error) return NextResponse.json({ error: "Access could not be verified" }, { status: 503 });
  if (!hasBankAccess(definition.bank, access.rows as never)) return NextResponse.json({ error: "A current bank subscription is required" }, { status: 403 });
  // The manifest holds every live question id; the question loader would ship and parse the whole corpus for them.
  if (!manifest) return NextResponse.json({ error: "Worksheet could not be saved" }, { status: 503 });
  if (definition.questionIds.some((id) => !manifest.has(id))) return NextResponse.json({ error: "One or more questions are no longer available" }, { status: 400 });
  const { data, error } = await client.from("saved_worksheets").insert({ user_id: userId, bank_slug: definition.bank, title: definition.name, question_ids: definition.questionIds, content_mode: definition.contentMode }).select("id,bank_slug,title,question_ids,content_mode,revision,created_at,updated_at").single();
  if (error) return NextResponse.json({ error: "Worksheet could not be saved" }, { status: 503 });
  return NextResponse.json({ worksheet: data }, { status: 201 });
}

export const GET = withFailureReporting("/api/worksheets", withPrivateNoStore(handleGET));
export const POST = withFailureReporting("/api/worksheets", withPrivateNoStore(handlePOST));

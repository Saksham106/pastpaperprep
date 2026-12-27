import { NextResponse } from "next/server";
import { isPlainRecord, withPrivateNoStore } from "@/lib/private-response";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createClient } from "@/lib/supabase/server";
import { hasBankAccess } from "@/lib/access";
import { loadBankAssetManifest } from "@/lib/asset-manifest";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { validateWorksheet, withCurrentQuestionIds } from "@/lib/worksheets";

async function handleGET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const client = await createClient();
  const { data: claims } = await client.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  // Start the access read now so it overlaps the worksheet read. Not Promise.all: access can retry
  // for up to 3 s, which must not delay a quick 404/503. The no-op catch keeps an early return
  // from leaving an unhandled rejection; the real result is still awaited below when needed.
  const accessRead = fetchAccessEntitlements(client as never, userId);
  accessRead.catch(() => {});
  const { data, error } = await client.from("saved_worksheets").select("id,bank_slug,title,question_ids,content_mode,revision,created_at,updated_at").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) return NextResponse.json({ error: "Worksheet unavailable" }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Worksheet not found" }, { status: 404 });
  const access = await accessRead;
  if (access.error) return NextResponse.json({ error: "Access could not be verified" }, { status: 503 });
  if (!hasBankAccess(data.bank_slug, access.rows as never)) return NextResponse.json({ error: "A current bank subscription is required" }, { status: 403 });
  return NextResponse.json({ worksheet: withCurrentQuestionIds(data) });
}

async function handlePATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!isPlainRecord(parsed)) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    body = parsed;
  } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!Number.isInteger(body.revision) || Number(body.revision) < 1) return NextResponse.json({ error: "Invalid revision" }, { status: 400 });
  const renameOnly = Object.keys(body).every((key) => key === "name" || key === "revision");
  const title = typeof body.name === "string" ? body.name.trim() : "";
  if (renameOnly && (!title || title.length > 80)) return NextResponse.json({ error: "Name must be 1–80 characters" }, { status: 400 });
  let definition;
  if (!renameOnly) {
    try { definition = validateWorksheet({ bank: body.bank, name: body.name, questionIds: body.questionIds, contentMode: body.contentMode }); } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid worksheet" }, { status: 400 }); }
  }
  const client = await createClient();
  const { data: claims } = await client.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const current = await client.from("saved_worksheets").select("id,bank_slug").eq("id", id).eq("user_id", userId).maybeSingle();
  if (current.error) return NextResponse.json({ error: "Worksheet unavailable" }, { status: 503 });
  if (!current.data) return NextResponse.json({ error: "Worksheet not found" }, { status: 404 });
  if (definition) {
    if (current.data.bank_slug !== definition.bank) return NextResponse.json({ error: "A worksheet cannot change banks" }, { status: 400 });
    const access = await fetchAccessEntitlements(client as never, userId);
    if (access.error) return NextResponse.json({ error: "Access could not be verified" }, { status: 503 });
    if (!hasBankAccess(definition.bank, access.rows as never)) return NextResponse.json({ error: "A current bank subscription is required" }, { status: 403 });
    // Live question ids, as in ../route.ts.
    const manifest = await loadBankAssetManifest(definition.bank).catch(() => null);
    if (!manifest) return NextResponse.json({ error: "Worksheet could not be updated" }, { status: 503 });
    if (definition.questionIds.some((questionId) => !manifest.has(questionId))) return NextResponse.json({ error: "One or more questions are no longer available" }, { status: 400 });
  }
  const updates = { title: definition?.name ?? title, ...(definition ? { question_ids: definition.questionIds, content_mode: definition.contentMode } : {}), revision: Number(body.revision) + 1, updated_at: new Date().toISOString() };
  const { data, error } = await client.from("saved_worksheets").update(updates).eq("id", id).eq("user_id", userId).eq("revision", Number(body.revision)).select("id,bank_slug,title,question_ids,content_mode,revision,created_at,updated_at").maybeSingle();
  if (error) return NextResponse.json({ error: "Worksheet could not be updated" }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Worksheet changed elsewhere; reload before saving" }, { status: 409 });
  return NextResponse.json({ worksheet: withCurrentQuestionIds(data) });
}

async function handleDELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const client = await createClient();
  const { data: claims } = await client.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { error } = await client.from("saved_worksheets").delete().eq("id", id).eq("user_id", userId);
  if (error) return NextResponse.json({ error: "Worksheet could not be deleted" }, { status: 503 });
  return new NextResponse(null, { status: 204 });
}

export const GET = withFailureReporting("/api/worksheets/[id]", withPrivateNoStore(handleGET));
export const PATCH = withFailureReporting("/api/worksheets/[id]", withPrivateNoStore(handlePATCH));
export const DELETE = withFailureReporting("/api/worksheets/[id]", withPrivateNoStore(handleDELETE));

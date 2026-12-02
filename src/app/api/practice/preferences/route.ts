import { NextResponse } from "next/server";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createClient } from "@/lib/supabase/server";
import { parsePreferenceUpdate } from "@/lib/practice-preferences";

const PRIVATE = { headers: { "Cache-Control": "private, no-store" } };

async function handlePOST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, ...PRIVATE });
  }
  const update = parsePreferenceUpdate(body);
  if (!update) return NextResponse.json({ error: "Invalid preference" }, { status: 400, ...PRIVATE });

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401, ...PRIVATE });

  // The account comes from the session, never the body; RLS limits the row to its owner as well.
  const { error } = await supabase.from("practice_preferences").upsert({ user_id: userId, ...update }, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: "Preferences could not be saved" }, { status: 503, ...PRIVATE });
  return NextResponse.json({ saved: true }, PRIVATE);
}

export const POST = withFailureReporting("/api/practice/preferences", handlePOST);

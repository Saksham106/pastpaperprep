"use server";

import { revalidatePath } from "next/cache";
import { CLAIM_CODE_MESSAGES, CLAIM_MESSAGES, LINKED_ACTIVITIES, normaliseVanityCode, vanityCodeProblem, type AmbassadorActivity } from "@/lib/ambassador-hub";
import { createClient } from "@/lib/supabase/server";

export type HubActionResult = { ok: boolean; message: string };

const SIGNED_OUT: HubActionResult = { ok: false, message: "Your session has ended. Sign in again." };
const FAILED: HubActionResult = { ok: false, message: "That didn't go through. Try again." };
const ACTIVITIES: readonly AmbassadorActivity[] = ["reddit_reply", "reddit_post", "social_post", "feedback", "teacher_intro", "school_partnership", "subject_pick", "other"];

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ? supabase : null;
}

/** "I did this": a claim the team reviews. The database takes the account from the JWT and checks the ambassador. */
export async function sendAmbassadorClaim(input: { activity: string; itemId?: string | null; link?: string | null; note?: string | null }): Promise<HubActionResult> {
  if (!ACTIVITIES.includes(input.activity as AmbassadorActivity)) return { ok: false, message: CLAIM_MESSAGES.invalid };
  const link = input.link?.trim() || null;
  if (!link && LINKED_ACTIVITIES.includes(input.activity as AmbassadorActivity)) return { ok: false, message: CLAIM_MESSAGES.link_needed };
  if (input.activity === "other" && !input.note?.trim()) return { ok: false, message: CLAIM_MESSAGES.note_needed };
  const supabase = await signedIn();
  if (!supabase) return SIGNED_OUT;
  const { data, error } = await supabase.rpc("submit_ambassador_claim", {
    p_activity: input.activity,
    p_item_id: input.itemId ?? null,
    p_link: link && !/^https?:\/\//i.test(link) ? `https://${link}` : link,
    p_note: input.note?.trim().slice(0, 500) || null,
  });
  if (error || typeof data !== "string") return FAILED;
  revalidatePath("/ambassador/hub");
  return { ok: data === "sent" || data === "already_sent", message: CLAIM_MESSAGES[data] ?? FAILED.message };
}

/** Takes back a claim the team hasn't reviewed yet. */
export async function withdrawAmbassadorClaim(claimId: number): Promise<HubActionResult> {
  if (!Number.isSafeInteger(claimId) || claimId <= 0) return FAILED;
  const supabase = await signedIn();
  if (!supabase) return SIGNED_OUT;
  const { data, error } = await supabase.rpc("withdraw_ambassador_claim", { p_claim_id: claimId });
  if (error) return FAILED;
  revalidatePath("/ambassador/hub");
  return data === true ? { ok: true, message: "Undone." } : { ok: false, message: "Already reviewed, so it stays." };
}

/** Claims (or changes) the ambassador's short invite code. */
export async function saveAmbassadorCode(input: string): Promise<HubActionResult & { code?: string }> {
  const problem = vanityCodeProblem(input);
  if (problem) return { ok: false, message: problem };
  const supabase = await signedIn();
  if (!supabase) return SIGNED_OUT;
  const code = normaliseVanityCode(input);
  const { data, error } = await supabase.rpc("claim_ambassador_code", { p_code: code });
  if (error || typeof data !== "string") return FAILED;
  if (data !== "ok") return { ok: false, message: CLAIM_CODE_MESSAGES[data] ?? FAILED.message };
  revalidatePath("/ambassador/hub");
  return { ok: true, message: CLAIM_CODE_MESSAGES.ok, code };
}

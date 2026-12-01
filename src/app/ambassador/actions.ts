"use server";

import { revalidatePath } from "next/cache";
import { ambassadorFormValues, parseAmbassadorApplication, type AmbassadorErrorField, type AmbassadorFormState } from "@/lib/ambassador";
import { createClient } from "@/lib/supabase/server";

const SAVE_FAILED = "We couldn't save your application. Please try again.";

/** Saves the signed-in student's application. The RPC takes the account from the JWT, never the form. */
export async function submitAmbassadorApplication(_previous: AmbassadorFormState, form: FormData): Promise<AmbassadorFormState> {
  // Errors carry the answers back, because React resets the form after every action.
  const failed = (message: string, field?: AmbassadorErrorField): AmbassadorFormState => ({ status: "error", message, field, values: ambassadorFormValues(form) });
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return failed("Sign in to apply.");

  const parsed = parseAmbassadorApplication(form);
  if (!parsed.ok) return failed(parsed.message, parsed.field);
  const application = parsed.value;

  const { data, error } = await supabase.rpc("submit_ambassador_application", {
    p_full_name: application.fullName,
    p_school: application.school,
    p_country: application.country,
    p_board: application.board,
    p_year_group: application.yearGroup,
    p_final_exams_year: application.finalExamsYear,
    p_pitch: application.pitch,
    p_guardian_ok: application.guardianOk,
  });
  if (error) return failed(error.code === "22023" ? "Check your answers and try again." : SAVE_FAILED);
  if (data === "already_applied") return { status: "already_applied" };
  if (data !== "submitted") return failed(SAVE_FAILED);
  revalidatePath("/ambassador");
  return { status: "submitted" };
}

"use client";

import { useActionState } from "react";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import {
  AMBASSADOR_BOARDS,
  AMBASSADOR_COHORT_SIZES,
  AMBASSADOR_PITCH_MAX,
  AMBASSADOR_PITCH_MIN,
  initialAmbassadorFormState,
  type AmbassadorFormState,
} from "@/lib/ambassador";
import { submitAmbassadorApplication } from "./actions";

export function AmbassadorApplicationForm({ examYears }: { examYears: number[] }) {
  // Each reply remounts the form (key), so every field, selects included, starts from the answers sent back.
  const [{ result: state, attempt }, action, pending] = useActionState(
    async (previous: { result: AmbassadorFormState; attempt: number }, form: FormData) => ({
      result: await submitAmbassadorApplication(previous.result, form),
      attempt: previous.attempt + 1,
    }),
    { result: initialAmbassadorFormState, attempt: 0 },
  );
  const typed = state.status === "error" ? state.values ?? {} : {};

  if (state.status === "submitted" || state.status === "already_applied") {
    return (
      <div className="ambassador-status" role="status">
        <h3>{state.status === "submitted" ? "Application sent" : "You've already applied"}</h3>
        <p>We review applications as they come in and will email you with our decision.</p>
      </div>
    );
  }

  return (
    <form key={attempt} className="auth-form ambassador-form" action={action}>
      <div className="ambassador-form-row">
        <div>
          <label htmlFor="ambassador-name">Your name</label>
          <input id="ambassador-name" name="fullName" autoComplete="name" defaultValue={typed.fullName} minLength={2} maxLength={80} required />
        </div>
        <div>
          <label htmlFor="ambassador-country">Country</label>
          <input id="ambassador-country" name="country" autoComplete="country-name" defaultValue={typed.country} minLength={2} maxLength={60} required />
        </div>
      </div>

      <label htmlFor="ambassador-school">School</label>
      <input id="ambassador-school" name="school" autoComplete="organization" defaultValue={typed.school} minLength={2} maxLength={120} required />

      <div className="ambassador-form-row">
        <div>
          <label htmlFor="ambassador-board">Course</label>
          <select id="ambassador-board" name="board" required defaultValue={typed.board ?? ""}>
            <option value="" disabled>Choose…</option>
            {AMBASSADOR_BOARDS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ambassador-year-group">Year or grade</label>
          <input id="ambassador-year-group" name="yearGroup" placeholder="e.g. Year 11, DP1, Class 12" defaultValue={typed.yearGroup} maxLength={40} required />
        </div>
      </div>

      <div className="ambassador-form-row">
        <div>
          <label htmlFor="ambassador-exams">Final exams in</label>
          <select id="ambassador-exams" name="finalExamsYear" required defaultValue={typed.finalExamsYear ?? ""}>
            <option value="" disabled>Choose…</option>
            {examYears.map(year => <option key={year} value={year}>{year}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ambassador-cohort">Students in your year taking it</label>
          <select id="ambassador-cohort" name="cohortSize" required defaultValue={typed.cohortSize ?? ""}>
            <option value="" disabled>Choose…</option>
            {AMBASSADOR_COHORT_SIZES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      </div>

      <label htmlFor="ambassador-pitch">How would you get students at your school using PastPaperPrep?</label>
      <textarea id="ambassador-pitch" name="pitch" rows={4} defaultValue={typed.pitch} minLength={AMBASSADOR_PITCH_MIN} maxLength={AMBASSADOR_PITCH_MAX} required />
      <small>Two or three sentences is plenty: clubs, study groups, class chats, teachers you know.</small>

      <label className="ambassador-check">
        <input type="checkbox" name="guardianOk" required defaultChecked={typed.guardianOk} />
        <span>I&apos;m 13 or older, and if I&apos;m under 18, my parent or guardian knows I&apos;m applying.</span>
      </label>

      <button className="button primary" type="submit" disabled={pending}>
        <PaperPlaneTilt weight="bold" />
        {pending ? "Sending…" : "Send application"}
      </button>
      {state.status === "error" && <p className="form-message error" role="alert">{state.message}</p>}
    </form>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, PaperPlaneTilt } from "@phosphor-icons/react";
import {
  AMBASSADOR_BOARDS,
  AMBASSADOR_PITCH_MAX,
  AMBASSADOR_PITCH_MIN,
  ambassadorStepForField,
  initialAmbassadorFormState,
  type AmbassadorFormState,
  type AmbassadorStep,
} from "@/lib/ambassador";
import { submitAmbassadorApplication } from "./actions";

type Reply = { result: AmbassadorFormState; attempt: number };

export function AmbassadorApplicationForm({ examYears }: { examYears: number[] }) {
  const [{ result: state, attempt }, action, pending] = useActionState(
    async (previous: Reply, form: FormData): Promise<Reply> => ({
      result: await submitAmbassadorApplication(previous.result, form),
      attempt: previous.attempt + 1,
    }),
    { result: initialAmbassadorFormState, attempt: 0 },
  );

  if (state.status === "submitted" || state.status === "already_applied") {
    return (
      <div className="ambassador-status" role="status">
        <h3>{state.status === "submitted" ? "Application sent" : "You’ve already applied"}</h3>
        <p>We review applications as they come in and will email you with our decision.</p>
      </div>
    );
  }

  // Each reply remounts the steps (key), so every field, selects included, starts from the
  // answers sent back, on the step that holds the problem.
  return (
    <ApplicationSteps
      key={attempt}
      action={action}
      pending={pending}
      examYears={examYears}
      state={state}
      initialStep={state.status === "error" ? ambassadorStepForField(state.field) : 1}
      focusOnMount={attempt > 0}
    />
  );
}

function ApplicationSteps({ action, pending, examYears, state, initialStep, focusOnMount }: {
  action: (form: FormData) => void;
  pending: boolean;
  examYears: number[];
  state: AmbassadorFormState;
  initialStep: AmbassadorStep;
  focusOnMount: boolean;
}) {
  const [step, setStep] = useState<AmbassadorStep>(initialStep);
  const stepOneStart = useRef<HTMLInputElement>(null);
  const stepTwoStart = useRef<HTMLTextAreaElement>(null);
  const shouldFocus = useRef(focusOnMount);
  const typed = state.status === "error" ? state.values ?? {} : {};

  useEffect(() => {
    if (!shouldFocus.current) return;
    shouldFocus.current = false;
    (step === 1 ? stepOneStart : stepTwoStart).current?.focus();
  }, [step]);

  const go = (next: AmbassadorStep) => {
    shouldFocus.current = true;
    setStep(next);
  };

  // On step 1 the browser checks only step 1's fields (step 2's checks switch on with step 2,
  // so a half-written answer can't block Next), and "Next" and Enter just move on.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (step === 1) {
      event.preventDefault();
      go(2);
    }
  };

  return (
    <form className="auth-form ambassador-form" action={action} onSubmit={onSubmit}>
      <p className="ambassador-step" aria-live="polite">Step {step} of 2 · {step === 1 ? "About you" : "Your plan"}</p>

      <div className="ambassador-step-fields" hidden={step !== 1}>
        <div className="ambassador-form-row">
          <div>
            <label htmlFor="ambassador-name">Your name</label>
            <input ref={stepOneStart} id="ambassador-name" name="fullName" autoComplete="name" defaultValue={typed.fullName} minLength={2} maxLength={80} required />
          </div>
          <div>
            <label htmlFor="ambassador-country">Country</label>
            <input id="ambassador-country" name="country" autoComplete="country-name" defaultValue={typed.country} minLength={2} maxLength={60} required />
          </div>
        </div>

        <label htmlFor="ambassador-school">School</label>
        <input id="ambassador-school" name="school" autoComplete="organization" defaultValue={typed.school} minLength={2} maxLength={120} required />

        <div className="ambassador-form-row three">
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
          <div>
            <label htmlFor="ambassador-exams">Final exams in</label>
            <select id="ambassador-exams" name="finalExamsYear" required defaultValue={typed.finalExamsYear ?? ""}>
              <option value="" disabled>Choose…</option>
              {examYears.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
        </div>

        <button className="button primary" type="submit">
          Next
          <ArrowRight weight="bold" />
        </button>
      </div>

      <div className="ambassador-step-fields" hidden={step !== 2}>
        <label htmlFor="ambassador-pitch">How would you get students at your school using PastPaperPrep?</label>
        <textarea ref={stepTwoStart} id="ambassador-pitch" name="pitch" rows={4} defaultValue={typed.pitch} minLength={step === 2 ? AMBASSADOR_PITCH_MIN : undefined} maxLength={AMBASSADOR_PITCH_MAX} required={step === 2} />
        <small>Two or three sentences is plenty: clubs, study groups, class chats, teachers you know.</small>

        <label className="ambassador-check">
          <input type="checkbox" name="guardianOk" required={step === 2} defaultChecked={typed.guardianOk} />
          <span>I’m 13 or older, and if I’m under 18, my parent or guardian knows I’m applying.</span>
        </label>

        <button className="button primary" type="submit" disabled={pending}>
          <PaperPlaneTilt weight="bold" />
          {pending ? "Sending…" : "Send application"}
        </button>
        <button className="ambassador-back" type="button" onClick={() => go(1)}>
          <ArrowLeft weight="bold" />
          Back
        </button>
      </div>

      {state.status === "error" && (
        <p className="form-message error" role="alert">
          {state.message}
          {state.signedOut && <> <a className="text-link" href="/login?next=/ambassador" target="_blank" rel="noopener">Sign in in a new tab</a>, then send again here.</>}
        </p>
      )}
    </form>
  );
}

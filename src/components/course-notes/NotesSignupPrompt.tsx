"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { trackProductEvent } from "@/lib/product-analytics";
import { loadBrowserSupabase } from "@/lib/supabase/browser-lazy";
import {
  CLICK_KEY,
  parseClick,
  parseRest,
  parseVisit,
  planPrompt,
  recordDismiss,
  recordPage,
  recordShown,
  REST_KEY,
  SCROLL_MIN_MS,
  scrolledFarEnough,
  VISIT_KEY,
  readStorage,
  writeStorage,
  type PromptTrigger,
  type PromptVariant,
} from "@/lib/course-notes/signup-prompt";
import styles from "./notes-signup-prompt.module.css";

type Shown = { variant: PromptVariant; trigger: PromptTrigger; page: number; path: string };
type DismissMethod = "close" | "escape" | "backdrop";

const session = () => window.sessionStorage;
const local = () => window.localStorage;
const signedInNow = () => document.documentElement.dataset.session === "1";

/**
 * Free-account prompt for signed-out readers of the course notes (rules in src/lib/course-notes/signup-prompt.ts).
 * Renders nothing on the server or for signed-in readers, so crawlers see the notes unchanged; it floats over the page,
 * so it never moves the text. Signed in, it only reports a sign-up that started from the prompt.
 */
export function NotesSignupPrompt({ course, lesson }: { course: string; lesson?: string }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<Shown | null>(null);

  useEffect(() => {
    if (signedInNow()) {
      reportCompletion();
      return;
    }
    const path = window.location.pathname;
    const visit = recordPage(parseVisit(readStorage(session, VISIT_KEY)), path);
    writeStorage(session, VISIT_KEY, visit);
    const plan = planPrompt(visit, parseRest(readStorage(local, REST_KEY)), path, Date.now());
    if (!plan) return;

    let visibleMs = 0;
    let done = false;
    const show = (trigger: PromptTrigger) => {
      if (done || signedInNow()) return;
      // Never on top of another open dialog (Pepper, a report form); try again on the next tick.
      if (document.querySelector("dialog[open]")) return;
      done = true;
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
      writeStorage(session, VISIT_KEY, recordShown(parseVisit(readStorage(session, VISIT_KEY)), path, plan.variant));
      shownRef.current = { variant: plan.variant, trigger, page: plan.page, path };
      setShown(shownRef.current);
      trackProductEvent("notes_signup_prompt_view", { variant: plan.variant, trigger, page: Math.min(plan.page, 10), course, ...(lesson ? { lesson } : {}) });
    };
    const scrolled = () => visibleMs >= SCROLL_MIN_MS && scrolledFarEnough(window.scrollY, window.innerHeight, document.documentElement.scrollHeight);
    const onScroll = () => { if (scrolled()) show("scroll"); };
    // Only time the tab is visible counts as reading.
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      visibleMs += 1000;
      if (visibleMs >= plan.delayMs) show("time");
      else if (scrolled()) show("scroll");
    }, 1000);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      done = true;
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [course, lesson]);

  const base = useMemo(() => ({ course, ...(lesson ? { lesson } : {}) }), [course, lesson]);

  const dismiss = useCallback((method: DismissMethod) => {
    const current = shownRef.current;
    if (!current) return;
    shownRef.current = null;
    setShown(null);
    writeStorage(local, REST_KEY, recordDismiss(parseRest(readStorage(local, REST_KEY)), Date.now()));
    trackProductEvent("notes_signup_prompt_dismiss", { variant: current.variant, method, page: Math.min(current.page, 10), ...base });
  }, [base]);

  if (!shown) return null;

  const next = encodeURIComponent(shown.path);
  const click = (action: "signup" | "signin") => {
    trackProductEvent(action === "signup" ? "notes_signup_prompt_signup_click" : "notes_signup_prompt_signin_click", { variant: shown.variant, page: Math.min(shown.page, 10), ...base });
    writeStorage(session, VISIT_KEY, { ...parseVisit(readStorage(session, VISIT_KEY)), clicked: true });
    // Clicking through is not a dismissal: the rest count starts again.
    writeStorage(local, REST_KEY, { ...parseRest(readStorage(local, REST_KEY)), dismissals: 0 });
    writeStorage(local, CLICK_KEY, { variant: shown.variant, action, course, at: Date.now() });
  };
  const copy = {
    signupHref: `/login?mode=sign-up&next=${next}`,
    signinHref: `/login?next=${next}`,
    onSignup: () => click("signup"),
    onSignin: () => click("signin"),
  };

  return shown.variant === "dialog" ? <PromptDialog {...copy} onDismiss={dismiss} /> : <PromptCard {...copy} onDismiss={dismiss} />;
}

type CopyProps = { signupHref: string; signinHref: string; onSignup: () => void; onSignin: () => void; onDismiss: (method: DismissMethod) => void };

const LINE = "Practise every free past-paper question on this topic and save your progress.";

function PromptCard({ signupHref, signinHref, onSignup, onSignin, onDismiss }: CopyProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onDismiss("escape"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);
  // Not modal: the reader can keep reading and scrolling, so focus stays where it was.
  return (
    <section className={styles.card} role="dialog" aria-modal="false" aria-labelledby="notes-signup-card-title">
      <button type="button" className={styles.close} aria-label="Close account prompt" onClick={() => onDismiss("close")}>
        <span aria-hidden="true">×</span>
      </button>
      <p className={styles.kicker}>Free account</p>
      <h2 id="notes-signup-card-title" className={styles.title}>Keep revising for free</h2>
      <p className={styles.line}>{LINE}</p>
      <div className={styles.actions}>
        <Link prefetch={false} className="button primary" href={signupHref} onClick={onSignup}>Create free account</Link>
        <Link prefetch={false} className={styles.signin} href={signinHref} onClick={onSignin}>Sign in</Link>
      </div>
    </section>
  );
}

/** The bank's free-question gate dialog, reused as is (styles in globals.css). */
function PromptDialog({ signupHref, signinHref, onSignup, onSignin, onDismiss }: CopyProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    try {
      dialog.showModal();
    } catch {
      return;
    }
    closeRef.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
      if (dialog.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className="free-question-gate-dialog"
      aria-labelledby="notes-signup-dialog-title"
      onCancel={(event) => { event.preventDefault(); onDismiss("escape"); }}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss("backdrop"); }}
    >
      <button ref={closeRef} className="free-question-gate-close" type="button" aria-label="Close account prompt" onClick={() => onDismiss("close")}>
        <span aria-hidden="true">×</span>
      </button>
      <div className="free-question-gate-dialog-focus">
        <div className="free-question-gate-copy">
          <p className="free-question-gate-kicker">Free account</p>
          <h2 id="notes-signup-dialog-title">Keep revising for free</h2>
          <p className="free-question-gate-description">{LINE} The notes stay free either way.</p>
          <div className="free-question-gate-actions">
            <Link prefetch={false} className="button primary" href={signupHref} onClick={onSignup}>Create free account</Link>
            <p className="free-question-gate-account-link">
              <span>Already have an account?</span>{" "}
              <Link prefetch={false} className="free-question-gate-signin" href={signinHref} onClick={onSignin}>Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** Signed in with a fresh prompt click on this device: report it once, saying whether the account is new. */
function reportCompletion() {
  const click = parseClick(readStorage(local, CLICK_KEY), Date.now());
  if (!click) return;
  void loadBrowserSupabase()
    .then((supabase) => supabase.auth.getSession())
    .then(({ data }) => {
      const user = data.session?.user;
      if (!user) return;
      writeStorage(local, CLICK_KEY, null);
      const created = Date.parse(user.created_at ?? "");
      trackProductEvent("notes_signup_prompt_complete", { variant: click.variant, action: click.action, course: click.course, new_account: Number.isFinite(created) && created >= click.at - 60_000 });
    })
    .catch(() => { /* Analytics only. */ });
}

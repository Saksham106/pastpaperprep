"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { trackProductEvent } from "@/lib/product-analytics";
import { loadBrowserSupabase } from "@/lib/supabase/browser-lazy";
import {
  CLICK_KEY,
  fitsMargin,
  MARGIN_CARD_WIDTH,
  MARGIN_GAP,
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
  type PromptPlacement,
  type PromptTrigger,
} from "@/lib/course-notes/signup-prompt";
import styles from "./notes-signup-prompt.module.css";

/** An empty element the page renders where the inline card may go (just above "Practise this"). */
export const SIGNUP_SLOT_ATTR = "data-notes-signup-slot";
export function NotesSignupSlot() {
  return <div {...{ [SIGNUP_SLOT_ATTR]: "" }} />;
}

type Placed = { placement: PromptPlacement; page: number; path: string };
type DismissMethod = "close" | "escape" | "backdrop";

const session = () => window.sessionStorage;
const local = () => window.localStorage;
const signedInNow = () => document.documentElement.dataset.session === "1";
const slotElement = () => document.querySelector<HTMLElement>(`[${SIGNUP_SLOT_ATTR}]`);
const columnRight = () => (slotElement()?.closest("article") ?? document.querySelector("article"))?.getBoundingClientRect().right ?? window.innerWidth;
const marginFits = () => fitsMargin(window.innerWidth, columnRight());

/** Another dialog is open (Pepper's sheet, a report form) or the reader is typing: a timed prompt waits. */
function busy() {
  if (document.querySelector(`dialog[open], [role="dialog"]:not([data-notes-signup])`)) return true;
  const active = document.activeElement;
  return active instanceof HTMLElement && (active.isContentEditable || active.matches("input, textarea, select"));
}

/**
 * Free-account prompt for signed-out readers of the course notes (rules in src/lib/course-notes/signup-prompt.ts).
 * Renders nothing on the server or for signed-in readers, so crawlers see the notes unchanged. The card only floats in
 * an empty margin; where there is none it sits inline above practice, placed while that spot is still below the
 * screen, so nothing on screen moves. Signed in, it only reports a sign-up that started from the prompt.
 */
export function NotesSignupPrompt({ course, lesson, topicPractice = true }: { course: string; lesson?: string; topicPractice?: boolean }) {
  const [placed, setPlaced] = useState<Placed | null>(null);
  const placedRef = useRef<Placed | null>(null);
  const base = useMemo(() => ({ course, ...(lesson ? { lesson } : {}) }), [course, lesson]);

  /** Counts the prompt as shown: once per page, when it is on screen. */
  const markShown = useCallback((value: Placed, trigger: PromptTrigger) => {
    writeStorage(session, VISIT_KEY, recordShown(parseVisit(readStorage(session, VISIT_KEY)), value.path, value.placement === "modal" ? "dialog" : "card"));
    trackProductEvent("notes_signup_prompt_view", { variant: value.placement === "modal" ? "dialog" : "card", placement: value.placement, trigger, page: Math.min(value.page, 10), ...base });
  }, [base]);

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

    const place = (value: Placed) => {
      placedRef.current = value;
      setPlaced(value);
    };

    // Inline above practice only while that spot is below the screen, so adding it moves nothing the reader can see.
    const slotBelowScreen = () => {
      const slot = slotElement();
      return Boolean(slot && slot.getBoundingClientRect().top > window.innerHeight);
    };

    if (plan.variant === "card" && !marginFits()) {
      // No margin: place it inline now; a page opened at or past that spot gets none.
      if (slotBelowScreen()) place({ placement: "inline", page: plan.page, path });
      return;
    }

    let visibleMs = 0;
    let done = false;
    const show = (trigger: PromptTrigger) => {
      if (done || signedInNow() || busy()) return;
      let placement: PromptPlacement = plan.variant === "dialog" ? "modal" : "margin";
      // The margin can shrink after the page opens (a narrower window, late layout): fall back to inline, or wait.
      if (placement === "margin" && !marginFits()) {
        if (!slotBelowScreen()) return;
        placement = "inline";
      }
      done = true;
      window.clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
      const value = { placement, page: plan.page, path };
      place(value);
      // Inline counts once it is on screen.
      if (placement !== "inline") markShown(value, trigger);
    };
    const scrolled = () => visibleMs >= SCROLL_MIN_MS && scrolledFarEnough(window.scrollY, window.innerHeight, document.documentElement.scrollHeight);
    const onScroll = () => { if (scrolled()) show("scroll"); };
    // Only time the tab is visible counts as reading. A busy moment just retries on the next tick.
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
  }, [course, lesson, markShown]);

  const dismiss = useCallback((method: DismissMethod) => {
    const current = placedRef.current;
    if (!current) return;
    placedRef.current = null;
    setPlaced(null);
    writeStorage(local, REST_KEY, recordDismiss(parseRest(readStorage(local, REST_KEY)), Date.now()));
    trackProductEvent("notes_signup_prompt_dismiss", { variant: current.placement === "modal" ? "dialog" : "card", placement: current.placement, method, page: Math.min(current.page, 10), ...base });
  }, [base]);

  if (!placed) return null;

  const next = encodeURIComponent(placed.path);
  const variant = placed.placement === "modal" ? "dialog" : "card";
  const click = (action: "signup" | "signin") => {
    trackProductEvent(action === "signup" ? "notes_signup_prompt_signup_click" : "notes_signup_prompt_signin_click", { variant, placement: placed.placement, page: Math.min(placed.page, 10), ...base });
    writeStorage(session, VISIT_KEY, { ...parseVisit(readStorage(session, VISIT_KEY)), clicked: true });
    // Clicking through is not a dismissal: the rest count starts again.
    writeStorage(local, REST_KEY, { ...parseRest(readStorage(local, REST_KEY)), dismissals: 0 });
    writeStorage(local, CLICK_KEY, { variant, action, course, at: Date.now() });
  };
  const props: CopyProps = {
    line: topicPractice ? TOPIC_LINE : GENERAL_LINE,
    signupHref: `/login?mode=sign-up&next=${next}`,
    signinHref: `/login?next=${next}`,
    onSignup: () => click("signup"),
    onSignin: () => click("signin"),
    onDismiss: dismiss,
  };

  if (placed.placement === "modal") return <PromptDialog {...props} />;
  if (placed.placement === "margin") return <PromptCard {...props} floating />;
  const slot = slotElement();
  return slot ? createPortal(<PromptCard {...props} onSeen={() => markShown(placed, "reached")} />, slot) : null;
}

type CopyProps = { line: string; signupHref: string; signinHref: string; onSignup: () => void; onSignin: () => void; onDismiss: (method: DismissMethod) => void };

const TOPIC_LINE = "Practise every free past-paper question on this topic and save your progress.";
const GENERAL_LINE = "Practise free past-paper questions and save your progress.";

function PromptCard({ line, signupHref, signinHref, onSignup, onSignin, onDismiss, floating = false, onSeen }: CopyProps & { floating?: boolean; onSeen?: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const [fits, setFits] = useState(true);

  useEffect(() => {
    if (!floating) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && ref.current?.contains(document.activeElement)) onDismiss("escape"); };
    // Out of the way while the window is too narrow for the margin; back when it fits again.
    const onResize = () => setFits(marginFits());
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [floating, onDismiss]);

  // Inline, it counts once half of it has been on screen.
  const seenRef = useRef(onSeen);
  useEffect(() => { seenRef.current = onSeen; }, [onSeen]);
  useEffect(() => {
    const node = ref.current;
    if (floating || !node || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      seenRef.current?.();
    }, { threshold: 0.5 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [floating]);

  const style = floating ? { width: MARGIN_CARD_WIDTH, right: MARGIN_GAP } : undefined;
  // Not modal: the reader keeps reading and scrolling, so focus stays where it was.
  return (
    <section ref={ref} data-notes-signup="" hidden={floating && !fits} className={floating ? `${styles.card} ${styles.floating}` : `${styles.card} ${styles.inline}`} style={style} aria-labelledby="notes-signup-card-title">
      <button type="button" className={styles.close} aria-label="Close account prompt" onClick={() => onDismiss("close")}>
        <span aria-hidden="true">×</span>
      </button>
      <p className={styles.kicker}>Free account</p>
      <h2 id="notes-signup-card-title" className={styles.title}>Keep revising for free</h2>
      <p className={styles.line}>{line} The notes stay free either way.</p>
      <div className={styles.actions}>
        <Link prefetch={false} className="button primary" href={signupHref} onClick={onSignup}>Create free account</Link>
        <Link prefetch={false} className={styles.signin} href={signinHref} onClick={onSignin}>Sign in</Link>
      </div>
    </section>
  );
}

/** The bank's free-question gate dialog, reused as is (styles in globals.css). */
function PromptDialog({ line, signupHref, signinHref, onSignup, onSignin, onDismiss }: CopyProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Where the reader was, so closing puts them back there rather than on the page body.
    const previous = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    try {
      dialog.showModal();
    } catch {
      return;
    }
    closeRef.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
      if (dialog.open) dialog.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      data-notes-signup=""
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
          <p className="free-question-gate-description">{line} The notes stay free either way.</p>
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

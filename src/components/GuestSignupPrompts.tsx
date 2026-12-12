"use client";

// Free-account prompts for guests (no account) on bank pages: a card in the question list and a small bar after a few
// answer checks. Signed-in readers never see them; their in-list cards are about plans instead.
import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { UserPlus, X } from "@phosphor-icons/react";
import { ANONYMOUS_FREE_QUESTION_LIMIT } from "@/lib/free-question-gate";
import { trackProductEvent } from "@/lib/product-analytics";
import "./upgrade-nudges.css";

export type SignupPromptPlacement = "feed_signup" | "reveal_bar";

function trackSignupPrompt(kind: "view" | "click" | "dismiss", bank: string, placement: SignupPromptPlacement, action?: "sign_up" | "sign_in") {
  trackProductEvent(`signup_prompt_${kind}`, { bank, placement, ...(action ? { action } : {}) });
}

/** One view per placement and key per page, once half the prompt is on screen. */
function useSignupPromptView(bank: string, placement: SignupPromptPlacement, sentViews?: Set<string>, key = "") {
  const sentRef = useRef(false);
  const observerRef = useRef<IntersectionObserver | null>(null);
  useEffect(() => () => observerRef.current?.disconnect(), []);
  return useCallback((node: Element | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    const viewKey = `signup:${placement}:${key}`;
    const alreadySent = () => sentRef.current || Boolean(sentViews?.has(viewKey));
    if (!node || alreadySent()) return;
    const send = () => {
      if (alreadySent()) return;
      sentRef.current = true;
      sentViews?.add(viewKey);
      trackSignupPrompt("view", bank, placement);
    };
    if (typeof IntersectionObserver === "undefined") { send(); return; }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
      send();
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(node);
    observerRef.current = observer;
  }, [bank, placement, sentViews, key]);
}

/**
 * While the bar is on the page, `--bottom-bar-space` on the root holds its height plus its gap, and the floating Pepper
 * button (helper.module.css) rises by that much, so it never covers the bar's buttons at any width.
 */
function useBottomBarSpace() {
  const observerRef = useRef<ResizeObserver | null>(null);
  useEffect(() => () => {
    observerRef.current?.disconnect();
    document.documentElement.style.removeProperty("--bottom-bar-space");
  }, []);
  return useCallback((node: HTMLElement | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    const root = document.documentElement;
    if (!node) { root.style.removeProperty("--bottom-bar-space"); return; }
    const update = () => root.style.setProperty("--bottom-bar-space", `${Math.ceil(node.getBoundingClientRect().height) + 12}px`);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    observerRef.current = observer;
  }, []);
}

/** "1,204 more free Physics 0625 questions": what a free account adds over the guest's 20. Null until the index is in. */
export function moreFreeQuestionsLine(bankFreeCount: number | undefined, bankName: string): string | null {
  if (!bankFreeCount) return null;
  const more = bankFreeCount - ANONYMOUS_FREE_QUESTION_LIMIT;
  if (more <= 0) return null;
  return `${more.toLocaleString("en-US")} more free ${bankName} ${more === 1 ? "question" : "questions"}`;
}

type PromptLinks = { bank: string; signupHref: string; signinHref: string };

/** In-list card: what a free account gives, in the card rotation (never dismissible, like the plan cards). */
export function FeedSignupCard({ bank, bankName, bankFreeCount, signupHref, signinHref, slot, sentViews }: PromptLinks & { bankName: string; bankFreeCount?: number; slot: number; sentViews?: Set<string> }) {
  const viewRef = useSignupPromptView(bank, "feed_signup", sentViews, String(slot));
  const more = moreFreeQuestionsLine(bankFreeCount, bankName);
  return (
    <aside ref={viewRef} className="upgrade-card is-value is-signup has-icon" aria-label="Free account">
      <span className="upgrade-card-icon" aria-hidden="true"><UserPlus weight="bold" /></span>
      <div>
        <p className="upgrade-eyebrow">Free account</p>
        <h3>{more ? `Get ${more}` : "Keep practising for free"}</h3>
        <p>Guests get {ANONYMOUS_FREE_QUESTION_LIMIT} questions. A free account opens the rest, saves questions and tracks what you got right.</p>
        <div className="upgrade-actions">
          <Link prefetch={false} className="button primary" href={signupHref} onClick={() => trackSignupPrompt("click", bank, "feed_signup", "sign_up")}>Create free account</Link>
          <Link prefetch={false} className="upgrade-signin" href={signinHref} onClick={() => trackSignupPrompt("click", bank, "feed_signup", "sign_in")}>Sign in</Link>
        </div>
      </div>
    </aside>
  );
}

/** Small bar that sticks to the bottom of the question list after a guest's third answer check. Closes for the visit. */
export function GuestSignupBar({ bank, bankName, bankFreeCount, signupHref, signinHref, onDismiss }: PromptLinks & { bankName: string; bankFreeCount?: number; onDismiss: () => void }) {
  const viewRef = useSignupPromptView(bank, "reveal_bar");
  const spaceRef = useBottomBarSpace();
  const more = moreFreeQuestionsLine(bankFreeCount, bankName);
  const ref = useCallback((node: HTMLDivElement | null) => { viewRef(node); spaceRef(node); }, [viewRef, spaceRef]);
  return (
    <div ref={ref} className="guest-signup-bar" role="region" aria-label="Free account">
      <p><strong>Keep track of what you got right.</strong> <span>{more ? `A free account saves your results and adds ${more}.` : "A free account saves your results and opens every free question."}</span></p>
      <div className="guest-signup-bar-actions">
        <Link prefetch={false} className="button primary" href={signupHref} onClick={() => trackSignupPrompt("click", bank, "reveal_bar", "sign_up")}>Create free account</Link>
        <Link prefetch={false} className="upgrade-signin" href={signinHref} onClick={() => trackSignupPrompt("click", bank, "reveal_bar", "sign_in")}>Sign in</Link>
      </div>
      <button type="button" className="guest-signup-bar-close" aria-label="Close" onClick={() => { trackSignupPrompt("dismiss", bank, "reveal_bar"); onDismiss(); }}><X weight="bold" aria-hidden="true" /></button>
    </div>
  );
}

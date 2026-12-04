"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ProductId } from "@/lib/access";
import type { BankSlug } from "@/lib/banks";
import type { CheckoutErrorCopy } from "@/lib/checkout-errors";
import { requestCheckout } from "@/lib/checkout-request";
import type { CheckoutResumeOffer } from "@/lib/checkout-resume";
import { trackProductEvent } from "@/lib/product-analytics";
import { accountIdFromCookieHeader, documentHasSupabaseAuthCookie } from "@/lib/supabase/auth-cookie";
import styles from "./CheckoutResumeNotice.module.css";

export type CheckoutResumePlacement = "dashboard" | "bank";

const SEEN_KEY = "ppp:checkout-resume";
const CLEAR_KEY = "ppp:checkout-resume-clear";
/** "Nothing to resume" is remembered this long per tab, so most page views make no request. */
const CLEAR_TTL_MS = 30 * 60 * 1000;
/** Shown on at most this many different days per abandoned checkout. */
const MAX_DAYS = 2;
const MEMORY = 30;
const CLICKED_KEY = "ppp:checkout-resume-clicked";
/** After a student uses the prompt, a checkout they leave again doesn't bring it back for this long. */
const QUIET_AFTER_CLICK_MS = 7 * 24 * 60 * 60 * 1000;

type Seen = Record<string, { days: string[]; done?: boolean }>;

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function read(storage: "localStorage" | "sessionStorage", key: string) {
  try { return window[storage].getItem(key); } catch { return null; }
}

function write(storage: "localStorage" | "sessionStorage", key: string, value: string) {
  try { window[storage].setItem(key, value); } catch { /* Storage blocked. */ }
}

function readSeen(): Seen {
  try {
    const parsed: unknown = JSON.parse(read("localStorage", SEEN_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Seen : {};
  } catch { return {}; }
}

function saveSeen(seen: Seen) {
  const entries = Object.entries(seen).slice(-MEMORY);
  const value = JSON.stringify(Object.fromEntries(entries));
  write("localStorage", SEEN_KEY, value);
  return read("localStorage", SEEN_KEY) === value;
}

/**
 * Whether this account may see the prompt for this checkout today. Counts distinct days, so it can
 * follow the student across pages on the same day. If storage is blocked we can't count, so it never shows.
 */
export function claimResumeView(accountId: string, sessionId: string, day = today()): { show: boolean; dayNumber: number } {
  const key = `${accountId}|${sessionId}`;
  const seen = readSeen();
  const entry = seen[key] ?? { days: [] };
  if (entry.done) return { show: false, dayNumber: entry.days.length };
  if (entry.days.includes(day)) return { show: true, dayNumber: entry.days.indexOf(day) + 1 };
  if (entry.days.length >= MAX_DAYS) return { show: false, dayNumber: entry.days.length };
  const next = { ...entry, days: [...entry.days, day] };
  delete seen[key];
  return saveSeen({ ...seen, [key]: next }) ? { show: true, dayNumber: next.days.length } : { show: false, dayNumber: 0 };
}

/** "Not now" or a click: this checkout's prompt is finished for good. A click also starts a quiet week for the account. */
export function finishResume(accountId: string, sessionId: string, clicked = false, now = Date.now()) {
  const key = `${accountId}|${sessionId}`;
  const seen = readSeen();
  saveSeen({ ...seen, [key]: { days: seen[key]?.days ?? [], done: true } });
  if (clicked) write("localStorage", CLICKED_KEY, `${accountId}|${now}`);
}

export function quietAfterClick(accountId: string, now = Date.now()) {
  const [id, at] = (read("localStorage", CLICKED_KEY) ?? "").split("|");
  return id === accountId && now - Number(at) < QUIET_AFTER_CLICK_MS;
}

function recentlyClear(accountId: string) {
  const [id, until] = (read("sessionStorage", CLEAR_KEY) ?? "").split("|");
  return id === accountId && Number(until) > Date.now();
}

function readOffer(value: unknown): CheckoutResumeOffer | null {
  if (!value || typeof value !== "object") return null;
  const offer = value as Record<string, unknown>;
  const banks = offer.selectedBankIds;
  if (typeof offer.sessionId !== "string" || typeof offer.productId !== "string" || typeof offer.label !== "string" || typeof offer.price !== "string") return null;
  if (offer.interval !== "monthly" && offer.interval !== "annual") return null;
  if (banks !== undefined && !(Array.isArray(banks) && banks.every((id) => typeof id === "string"))) return null;
  return {
    sessionId: offer.sessionId,
    startedAt: typeof offer.startedAt === "string" ? offer.startedAt : "",
    interval: offer.interval,
    productId: offer.productId as ProductId,
    ...(banks ? { selectedBankIds: banks as BankSlug[] } : {}),
    label: offer.label,
    price: offer.price,
    ...(typeof offer.banks === "string" ? { banks: offer.banks } : {}),
    ...(offer.billedYearly === true ? { billedYearly: true as const } : {}),
    ...(typeof offer.monthlyPrice === "string" ? { monthlyPrice: offer.monthlyPrice } : {}),
  };
}

function defaultNavigate(url: string) { window.location.assign(url); }

/**
 * "Pick up where you left off": for a signed-in student who left a plan checkout unpaid in the last
 * week and has no plan. One button reopens checkout for the same plan; annual leavers can start
 * monthly instead. Silent for everyone else, and on at most two days per abandoned checkout.
 */
export function CheckoutResumeNotice({ placement, className, navigate = defaultNavigate }: { placement: CheckoutResumePlacement; className?: string; navigate?: (url: string) => void }) {
  const [shown, setShown] = useState<{ offer: CheckoutResumeOffer; accountId: string; dayNumber: number } | null>(null);
  const [pending, setPending] = useState<"continue" | "monthly" | null>(null);
  const [error, setError] = useState<CheckoutErrorCopy | null>(null);
  const viewed = useRef<string | null>(null);
  // Each click gets a number; "Not now" or leaving the page voids it, so a late answer can't redirect.
  const attempt = useRef(0);
  useEffect(() => () => { attempt.current += 1; }, []);

  const check = useCallback(async () => {
    const accountId = accountIdFromCookieHeader(document.cookie);
    if (!accountId || !documentHasSupabaseAuthCookie(document.cookie) || recentlyClear(accountId) || quietAfterClick(accountId)) return;
    try {
      const response = await fetch("/api/billing/checkout-resume", { cache: "no-store" });
      if (!response.ok) return; // Best effort: no prompt.
      const offer = readOffer((await response.json() as { resume?: unknown })?.resume);
      if (accountId !== accountIdFromCookieHeader(document.cookie)) return;
      if (!offer) {
        write("sessionStorage", CLEAR_KEY, `${accountId}|${Date.now() + CLEAR_TTL_MS}`);
        return;
      }
      const claim = claimResumeView(accountId, offer.sessionId);
      if (claim.show) setShown({ offer, accountId, dayNumber: claim.dayNumber });
    } catch { /* No prompt. */ }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the network answer, once per mount
  useEffect(() => { void check(); }, [check]);

  useEffect(() => {
    if (!shown) return;
    const key = `${shown.accountId}|${shown.offer.sessionId}`;
    if (viewed.current === key) return;
    viewed.current = key;
    trackProductEvent("checkout_resume_view", { placement, interval: shown.offer.interval, productId: shown.offer.productId, day: shown.dayNumber });
  }, [shown, placement]);

  if (!shown) return null;
  const { offer, accountId } = shown;

  async function resume(action: "continue" | "monthly") {
    if (pending) return;
    trackProductEvent("checkout_resume_click", { placement, action, interval: offer.interval, productId: offer.productId });
    finishResume(accountId, offer.sessionId, true);
    setPending(action);
    setError(null);
    const current = ++attempt.current;
    const result = await requestCheckout({
      interval: action === "monthly" ? "monthly" : offer.interval,
      productId: offer.productId,
      ...(offer.selectedBankIds ? { selectedBankIds: offer.selectedBankIds } : {}),
      source: "resume",
    });
    if (attempt.current !== current) return;
    setPending(null);
    if (result.kind === "redirect") navigate(result.url);
    else if (result.kind === "manage") navigate("/account/subscription");
    else if (result.kind === "error") setError(result.copy);
    else setShown(null);
  }

  function dismiss() {
    attempt.current += 1;
    trackProductEvent("checkout_resume_dismiss", { placement, interval: offer.interval, productId: offer.productId });
    finishResume(accountId, offer.sessionId);
    setShown(null);
  }

  const action = error?.action;
  return (
    <div className={[styles.slot, className].filter(Boolean).join(" ")} data-placement={placement}>
      <div className={styles.notice} role="status">
        <div className={styles.message}>
          <p className={styles.title}>Finish setting up your plan?</p>
          <p className={styles.detail}>{offer.banks ?? offer.label} <span className={styles.price}><span className={styles.dot}>· </span>{offer.price}{offer.billedYearly ? ", billed yearly" : ""}</span></p>
          {error ? <p className={styles.error} role="alert">{error.message}{action?.kind === "link" ? <> <Link href={action.href}>{action.label}</Link></> : null}</p> : null}
        </div>
        <div className={styles.actions}>
          <button className={`button primary ${styles.action}`} type="button" disabled={pending !== null} onClick={() => resume("continue")}>{pending === "continue" ? "Opening checkout…" : "Continue to checkout"}</button>
          {offer.interval === "annual" && offer.monthlyPrice
            ? <button className={styles.monthly} type="button" disabled={pending !== null} onClick={() => resume("monthly")}>{pending === "monthly" ? "Opening checkout…" : `Monthly instead · ${offer.monthlyPrice}`}</button>
            : null}
        </div>
        <button className={styles.dismiss} type="button" aria-label="Not now" onClick={dismiss}><X weight="bold" aria-hidden="true" /></button>
      </div>
    </div>
  );
}

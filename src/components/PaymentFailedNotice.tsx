"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { AccessEndingNotice } from "@/lib/access-end-reminder";
import { PAYMENT_FAILURE_REASONS, retryAllowed, type PaymentFailedNotice as Notice, type PaymentFailureReason } from "@/lib/payment-failed-notice";
import { trackProductEvent } from "@/lib/product-analytics";
import { accountIdFromCookieHeader, documentHasSupabaseAuthCookie } from "@/lib/supabase/auth-cookie";
import { loadBrowserSupabase } from "@/lib/supabase/browser-lazy";
import styles from "./PaymentFailedNotice.module.css";

export type PaymentNoticePlacement = "dashboard" | "account" | "bank" | "pricing";
type EventPlacement = PaymentNoticePlacement | "checkout";

const DISMISS_KEY = "ppp:payment-notice-dismissed";
const CLEAR_KEY = "ppp:payment-notice-clear";
const CLEAR_TTL_MS = 15 * 60 * 1000;

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function read(storage: "localStorage" | "sessionStorage", key: string) {
  try { return window[storage].getItem(key); } catch { return null; }
}

function write(storage: "localStorage" | "sessionStorage", key: string, value: string | null) {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, value);
  } catch { /* Storage blocked: the notice simply shows again. */ }
}

/** The signed-in account per the session cookie (decoded, not verified; the server authorizes every read). */
function currentAccount() {
  return accountIdFromCookieHeader(document.cookie);
}

/** A recent "nothing to pay" answer for this account, so healthy subscribers don't ask on every page. */
function recentlyClear(accountId: string | undefined) {
  if (!accountId) return false;
  const [id, until] = (read("sessionStorage", CLEAR_KEY) ?? "").split("|");
  return id === accountId && Number(until) > Date.now();
}

/** "Hide for today" covers one account's one bill, never another account's or a newer bill. */
function dismissalKey(accountId: string | undefined, invoiceId: string) {
  return `${accountId ?? ""}|${invoiceId}|${today()}`;
}

function money(cents: number, currency: string) {
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100); } catch { return null; }
}

function shortDate(iso: string) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date) : null;
}

export function noticeState(notice: Notice): "grace" | "ended" | "no_date" {
  return notice.accessEnded ? "ended" : notice.accessEndsAt ? "grace" : "no_date";
}

const REASON_COPY: Record<PaymentFailureReason, string> = {
  insufficient_funds: "Your card didn't have enough funds.",
  declined: "Your bank declined it. Some banks block online or international payments until you allow them.",
  link_declined: "The payment through Link was declined.",
  expired_card: "Your saved card has expired.",
  incorrect_details: "Your saved card details were rejected.",
  card_unusable: "Your bank won't accept payments on this card.",
  authentication_required: "Your bank needs you to confirm this payment.",
};

export function reasonCopy(reason: PaymentFailureReason | null) {
  return reason ? REASON_COPY[reason] ?? null : null;
}

/** First line: what happened, in plain words. */
export function noticeTitle(notice: Notice) {
  const amount = money(notice.amountCents, notice.currency);
  return amount ? `Your ${amount} renewal payment didn't go through.` : "Your renewal payment didn't go through.";
}

/** Second line: why, what Stripe does next, and what it means for access. */
export function noticeDetail(notice: Notice, placement: PaymentNoticePlacement) {
  const parts: string[] = [];
  const why = reasonCopy(notice.reason);
  if (why) parts.push(why);
  const retry = notice.nextRetryAt ? shortDate(notice.nextRetryAt) : null;
  // Stripe only re-runs a retry with the same card when the card itself isn't the problem.
  const autoRetry = retry && retryAllowed(notice.reason, true) ? retry : null;
  const ends = notice.accessEndsAt ? shortDate(notice.accessEndsAt) : null;
  if (notice.accessEnded) parts.push("Your access is paused until it's paid.");
  else if (autoRetry && ends) parts.push(`We'll try again automatically on ${autoRetry}. You keep access until ${ends}.`);
  else if (ends) parts.push(`You keep access until ${ends}.`);
  else if (autoRetry) parts.push(`We'll try again automatically on ${autoRetry}.`);
  // On pricing the student came to buy: paying is also the way to change plan.
  if (placement === "pricing") parts.push("Pay it to change your plan.");
  return parts.join(" ");
}

type RetryFeedback =
  | { kind: "pending" }
  | { kind: "paid" }
  | { kind: "message"; text: string; hideRetry: boolean };

function retryFeedback(status: unknown, reason: PaymentFailureReason | null): RetryFeedback {
  if (status === "declined") {
    if (reason === "insufficient_funds") return { kind: "message", text: "Still not enough funds on that card. Try a different card, or retry once you've topped up.", hideRetry: false };
    const why = reasonCopy(reason);
    const blocked = reason !== null && !retryAllowed(reason, true);
    return { kind: "message", text: `Declined again.${why && blocked ? ` ${why}` : ""} Try a different card.`, hideRetry: blocked };
  }
  if (status === "not_retryable") return { kind: "message", text: "This card can't be charged again. Use a different card.", hideRetry: true };
  if (status === "pending") return { kind: "message", text: "Your payment is processing. This can take a minute.", hideRetry: true };
  return { kind: "message", text: "We couldn't retry just now. Try a different card, or email hello@pastpaperprep.com.", hideRetry: false };
}

const REASONS = new Set<string>(PAYMENT_FAILURE_REASONS);
const readReason = (value: unknown): PaymentFailureReason | null => typeof value === "string" && REASONS.has(value) ? value as PaymentFailureReason : null;

/** Charges the shown bill again with the saved card. The server re-derives the bill and verifies "paid". */
async function retrySavedCard(invoiceId: string): Promise<{ status: unknown; reason: PaymentFailureReason | null }> {
  try {
    const response = await fetch("/api/billing/payment-notice/retry", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invoiceId }),
    });
    const body = await response.json().catch(() => null) as { status?: unknown; reason?: unknown } | null;
    return { status: body?.status ?? "error", reason: readReason(body?.reason) };
  } catch {
    return { status: "error", reason: null };
  }
}

function trustedPortalUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "billing.stripe.com" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function defaultNavigate(url: string) { window.location.assign(url); }

/** Opens Stripe's billing portal; false when it couldn't (the caller shows the error). */
async function openBillingPortal(navigate: (url: string) => void) {
  try {
    const response = await fetch("/api/billing/portal", { method: "POST" });
    const url = response.ok ? trustedPortalUrl((await response.json() as { url?: unknown })?.url) : null;
    if (!url) return false;
    navigate(url);
    return true;
  } catch {
    return false;
  }
}

type NoticeResponse = { ok: false } | { ok: true; notice: Notice | null; ending: AccessEndingNotice | null; purchaseBlocked: boolean; invoicePaid: boolean };

/** The plan-ending strip shows where students study and on their account, not on pricing. */
const ENDING_PLACEMENTS = new Set<PaymentNoticePlacement>(["dashboard", "account", "bank"]);

function readEnding(value: unknown): AccessEndingNotice | null {
  if (!value || typeof value !== "object") return null;
  const { endsAt, interval } = value as { endsAt?: unknown; interval?: unknown };
  if (typeof endsAt !== "string" || !Number.isFinite(Date.parse(endsAt)) || (interval !== "monthly" && interval !== "annual")) return null;
  return { endsAt, interval };
}

export function endingCopy(ending: AccessEndingNotice) {
  const date = shortDate(ending.endsAt);
  return date ? `Your plan ends on ${date} and won't renew.` : "Your plan ends soon and won't renew.";
}

async function fetchNotice(invoiceId?: string): Promise<NoticeResponse> {
  try {
    const url = invoiceId ? `/api/billing/payment-notice?invoice=${encodeURIComponent(invoiceId)}` : "/api/billing/payment-notice";
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return { ok: false };
    const body = await response.json() as { notice?: Notice | null; ending?: unknown; purchaseBlocked?: unknown; invoicePaid?: unknown };
    if (!body || typeof body !== "object" || typeof body.purchaseBlocked !== "boolean") return { ok: false };
    return { ok: true, notice: body.notice ?? null, ending: readEnding(body.ending), purchaseBlocked: body.purchaseBlocked, invoicePaid: body.invoicePaid === true };
  } catch {
    return { ok: false };
  }
}

type NoticeAction = "pay" | "different_card" | "confirm" | "portal" | "retry";

function track(name: "payment_failed_notice_view" | "payment_failed_notice_click", placement: EventPlacement, notice: Notice | null, action?: NoticeAction) {
  trackProductEvent(name, {
    placement, state: notice ? noticeState(notice) : "no_date", action: action ?? (notice?.payUrl ? "pay" : "portal"),
    ...(placement === "checkout" ? {} : { reason: notice?.reason ?? "unknown", can_retry: notice?.canRetry ?? false }),
  });
}

/** Re-runs `onReturn` when the student comes back to this tab (after paying in another). */
function useOnReturn(onReturn: () => void) {
  useEffect(() => {
    function handle() { if (document.visibilityState !== "hidden") onReturn(); }
    window.addEventListener("focus", handle);
    document.addEventListener("visibilitychange", handle);
    return () => {
      window.removeEventListener("focus", handle);
      document.removeEventListener("visibilitychange", handle);
    };
  }, [onReturn]);
}

/** Calls `onChange` when the signed-in account changes in this tab (sign-out, or sign-in as someone else). */
function useAccountChange(onChange: () => void) {
  useEffect(() => {
    let last = currentAccount();
    let active = true;
    let subscription: { unsubscribe(): void } | undefined;
    void loadBrowserSupabase().then((supabase) => {
      if (!active) return;
      subscription = supabase.auth.onAuthStateChange((_event, session) => {
        const id = session?.user?.id?.toLowerCase();
        if (id === last) return;
        last = id;
        onChange();
      }).data.subscription;
    }).catch(() => { /* No auth client: account changes are still caught on return to the tab. */ });
    return () => { active = false; subscription?.unsubscribe(); };
  }, [onChange]);
}

/**
 * Shown only to signed-in accounts whose latest renewal failed. Silent everywhere else:
 * nothing renders until the server confirms an unpaid renewal for the account signed in now.
 */
export function PaymentFailedNotice({ placement, className, navigate = defaultNavigate }: { placement: PaymentNoticePlacement; className?: string; navigate?: (url: string) => void }) {
  const [shown, setShown] = useState<{ notice: Notice; accountId: string | undefined } | null>(null);
  const [ending, setEnding] = useState<{ ending: AccessEndingNotice; accountId: string | undefined } | null>(null);
  const [portalPending, setPortalPending] = useState(false);
  const [portalError, setPortalError] = useState(false);
  const [retry, setRetry] = useState<RetryFeedback | null>(null);
  const [retryHidden, setRetryHidden] = useState(false);
  const request = useRef(0);
  const viewed = useRef<string | null>(null);
  const awaitingPayment = useRef(false);
  const shownInvoice = useRef<string | null>(null);

  const check = useCallback(async () => {
    // Latest request wins, and only for the account that asked: a slow answer never restores a stale bill.
    const id = ++request.current;
    const accountId = currentAccount();
    if (!documentHasSupabaseAuthCookie(document.cookie) || recentlyClear(accountId)) {
      shownInvoice.current = null;
      setShown(null);
      setEnding(null);
      return;
    }
    const result = await fetchNotice();
    if (id !== request.current || accountId !== currentAccount() || !result.ok) return; // Best effort.
    const next = result.notice;
    // A plan-ending strip hidden for today needs no re-check on every page, like "nothing to pay".
    const endingLive = result.ending && read("localStorage", DISMISS_KEY) !== dismissalKey(accountId, `ending:${result.ending.endsAt}`) ? result.ending : null;
    if (!next && !endingLive && accountId) write("sessionStorage", CLEAR_KEY, `${accountId}|${Date.now() + CLEAR_TTL_MS}`);
    if (next || endingLive) write("sessionStorage", CLEAR_KEY, null);
    const visible = next && read("localStorage", DISMISS_KEY) !== dismissalKey(accountId, next.invoiceId) ? next : null;
    // A different bill (or none) starts fresh; the same bill keeps the student's retry feedback.
    if (shownInvoice.current !== (visible?.invoiceId ?? null)) { setRetry(null); setRetryHidden(false); }
    shownInvoice.current = visible?.invoiceId ?? null;
    setShown(visible ? { notice: visible, accountId } : null);
    setEnding(!next && endingLive && ENDING_PLACEMENTS.has(placement) ? { ending: endingLive, accountId } : null);
  }, [placement]);

  const reset = useCallback(() => {
    request.current += 1; // Drops any answer still in flight for the previous account.
    awaitingPayment.current = false;
    setShown(null);
    setEnding(null);
    setPortalError(false);
    setRetry(null);
    setRetryHidden(false);
    shownInvoice.current = null;
    void check();
  }, [check]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the network answer, once per mount
  useEffect(() => { void check(); }, [check]);
  useAccountChange(reset);
  // Back in this tab: another account may have signed in elsewhere, or the bill may now be paid.
  useOnReturn(useCallback(() => {
    if ((shown && shown.accountId !== currentAccount()) || (ending && ending.accountId !== currentAccount())) reset();
    else if (awaitingPayment.current) void check();
  }, [shown, ending, reset, check]));

  useEffect(() => {
    if (!shown) return;
    const key = `${shown.accountId ?? ""}|${shown.notice.invoiceId}`;
    if (viewed.current === key) return;
    viewed.current = key;
    track("payment_failed_notice_view", placement, shown.notice);
  }, [shown, placement]);

  useEffect(() => {
    if (!ending) return;
    const key = `${ending.accountId ?? ""}|ending:${ending.ending.endsAt}`;
    if (viewed.current === key) return;
    viewed.current = key;
    trackProductEvent("access_ending_notice_view", { placement, interval: ending.ending.interval });
  }, [ending, placement]);

  if (!shown && ending) {
    const { ending: plan, accountId } = ending;
    return (
      <div className={[styles.slot, className].filter(Boolean).join(" ")} data-placement={placement}>
        <div className={styles.notice} role="status" data-state="ending">
          <p className={styles.message}>{endingCopy(plan)}</p>
          <Link className={`button primary ${styles.action}`} href="/subscription/cancel?from=notice" onClick={() => trackProductEvent("access_ending_notice_click", { placement, interval: plan.interval })}>Keep my plan</Link>
          <button className={styles.dismiss} type="button" aria-label="Hide for today" onClick={() => { write("localStorage", DISMISS_KEY, dismissalKey(accountId, `ending:${plan.endsAt}`)); setEnding(null); }}><X weight="bold" aria-hidden="true" /></button>
        </div>
      </div>
    );
  }
  if (!shown) return null;
  const { notice, accountId } = shown;
  const state = noticeState(notice);
  const confirm = notice.reason === "authentication_required";
  const showRetry = notice.canRetry && !retryHidden && retry?.kind !== "paid";

  function clicked(action: NoticeAction) {
    awaitingPayment.current = true;
    track("payment_failed_notice_click", placement, notice, action);
  }

  async function openPortal() {
    clicked("portal");
    setPortalPending(true);
    setPortalError(false);
    if (!await openBillingPortal(navigate)) setPortalError(true);
    setPortalPending(false);
  }

  async function retryCard() {
    clicked("retry");
    setRetry({ kind: "pending" });
    const result = await retrySavedCard(notice.invoiceId);
    trackProductEvent("payment_failed_retry_result", { placement, result: typeof result.status === "string" ? result.status : "error", reason: result.reason ?? notice.reason ?? "unknown" });
    if (result.status === "paid") {
      awaitingPayment.current = false;
      setRetry({ kind: "paid" });
      return;
    }
    const feedback = retryFeedback(result.status, result.reason);
    if (feedback.kind === "message" && feedback.hideRetry) setRetryHidden(true);
    setRetry(feedback);
    // The bill moved on (paid elsewhere, or a newer one): show what the server says now.
    if (result.status === "stale" || result.status === "pending") void check();
  }

  function dismiss() {
    write("localStorage", DISMISS_KEY, dismissalKey(accountId, notice.invoiceId));
    setShown(null);
  }

  if (retry?.kind === "paid") {
    return (
      <div className={[styles.slot, className].filter(Boolean).join(" ")} data-placement={placement}>
        <div className={styles.notice} role="status" data-state="paid">
          <p className={styles.message}><strong className={styles.title}>Payment received. You&apos;re all set.</strong></p>
          <button className={styles.dismiss} type="button" aria-label="Close" onClick={() => setShown(null)}><X weight="bold" aria-hidden="true" /></button>
        </div>
      </div>
    );
  }

  return (
    <div className={[styles.slot, className].filter(Boolean).join(" ")} data-placement={placement}>
      <div className={styles.notice} role="status" data-state={state}>
        <div className={styles.message}>
          <p className={styles.title}>{noticeTitle(notice)}</p>
          <p className={styles.detail}>{noticeDetail(notice, placement)}</p>
          {retry?.kind === "message" ? <p className={styles.feedback} role="alert">{retry.text}</p> : null}
          {portalError ? <p className={styles.error} role="alert">The billing portal didn&apos;t open. Try again or email hello@pastpaperprep.com.</p> : null}
        </div>
        <div className={styles.actions}>
          {notice.payUrl
            ? <a className={`button primary ${styles.action}`} href={notice.payUrl} target="_blank" rel="noopener noreferrer" onClick={() => clicked(confirm ? "confirm" : "different_card")}>{confirm ? "Confirm payment" : "Use a different card"}</a>
            : <button className={`button primary ${styles.action}`} type="button" disabled={portalPending} onClick={openPortal}>Update card</button>}
          {showRetry
            ? <button className={`button secondary ${styles.action}`} type="button" disabled={retry?.kind === "pending"} onClick={retryCard}>{retry?.kind === "pending" ? "Retrying…" : "Retry my card"}</button>
            : null}
        </div>
        <button className={styles.dismiss} type="button" aria-label="Hide for today" onClick={dismiss}><X weight="bold" aria-hidden="true" /></button>
      </div>
    </div>
  );
}

type StepState =
  | { kind: "loading" }
  | { kind: "ready"; notice: Notice | null }
  | { kind: "paid" };

/**
 * The one step in a checkout that a failed renewal blocks: pay that bill. Opens Stripe's hosted
 * invoice, or the billing portal when Stripe gives no invoice link (for example a first payment
 * that never completed). Each click binds verification to the bill on show at that moment; on
 * return the server must confirm that exact bill is paid and that checkout would no longer refuse
 * before this says so and calls `onResolved` (so the parent re-checks its own eligibility).
 * Without that proof nothing is announced and the step stays.
 */
export function PayFailedRenewalButton({ navigate = defaultNavigate, onResolved }: { navigate?: (url: string) => void; onResolved?: () => void }) {
  const [state, setState] = useState<StepState>({ kind: "loading" });
  const [portalPending, setPortalPending] = useState(false);
  const [portalError, setPortalError] = useState(false);
  const request = useRef(0);
  /** The bill whose button was clicked last, and for which account; the only bill a return check may prove. */
  const clickedBill = useRef<{ invoiceId: string | null; accountId: string | undefined } | null>(null);
  const resolved = useRef(onResolved);
  useEffect(() => { resolved.current = onResolved; }, [onResolved]);

  const check = useCallback(async () => {
    const id = ++request.current;
    const accountId = currentAccount();
    const bill = clickedBill.current?.accountId === accountId ? clickedBill.current : null;
    const invoiceId = bill?.invoiceId ?? undefined;
    const result = await fetchNotice(invoiceId);
    // Stale: a newer check started, the account changed, or a newer click rebound the proof.
    if (id !== request.current || accountId !== currentAccount() || clickedBill.current !== bill) return;
    if (!result.ok) {
      // A failed first check falls back to the portal; a failed re-check keeps the verified link.
      setState((current) => current.kind === "loading" ? { kind: "ready", notice: null } : current);
      return;
    }
    const proven = Boolean(invoiceId) && result.invoicePaid;
    if (proven && !result.purchaseBlocked) {
      setState({ kind: "paid" });
      resolved.current?.();
      return;
    }
    // That bill is paid but something else still blocks: its proof is spent; the next bill needs its own click.
    if (proven) clickedBill.current = null;
    setState((current) => {
      // Keep the link we had unless the server proved that bill paid (then the next blocker, or the portal).
      const kept = current.kind === "ready" && !proven ? current.notice : null;
      const notice = result.notice ?? kept;
      if (current.kind === "loading") track("payment_failed_notice_view", "checkout", notice);
      return { kind: "ready", notice };
    });
  }, []);

  const reset = useCallback(() => {
    request.current += 1;
    clickedBill.current = null;
    setState({ kind: "loading" });
    void check();
  }, [check]);

  useEffect(() => { void check(); }, [check]);
  useAccountChange(reset);
  useOnReturn(useCallback(() => {
    const bill = clickedBill.current;
    if (!bill) return;
    if (bill.accountId !== currentAccount()) reset();
    else void check();
  }, [reset, check]));

  if (state.kind === "paid") return <p className={styles.paid} role="status">Payment received. You can continue now.</p>;
  const notice = state.kind === "ready" ? state.notice : null;

  function clicked() {
    // Rebind verification to this bill; any earlier proof (and any check still in flight for it) no longer counts.
    clickedBill.current = { invoiceId: notice?.invoiceId ?? null, accountId: currentAccount() };
    request.current += 1;
    track("payment_failed_notice_click", "checkout", notice);
  }

  async function openPortal() {
    clicked();
    setPortalPending(true);
    setPortalError(false);
    if (!await openBillingPortal(navigate)) setPortalError(true);
    setPortalPending(false);
  }

  return <>
    {notice?.payUrl
      ? <a className="button primary" href={notice.payUrl} target="_blank" rel="noopener noreferrer" onClick={clicked}>Pay now</a>
      : <button className="button primary" type="button" disabled={state.kind === "loading" || portalPending} onClick={openPortal}>{state.kind === "loading" ? "Pay now" : "Update payment method"}</button>}
    {portalError ? <p className={styles.error} role="alert">The billing portal didn&apos;t open. Try again or email hello@pastpaperprep.com.</p> : null}
  </>;
}

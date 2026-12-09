"use client";

import { HandHeart } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import styles from "@/components/parents/parents.module.css";
import { trackProductEvent } from "@/lib/product-analytics";

type Selection =
  | { productId: string; interval: "monthly" | "annual"; selectedBankIds?: readonly string[] }
  | { productId: "exam_pass_banks" | "exam_pass_all"; interval: "one_time"; passSession: string; selectedBankIds: readonly string[] }
  | null;
type Plan = { title: string; priceLabel: string };
type Existing = { link: { status: "open" | "paid" | "settling"; plan: Plan | null; parentEmail: string | null; expiresAt: string } | null; pass: { expiresAt: string } | null };
type Created = { url: string; plan: Plan; pass: { expiresAt: string } | null; emailed: "sent" | "limit" | "failed" | null; parentEmail: string | null };

/** What the sheet shows for the picked plan: the name, the monthly price big, and one line under it. */
export type ParentPlanCard = { name: string; price: string; sub: string };

const passEnd = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * "Ask a parent to pay" under a plan card. The server resolves the plan and price from the selection;
 * the sheet only collects an optional parent email and first name. `plan` is display only.
 */
export function ParentPayLink({ selection, plan }: { selection: Selection; plan: ParentPlanCard }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const [existing, setExisting] = useState<Existing | null>(null);
  // Only offered while the account has never had the 3-day practice pass (the server decides who gets one).
  const [trialOffer, setTrialOffer] = useState(false);

  function open() {
    setError(null);
    dialog.current?.showModal();
    // A link made earlier (another visit): show it instead of silently replacing it.
    if (!created) {
      fetch("/api/parent-pay/link", { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((body: (Existing & { enabled?: boolean; passUsed?: boolean }) | null) => {
          setExisting(body?.enabled && (body.link || body.pass) ? { link: body.link, pass: body.pass } : null);
          setTrialOffer(Boolean(body?.enabled && body.passUsed === false));
        })
        .catch(() => undefined);
    }
    trackProductEvent("parent_pay_open", { plan: selection?.productId ?? "none" });
  }

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
  }

  async function create(send: boolean) {
    if (!selection) return;
    if (send && !email.trim()) { setError("Add your parent's email, or copy the link instead."); return; }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/parent-pay/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...selection, parentEmail: send ? email.trim() : "", studentName: name.trim() }),
      });
      const body = await response.json().catch(() => null) as (Created & { error?: string }) | null;
      if (!response.ok || !body?.url) { setError(body?.error ?? "Couldn't make a link just now. Try again in a minute."); return; }
      setCreated(body);
      trackProductEvent("parent_pay_link_created", { plan: selection.productId, emailed: body.emailed ?? "copy", pass: Boolean(body.pass) });
      if (!send) await copy(body.url);
    } catch {
      setError("Couldn't make a link just now. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    setError(null);
    // Closed only once the server confirms Stripe's checkout can't be paid any more.
    const response = await fetch("/api/parent-pay/link", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      const body = await response?.json().catch(() => null) as { error?: string } | null;
      setError(body?.error ?? "Couldn't cancel just now. Try again in a minute.");
      return;
    }
    setCreated(null);
    setExisting(null);
    setCopied(false);
    dialog.current?.close();
  }

  return <>
    <button type="button" className={styles.ask} onClick={open}><HandHeart weight="bold" aria-hidden="true" />Ask a parent to pay</button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="parent-pay-title">
      <button type="button" className={styles.close} aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
      {created ? <>
        <div className={styles.tick} aria-hidden="true">✓</div>
        <h2 id="parent-pay-title">{created.emailed === "sent" ? "Link sent" : copied ? "Link copied" : "Your link"}</h2>
        <p className={styles.lede}>
          {created.emailed === "sent" ? `We emailed ${created.parentEmail}. ` : created.emailed === "limit" ? "You've sent 3 emails this week, so copy the link instead. " : created.emailed === "failed" ? "The email didn't go through, so copy the link instead. " : "Send it to your parent. "}
          You&apos;ll get {created.plan.title} as soon as they pay.
        </p>
        {!copied && created.emailed !== "sent" ? <label className={styles.field}>Pay link<input readOnly value={created.url} onFocus={(event) => event.currentTarget.select()} /></label> : null}
        {created.pass ? <div className={styles.banner}><span><strong>3 days of practice</strong><br /><span className={styles.lede}>Until {passEnd(created.pass.expiresAt)}</span></span><a className="button primary" href="/dashboard">Practise</a></div> : null}
        <div className={styles.row}><span>Works for 7 days</span><button type="button" onClick={() => copy(created.url)}>{copied ? "Copied" : "Copy link"}</button><button type="button" onClick={cancel} disabled={busy}>Cancel link</button></div>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </> : existing?.link ? <>
        <h2 id="parent-pay-title">{existing.link.status === "paid" ? "Paid" : existing.link.status === "settling" ? "Confirming payment" : "Waiting for payment"}</h2>
        <p className={styles.lede}>
          {existing.link.status === "paid" ? `${existing.link.plan?.title ?? "Your plan"} is paid and ready.`
            : existing.link.status === "settling" ? "Your parent has paid. We're confirming it, which can take a few minutes."
            : `${existing.link.plan?.title ?? "Your plan"}${existing.link.parentEmail ? `, sent to ${existing.link.parentEmail}` : ""}. The link works until ${new Date(existing.link.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.`}
        </p>
        {existing.pass ? <div className={styles.banner}><span><strong>Practice unlocked</strong><br /><span className={styles.lede}>Until {passEnd(existing.pass.expiresAt)}</span></span><a className="button primary" href="/dashboard">Practise</a></div> : null}
        {existing.link.status === "open" ? <div className={styles.row}><button type="button" onClick={() => setExisting(null)}>Send a new link</button><button type="button" onClick={cancel} disabled={busy}>Cancel link</button></div> : null}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </> : <>
        <h2 id="parent-pay-title">Ask a parent to pay</h2>
        {selection ? <>
          <div className={styles.planRow}>
            <span className={styles.planRowName}>{plan.name}</span>
            <span className={styles.planRowPrice}><strong>{plan.price}</strong> / month</span>
            <span className={styles.planRowSub}>{plan.sub}</span>
          </div>
          <label className={styles.field}>Your name<input type="text" autoComplete="given-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} /></label>
          <label className={styles.field}>Parent&apos;s email<input type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="parent@example.com" maxLength={254} /></label>
          <div className={styles.actions}>
            <button type="button" className="button primary" onClick={() => create(true)} disabled={busy}>Email the link</button>
            <button type="button" className={styles.quiet} onClick={() => create(false)} disabled={busy}>Copy link instead</button>
          </div>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <p className={styles.fine}>They pay by card, no account needed.{trialOffer ? " You get 3 days of practice meanwhile." : ""}</p>
        </> : <p className={styles.fine}>Pick your banks first.</p>}
      </>}
    </dialog>
  </>;
}

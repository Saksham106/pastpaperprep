"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AccountBillingDetails, type BillingLoadState } from "./AccountBillingDetails";
import { PortalButton } from "./BillingActions";
import { AccountPageHeader } from "./AccountPageHeader";
export type HubAccess = "complimentary" | "lifetime" | "manual" | "pass";
/** For access "pass": when it ends and whether it opens every bank. */
export type HubPass = { until: string; all: boolean };
const passDate = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
export function AccountBillingHub({ access, pass, previewState }: { access?: HubAccess; pass?: HubPass; previewState?: BillingLoadState }) {
 const [liveState, setLiveState] = useState<BillingLoadState>({kind:"loading"});
 const state = previewState ?? liveState;
 const reload = useCallback(async (signal?: AbortSignal) => {
  if (previewState) return;
  try {
   const response = await fetch("/api/billing/subscription", {cache:"no-store", signal});
   if (signal?.aborted) return;
   if (response.status === 404) { setLiveState({kind:"none"}); return; }
   if (!response.ok) throw new Error("Billing could not be verified");
   const data = await response.json();
   if (!Array.isArray(data.subscriptions) || !Array.isArray(data.invoices) || typeof data.management?.editable !== "boolean") throw new Error("Invalid billing snapshot");
   if (!signal?.aborted) setLiveState({kind:"loaded",data});
  } catch { if (!signal?.aborted) setLiveState({kind:"error"}); }
 }, [previewState]);
 useEffect(() => { if (previewState) return; const controller=new AbortController(); queueMicrotask(() => { if (!controller.signal.aborted) void reload(controller.signal); }); return () => controller.abort(); }, [previewState,reload]);
 const readOnly = previewState !== undefined;
 const current = state.kind === "loaded" ? state.data.subscriptions.filter(s => s.status !== "canceled" && s.status !== "incomplete_expired") : [];
 const canChange = state.kind === "loaded" && state.data.management.editable && current.length === 1 && current[0].status === "active" && access !== "complimentary" && access !== "lifetime" && access !== "pass";
 const noSubscription = state.kind === "none" || state.kind === "loaded" && current.length === 0;
 const pricingLink = <Link className="button secondary account-hub-pricing" href="/pricing">{canChange ? "Change plan" : "Compare plans"}</Link>;
 return <section className="account-section-page account-billing-hub">
  <AccountPageHeader title="Subscription & billing" lede="Your plan, payment method and invoices." action={pricingLink} />
  <section id="subscription" aria-labelledby="subscription-heading" className="account-hub-section"><h2 id="subscription-heading" className="account-group-title">Subscription</h2>
   {access ? <Link href="/pricing" aria-label="Manage subscription on Pricing" className="account-hub-access account-plan-card-link"><div><span className="account-hub-status">Active</span><h3>{access === "complimentary" ? "Complimentary All Access" : access === "lifetime" ? "Lifetime All Access" : access === "pass" ? "Exam pass" : "Complimentary access"}</h3><p>{access === "manual" ? "A manual grant covers selected question banks." : access === "pass" && !pass?.all ? "Your chosen question banks are included." : "Every question bank is included."}</p><p className="account-hub-access-note">{access === "lifetime" ? "One-time access. No subscription renewal is needed for this grant." : access === "pass" ? `Paid once, no renewals.${pass ? ` Access until ${passDate(pass.until)}.` : ""}` : "Manual access grant, not a billed subscription."}{current.length > 0 ? " Your separate paid subscriptions are shown below." : ""}</p></div><span className="account-hub-text-link">Manage subscription <span aria-hidden="true">↗</span></span></Link> : null}
   {noSubscription ? !access ? <div className="account-hub-empty"><div><h3>No subscription</h3><p>You&apos;re on a free account. Plans unlock every year, PDFs and more Pepper credits.</p></div><Link className="button primary" href="/pricing">See plans</Link></div> : null : <AccountBillingDetails mode="subscription" providedState={state} readOnly={readOnly} onReload={() => void reload()} complimentaryAllAccess={access === "complimentary"} showPlanEditor={false} />}
  </section>
  {state.kind === "none" && !access ? null : <section id="billing" aria-labelledby="billing-heading" className="account-hub-section"><h2 id="billing-heading" className="account-group-title">Billing</h2>
   {state.kind === "loaded" ? <><div className="account-hub-portal"><div><h3>Billing portal</h3><p>Update your card or download any invoice. Card details stay with Stripe.</p></div>{readOnly ? <button className="button secondary" type="button" disabled>Manage billing</button> : <PortalButton />}</div><AccountBillingDetails mode="billing" providedState={state} readOnly={readOnly} /></> : state.kind === "none" ? <div className="account-hub-empty"><div><h3>No billing account</h3><p>Your granted access is separate from billing, so there&apos;s no card or invoice here.</p></div></div> : state.kind === "error" ? <p role="alert" className="account-billing-warning">We couldn’t verify your billing details. This does not mean your subscription was cancelled.</p> : <p role="status" className="account-hub-loading">Loading billing details…</p>}
  </section>}
 </section>;
}

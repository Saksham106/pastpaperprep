"use client";

import Link from "next/link";
import { BookOpen, CrownSimple, SlidersHorizontal } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { BankPicker, type PickerBank } from "@/components/BankPicker";
import { CheckoutErrorNotice } from "@/components/BillingActions";
import { MobilePlanBar } from "@/components/MobilePlanBar";
import { PlanEngraving } from "@/components/PlanEngraving";
import { PlanUpgradeNudge } from "@/components/PlanUpgradeNudge";
import { ParentPayLink } from "@/components/parents/ParentPayLink";
import type { Bank, BankSlug } from "@/lib/banks";
import { checkoutErrorCopy, NETWORK_ERROR_COPY, type CheckoutErrorCopy } from "@/lib/checkout-errors";
import { responsePayload, trustedStripeUrl } from "@/lib/checkout-request";
import { MAX_CUSTOM_BANKS } from "@/lib/custom-bundles";
import { EXAM_PASS_SESSIONS, examPassMonths, examPassPerMonthCents, examPassTotalCents, formatExamPassDate, formatPassCents, type ExamPassSession, type ExamPassSessionId } from "@/lib/exam-pass";
import { formatPrice, priceForBankCount } from "@/lib/pricing-model";
import { trackProductEvent } from "@/lib/product-analytics";
import { qualificationIdOf } from "@/lib/qualifications";

type Navigate = (url: string) => void;
type Tier = "banks" | "all";
/** Why this account can't buy a pass right now (display only; the checkout route decides). */
export type ExamPassBlock = { kind: "pass"; until: string | null; /** "Add to your pass" is on the page. */ canAdd?: boolean } | { kind: "plan" } | { kind: "grant" } | null;

/** The banks picked on each card, carried between the pricing page's tabs. */
export type PlanPicks = { single: BankSlug[]; builder: BankSlug[] };

/** Six banks prices as All Access everywhere. */
const ALL_ACCESS_BANKS = MAX_CUSTOM_BANKS + 1;

const defaultNavigate: Navigate = (url) => window.location.assign(url);

function pickerBanks(banks: readonly Bank[]): PickerBank[] {
  return banks.map((bank) => ({ slug: bank.slug, name: bank.shortName, board: qualificationIdOf(bank.qualification), subject: bank.subject }));
}

/** Sessions still being sold or coming up, in date order; a session not yet on sale shows when it opens. */
export function visibleExamPassSessions(now = new Date()): { session: ExamPassSession; onSale: boolean }[] {
  return EXAM_PASS_SESSIONS
    .filter((session) => now.getTime() < Date.parse(session.onSaleUntil))
    .map((session) => ({ session, onSale: Date.parse(session.onSaleFrom) <= now.getTime() }));
}

/** Back to this tab after sign-in. No `continue=1`: that flag resumes subscription checkouts only. */
function passSignInHref(returnHref: string): string {
  return `/login?next=${encodeURIComponent(returnHref)}`;
}

function passReturnHref(sessionId: string, tier: Tier, bankIds: readonly string[]): string {
  const banks = tier === "banks" && bankIds.length ? `&banks=${encodeURIComponent([...bankIds].sort().join(","))}` : "";
  return `/pricing?plan=pass&session=${sessionId}${tier === "all" ? "&tier=all" : banks}`;
}

export function ExamPassCheckout({ tier, sessionId, bankIds, label, authenticated, previewOnly = false, blocked = null, navigate = defaultNavigate }: {
  tier: Tier; sessionId: ExamPassSessionId; bankIds: readonly BankSlug[]; label: string; authenticated: boolean;
  previewOnly?: boolean; blocked?: ExamPassBlock; navigate?: Navigate;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<CheckoutErrorCopy | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const returnHref = passReturnHref(sessionId, tier, bankIds);
  if (previewOnly) return <div className="billing-actions"><button className="button primary" type="button" disabled>{label}</button><p className="custom-bundle-selection-note">Preview only — checkout is disabled.</p></div>;
  if (blocked) return <div className="billing-actions"><button className="button primary" type="button" disabled>{label}</button></div>;
  if (!authenticated) {
    return <div className="billing-actions plan-cta-slot" data-plan-cta=""><Link prefetch={false} className="button primary" href={passSignInHref(returnHref)}
      onClick={() => trackProductEvent("checkout_auth_required", { productId: tier === "all" ? "exam_pass_all" : "exam_pass_banks", bankCount: bankIds.length, passSession: sessionId })}>{label}</Link></div>;
  }
  async function start() {
    if (pending) return;
    setPending(true); setError(null); setNeedsLogin(false);
    const productId = tier === "all" ? "exam_pass_all" : "exam_pass_banks";
    trackProductEvent("checkout_start", { productId, bankCount: bankIds.length, passSession: sessionId });
    let status: number | undefined;
    try {
      const response = await fetch("/api/billing/pass/checkout", {
        method: "POST", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json" },
        body: JSON.stringify(tier === "all" ? { tier, session: sessionId } : { tier, session: sessionId, bankIds }),
      });
      status = response.status;
      const payload = await responsePayload(response);
      if (response.status === 401) { setNeedsLogin(true); return; }
      if (!response.ok) {
        trackProductEvent("checkout_error", { productId, status, ...(typeof payload.code === "string" ? { errorCode: payload.code } : {}) });
        setError(checkoutErrorCopy(response.status, payload));
        return;
      }
      navigate(trustedStripeUrl(payload.url, "checkout.stripe.com"));
    } catch {
      setError(status === undefined ? NETWORK_ERROR_COPY : checkoutErrorCopy(status, {}));
    } finally {
      setPending(false);
    }
  }
  return <div className="billing-actions plan-cta-slot" data-plan-cta="">
    <button className="button primary" type="button" disabled={pending} onClick={start}>{pending ? "Opening secure checkout…" : label}</button>
    {needsLogin ? <Link prefetch={false} href={passSignInHref(returnHref)}>Sign in to continue</Link> : null}
    {error ? <CheckoutErrorNotice error={error} navigate={navigate} /> : null}
  </div>;
}

/** Like the annual cards: "Billed $35 once for 7 months. Save 17%" (against paying monthly for the same months). */
function passBillingNote(bankCount: number, months: number): string {
  const total = examPassTotalCents(bankCount, months);
  const monthly = priceForBankCount("monthly", bankCount) * months;
  const saving = Math.round(((monthly - total) / monthly) * 100);
  return `Billed ${formatPrice(total)} once for ${months} ${months === 1 ? "month" : "months"}${saving > 0 ? `. Save ${saving}%` : ""}`;
}

const perMonth = (bankCount: number, months: number) => formatPassCents(examPassPerMonthCents(bankCount, months));

function PickPrompt({ label, hint, disabled, onClick }: { label: string; hint: string | null; disabled: boolean; onClick: () => void }) {
  return <div className="billing-actions">
    <button className="button primary plan-pick-prompt" type="button" disabled={disabled} onClick={onClick}>{label}</button>
    {hint ? <p className="custom-bundle-selection-note plan-pick-hint" role="status">{hint}</p> : null}
  </div>;
}

function blockNote(blocked: ExamPassBlock): string | null {
  if (!blocked) return null;
  if (blocked.kind === "pass") {
    const runs = blocked.until ? `Your exam pass runs until ${formatExamPassDate(blocked.until)}.` : "Your exam pass is active.";
    return blocked.canAdd ? runs : `${runs} You can get another once it ends.`;
  }
  if (blocked.kind === "grant") return "This account already has access through a grant, so it doesn't need a pass.";
  return "You have a plan that renews. Turn off renewal in your account first, then get a pass once it ends.";
}

/**
 * The "Exam pass" tab of /pricing: pick the exam session, then One Bank, Build your pass or All Access. Prices come
 * from src/lib/exam-pass.ts; the checkout route recomputes everything.
 */
export function ExamPassOffer({ authenticated, availableBanks, previewOnly = false, blocked = null, initialSessionId, initialBankIds = [], initialTier, initialPicks, onPicksChange, now, parentPay = false }: {
  authenticated: boolean; availableBanks: readonly Bank[]; previewOnly?: boolean; blocked?: ExamPassBlock;
  /** "Ask a parent to pay" under each card (signed in, no plan yet), as on the Monthly/Annual cards. */
  parentPay?: boolean;
  initialSessionId?: string; initialBankIds?: readonly BankSlug[]; initialTier?: Tier;
  /** Picks carried over from the Monthly/Annual cards; they win over `initialBankIds`. */
  initialPicks?: PlanPicks | null;
  onPicksChange?: (picks: PlanPicks) => void;
  now?: Date;
}) {
  // The page is static, so this runs in the browser: prices follow the visitor's clock and checkout re-prices on the server.
  const [clock] = useState(() => now ?? new Date());
  const [sessions] = useState(() => visibleExamPassSessions(clock));
  const onSale = sessions.filter((entry) => entry.onSale);
  const [sessionId, setSessionId] = useState<ExamPassSessionId | undefined>(() =>
    (onSale.find((entry) => entry.session.id === initialSessionId) ?? onSale[0])?.session.id);
  const [singleBank, setSingleBank] = useState<BankSlug[]>(() => initialPicks
    ? initialPicks.single.filter((slug) => availableBanks.some((bank) => bank.slug === slug)).slice(0, 1)
    : initialBankIds.length === 1 && initialTier !== "all" ? [...initialBankIds] : []);
  const [builderBanks, setBuilderBanks] = useState<BankSlug[]>(() => initialPicks
    ? initialPicks.builder.filter((slug) => availableBanks.some((bank) => bank.slug === slug))
    : initialBankIds.length > 1 ? [...initialBankIds] : []);
  useEffect(() => { onPicksChange?.({ single: singleBank, builder: builderBanks }); }, [onPicksChange, singleBank, builderBanks]);
  const builderPicker = useRef<HTMLDetailsElement>(null);
  const singlePicker = useRef<HTMLDetailsElement>(null);
  // Which card was picked in last, for the phone checkout bar (as on the subscription cards).
  const [lastPicked, setLastPicked] = useState<"single" | "builder" | null>(null);
  const [pickHint, setPickHint] = useState<"single" | "builder" | null>(null);
  const session = onSale.find((entry) => entry.session.id === sessionId)?.session;
  const banks = pickerBanks(availableBanks);
  const note = blockNote(blocked);

  if (!session) {
    return <section className="exam-pass" aria-label="Exam pass">
      <div className="exam-pass-session"><strong>Exam passes are between sessions.</strong><span>Monthly and annual plans are open any time.</span></div>
    </section>;
  }
  const until = formatExamPassDate(session.accessUntil);
  const builderCount = builderBanks.length;
  const builderAll = builderCount > MAX_CUSTOM_BANKS;
  const months = examPassMonths(session, clock);
  const builderPricedCount = builderAll ? ALL_ACCESS_BANKS : Math.max(builderCount, 2);
  const singleName = availableBanks.find((bank) => bank.slug === singleBank[0])?.shortName;

  function chooseSession(id: ExamPassSessionId) {
    setSessionId(id);
    trackProductEvent("exam_pass_session_change", { passSession: id });
  }
  function toggleBuilder(slug: BankSlug) {
    setBuilderBanks((current) => current.includes(slug) ? current.filter((id) => id !== slug) : [...current, slug]);
    setLastPicked("builder"); setPickHint(null);
  }
  function pickSingle(slug: BankSlug) {
    setSingleBank([slug]);
    setLastPicked("single"); setPickHint(null);
  }
  // Until enough banks are picked, the card's button opens its list and says what is missing.
  function promptPick(card: "single" | "builder") {
    setPickHint(card);
    const picker = (card === "single" ? singlePicker : builderPicker).current;
    if (picker) {
      picker.open = true;
      picker.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      picker.querySelector<HTMLInputElement>("input:not(:checked):not(:disabled)")?.focus({ preventScroll: true });
    }
    trackProductEvent("pick_prompt_click", { mode: card, bankCount: card === "single" ? singleBank.length : builderCount, passSession: session?.id });
  }
  // One Bank's "add a second bank" nudge, as on the subscription cards: the builder keeps that bank and opens its list.
  function moveToBuilder(slug: BankSlug) {
    setBuilderBanks((current) => current.includes(slug) ? current : [...current, slug]);
    setLastPicked("builder");
    requestAnimationFrame(() => {
      const picker = builderPicker.current;
      if (!picker) return;
      picker.open = true;
      (picker.closest("article") ?? picker).scrollIntoView?.({ block: "start", behavior: "smooth" });
      picker.querySelector<HTMLInputElement>("input:not(:checked):not(:disabled)")?.focus({ preventScroll: true });
    });
  }
  const nudgesOn = !blocked && !previewOnly;
  const parentLinkOn = parentPay && authenticated && !blocked && !previewOnly;
  const total = (bankCount: number) => formatPassCents(examPassTotalCents(bankCount, months));
  // The server resolves the pass and its price again from these; the label is only what the sheet shows.
  const parentLink = (tier: Tier, bankIds: readonly BankSlug[], name: string, bankCount: number) => parentLinkOn
    ? <ParentPayLink
      selection={tier === "all"
        ? { productId: "exam_pass_all", interval: "one_time", passSession: session.id, selectedBankIds: [] }
        : bankIds.length ? { productId: "exam_pass_banks", interval: "one_time", passSession: session.id, selectedBankIds: [...bankIds].sort() } : null}
      plan={{ name: `${name} exam pass`, price: perMonth(bankCount, months), sub: `${total(bankCount)} once · until ${until}` }}
    />
    : null;

  return <section className="exam-pass" aria-label="Exam pass">
    <div className="exam-pass-sessions" role="group" aria-label="Your exam session">
      {sessions.map(({ session: option, onSale: open }) => <button key={option.id} type="button" className="exam-pass-chip" aria-pressed={option.id === session.id} disabled={!open} onClick={() => chooseSession(option.id)}>
        {option.label}{open ? null : ` · from ${formatExamPassDate(option.onSaleFrom).replace(/ \d{4}$/, "")}`}
      </button>)}
    </div>
    <p className="exam-pass-access"><span>Access until <strong>{until}</strong></span><span className="exam-pass-access-sep" aria-hidden="true"> · </span><span>pay once, never renews</span></p>
    {note ? <p className="exam-pass-blocked" role="status">{note}{blocked?.kind === "plan" ? <> <Link href="/account/billing">Manage billing</Link></> : blocked?.kind === "pass" && blocked.canAdd ? <> <a href="#add-to-pass">Add subjects to it</a></> : null}</p> : null}

    <div className="pricing-decision-grid exam-pass-grid" aria-label="Exam pass options">
      <article className="pricing-option" data-plan-mode="single" data-plan-tone="starter">
        <div className="pricing-option-heading"><div className="plan-title-block"><span className="plan-icon" aria-hidden="true"><BookOpen weight="duotone" /></span><div><h2>One Bank</h2></div></div></div>
        <div className="plan-price"><strong>{perMonth(1, months)}</strong><span>/ month</span></div>
        <p className="plan-billing-note">{passBillingNote(1, months)}</p>
        <div className="plan-checkout custom-bundle-checkout">
          <BankPicker banks={banks} mode="single" selected={singleBank} onPick={(slug) => pickSingle(slug as BankSlug)} title="Choose question bank"
            summaryValue={singleName ?? "Choose a bank"} idPrefix="pass-picker-single" inputName={() => "pass-one-bank"} disabled={Boolean(blocked)} detailsRef={singlePicker} />
          {nudgesOn && singleBank.length === 1 && builderCount < 2 ? <PlanUpgradeNudge interval="pass" passMonths={months} mode="single" selectedBankIds={singleBank} onMoveToBuilder={moveToBuilder} /> : null}
          {singleBank.length === 1
            ? <ExamPassCheckout tier="banks" sessionId={session.id} bankIds={singleBank} label="Get pass for 1 bank" authenticated={authenticated} previewOnly={previewOnly} blocked={blocked} />
            : <PickPrompt label="Pick a bank" hint={pickHint === "single" ? "Pick a bank first." : null} disabled={Boolean(blocked)} onClick={() => promptPick("single")} />}
        </div>
        {parentLink("banks", singleBank, singleName ?? "One bank", 1)}
        <PlanEngraving stage="single" />
      </article>

      <article className="pricing-option pricing-option-popular" data-plan-mode="builder" data-plan-tone="builder" data-mobile-order="first">
        <div className="pricing-option-heading">
          <div className="plan-title-block"><span className="plan-icon" aria-hidden="true"><SlidersHorizontal weight="duotone" /></span><div><p className="plan-label">2 to {MAX_CUSTOM_BANKS} banks</p><h2>Build your pass</h2></div></div>
          <span className="pricing-badge">Most popular</span>
        </div>
        <div className="plan-price">{builderCount < 2 ? <span>From</span> : null}<strong aria-live="polite">{perMonth(builderPricedCount, months)}</strong><span>/ month</span></div>
        <p className="plan-billing-note">{builderAll ? "Six or more banks is All Access. " : ""}{passBillingNote(builderPricedCount, months)}</p>
        <div className="plan-checkout custom-bundle-checkout">
          <BankPicker banks={banks} mode="builder" selected={builderBanks} onPick={(slug) => toggleBuilder(slug as BankSlug)} title="Choose your banks"
            summaryValue={builderCount ? `${builderCount} selected` : "None selected"} idPrefix="pass-picker-builder" inputName={(slug) => `pass-bank-${slug}`} disabled={Boolean(blocked)} detailsRef={builderPicker} />
          {nudgesOn && builderCount >= 2 && !builderAll ? <PlanUpgradeNudge interval="pass" passMonths={months} mode="builder" selectedBankIds={builderBanks} /> : null}
          {builderCount >= 2
            ? <ExamPassCheckout tier={builderAll ? "all" : "banks"} sessionId={session.id} bankIds={builderAll ? [] : [...builderBanks].sort()} label={builderAll ? "Get All Access pass" : `Get pass for ${builderCount} banks`} authenticated={authenticated} previewOnly={previewOnly} blocked={blocked} />
            : <PickPrompt label={builderCount === 1 ? "Pick 1 more bank" : "Pick 2+ banks"} hint={pickHint === "builder" ? builderCount === 1 ? "Pick one more bank to continue." : "Pick at least 2 banks to continue." : null} disabled={Boolean(blocked)} onClick={() => promptPick("builder")} />}
        </div>
        {parentLink(builderAll ? "all" : "banks", builderCount >= 2 ? builderBanks : [], builderAll ? "All Access" : `${builderCount} banks`, builderPricedCount)}
        <PlanEngraving stage="builder" />
      </article>

      <article className="pricing-option" data-plan-mode="all" data-plan-tone="premium">
        <div className="pricing-option-heading"><div className="plan-title-block"><span className="plan-icon" aria-hidden="true"><CrownSimple weight="duotone" /></span><div><h2>All Access</h2></div></div></div>
        <div className="plan-price"><strong>{perMonth(ALL_ACCESS_BANKS, months)}</strong><span>/ month</span></div>
        <p className="plan-billing-note">{passBillingNote(ALL_ACCESS_BANKS, months)}</p>
        <div className="plan-checkout">
          <ExamPassCheckout tier="all" sessionId={session.id} bankIds={[]} label="Get All Access pass" authenticated={authenticated} previewOnly={previewOnly} blocked={blocked} />
        </div>
        {parentLink("all", [], "All Access", ALL_ACCESS_BANKS)}
        <PlanEngraving stage="all" />
      </article>
    </div>
    <p className="pricing-assurance">Prices in US dollars · Secure checkout</p>
    {nudgesOn ? <MobilePlanBar
      plan={lastPicked === "builder" && builderCount >= 2 ? { mode: "builder", bankCount: builderCount }
        : lastPicked === "single" && singleBank.length === 1 ? { mode: "single", bankCount: 1, bankName: singleName } : null}
      interval="pass" saleLive={false} passMonths={months} /> : null}
  </section>;
}

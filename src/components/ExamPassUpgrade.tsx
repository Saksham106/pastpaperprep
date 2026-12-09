"use client";

import { useEffect, useRef, useState } from "react";
import { BankPicker, type PickerBank } from "@/components/BankPicker";
import { CheckoutErrorNotice } from "@/components/BillingActions";
import type { Bank, BankSlug } from "@/lib/banks";
import { checkoutErrorCopy, NETWORK_ERROR_COPY, type CheckoutErrorCopy } from "@/lib/checkout-errors";
import { responsePayload, trustedStripeUrl } from "@/lib/checkout-request";
import { MAX_CUSTOM_BANKS } from "@/lib/custom-bundles";
import { examPassMonths, formatExamPassDate, formatPassCents } from "@/lib/exam-pass";
import { examPassSessionEndingAt, examPassUpgradable, examPassUpgradeQuote } from "@/lib/exam-pass-upgrade";
import { trackProductEvent } from "@/lib/product-analytics";
import { qualificationIdOf } from "@/lib/qualifications";

type Navigate = (url: string) => void;
const defaultNavigate: Navigate = (url) => window.location.assign(url);

/**
 * "Add to your pass" on /pricing for a bank-by-bank exam pass: pick banks (or All Access) and pay the difference for
 * the months left, keeping the same end date. Display only; the upgrade route re-prices on the server.
 */
export function ExamPassUpgrade({ passBankIds, until, availableBanks, previewOnly = false, now, navigate = defaultNavigate }: {
  passBankIds: readonly BankSlug[]; until: string; availableBanks: readonly Bank[]; previewOnly?: boolean; now?: Date; navigate?: Navigate;
}) {
  const [clock] = useState(() => now ?? new Date());
  const [added, setAdded] = useState<BankSlug[]>([]);
  const [allAccess, setAllAccess] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<CheckoutErrorCopy | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  // The section appears after the account loads, too late for the browser's own jump to #add-to-pass.
  useEffect(() => {
    if (window.location.hash === "#add-to-pass") sectionRef.current?.scrollIntoView?.({ block: "start" });
  }, []);

  const session = examPassSessionEndingAt(until);
  const holding = session ? { productId: "exam_pass_banks" as const, bankIds: [...passBankIds].sort() as BankSlug[], session } : null;
  const addable: PickerBank[] = availableBanks.filter((bank) => !passBankIds.includes(bank.slug))
    .map((bank) => ({ slug: bank.slug, name: bank.shortName, board: qualificationIdOf(bank.qualification), subject: bank.subject }));
  if (!holding || !examPassUpgradable(holding, clock) || !addable.length) return null;

  const months = examPassMonths(holding.session, clock);
  const toAll = allAccess || passBankIds.length + added.length > MAX_CUSTOM_BANKS;
  const target = toAll ? { productId: "exam_pass_all" as const, bankIds: [] } : { productId: "exam_pass_banks" as const, bankIds: [...passBankIds, ...added] };
  const quote = toAll || added.length ? examPassUpgradeQuote(holding, target, months) : null;
  const allQuote = examPassUpgradeQuote(holding, { productId: "exam_pass_all", bankIds: [] }, months);
  const withLabel = toAll ? "All Access" : `${added.length} more ${added.length === 1 ? "bank" : "banks"}`;
  const monthsLabel = `${months} ${months === 1 ? "month" : "months"}`;

  function toggle(slug: BankSlug) {
    setAdded((current) => current.includes(slug) ? current.filter((id) => id !== slug) : [...current, slug]);
    setAllAccess(false); setError(null);
  }

  async function pay() {
    if (pending || !quote) return;
    setPending(true); setError(null);
    const productId = target.productId;
    trackProductEvent("checkout_start", { productId, bankCount: target.bankIds.length, passSession: holding!.session.id, passUpgrade: true });
    let status: number | undefined;
    try {
      const response = await fetch("/api/billing/pass/upgrade", {
        method: "POST", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json" },
        body: JSON.stringify(toAll ? { tier: "all" } : { tier: "banks", addBankIds: added }),
      });
      status = response.status;
      const payload = await responsePayload(response);
      if (!response.ok) {
        trackProductEvent("checkout_error", { productId, status, passUpgrade: true, ...(typeof payload.code === "string" ? { errorCode: payload.code } : {}) });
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

  return <section ref={sectionRef} id="add-to-pass" className="exam-pass-upgrade" aria-labelledby="add-to-pass-heading">
    <div className="exam-pass-upgrade-head">
      <h2 id="add-to-pass-heading">Add to your pass</h2>
      <p>Same end date, {formatExamPassDate(until)}. You pay the difference.</p>
    </div>
    {allAccess ? null : <BankPicker banks={addable} mode="builder" selected={added} onPick={(slug) => toggle(slug as BankSlug)} title="Add banks"
      summaryValue={added.length ? `${added.length} selected` : "Choose banks"} idPrefix="pass-upgrade" inputName={(slug) => `pass-upgrade-${slug}`} disabled={previewOnly} />}
    {quote ? <p className="exam-pass-upgrade-quote" aria-live="polite">
      <span>Your pass for {monthsLabel}: {formatPassCents(quote.fromCents)}</span>
      <span>With {withLabel}: {formatPassCents(quote.toCents)}</span>
      <strong>You pay {formatPassCents(quote.amountCents)}</strong>
    </p> : null}
    <div className="billing-actions">
      {quote
        ? <button className="button primary" type="button" disabled={pending || previewOnly} onClick={pay}>{pending ? "Opening secure checkout…" : `Pay ${formatPassCents(quote.amountCents)}`}</button>
        : null}
      {allAccess
        ? <button className="exam-pass-upgrade-switch" type="button" onClick={() => { setAllAccess(false); setError(null); }}>Choose banks instead</button>
        : toAll ? null : <button className="exam-pass-upgrade-switch" type="button" onClick={() => { setAllAccess(true); setError(null); }}>Or every subject with All Access: {formatPassCents(allQuote.amountCents)}</button>}
      {previewOnly ? <p className="custom-bundle-selection-note">Preview only — checkout is disabled.</p> : null}
      {error ? <CheckoutErrorNotice error={error} navigate={navigate} /> : null}
    </div>
  </section>;
}

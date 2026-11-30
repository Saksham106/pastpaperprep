"use client";

import Link from "next/link";
import { PayFailedRenewalButton } from "@/components/PaymentFailedNotice";
import { CaretDown, Check } from "@phosphor-icons/react";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { ProductId } from "@/lib/access";
import { BANKS, type Bank, type BankSlug } from "@/lib/banks";
import { getCatalogBank } from "@/lib/catalog";
import { PlanUpgradeNudge } from "@/components/PlanUpgradeNudge";
import { annualSaleLiveInBrowser } from "@/lib/annual-sale";
import { trackProductEvent } from "@/lib/product-analytics";
import { BankPicker, type PickerBank } from "@/components/BankPicker";
import { qualificationIdOf } from "@/lib/qualifications";
import { checkoutErrorCopy, copyForCheckoutError, isCheckoutErrorCode, NETWORK_ERROR_COPY, type CheckoutErrorCopy } from "@/lib/checkout-errors";

type Navigate = (url: string) => void;
type BillingError = { error?: unknown };

function defaultNavigate(url: string) {
  window.location.assign(url);
}

function trustedStripeUrl(value: unknown, host: "checkout.stripe.com" | "billing.stripe.com"): string {
  if (typeof value !== "string") throw new Error("Invalid billing destination");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== host) throw new Error("Invalid billing destination");
  return url.toString();
}

async function responsePayload(response: Response): Promise<Record<string, unknown>> {
  const payload = await response.json().catch(() => null);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {};
  return payload as Record<string, unknown>;
}

type BillingInterval = "monthly" | "annual";

/** Short copy for a failed checkout, with the one step that fixes it. */
function CheckoutErrorNotice({ error, navigate, onResolved }: { error: CheckoutErrorCopy; navigate: Navigate; onResolved?: () => void }) {
  const { action } = error;
  return (
    <div className="checkout-error">
      <p role="alert">
        {error.message}
        {action?.kind === "link" ? <> {action.href.startsWith("mailto:") ? <a href={action.href}>{action.label}</a> : <Link href={action.href}>{action.label}</Link>}</> : null}
      </p>
      {action?.kind === "portal" ? <PortalButton navigate={navigate} label={action.label} /> : null}
      {action?.kind === "pay_invoice" ? <div className="billing-actions compact"><PayFailedRenewalButton navigate={navigate} onResolved={onResolved} /></div> : null}
    </div>
  );
}

function pickerBanks(banks: readonly Bank[]): PickerBank[] {
  return banks.map((bank) => ({ slug: bank.slug, name: bank.shortName, board: qualificationIdOf(bank.qualification), subject: bank.subject }));
}

function bankProductForSlug(slug: BankSlug): ProductId | undefined {
  return getCatalogBank(slug)?.productId as ProductId | undefined;
}

function PlanSelector({ options, value, onChange }: {
  options: readonly { productId: ProductId; label: string }[];
  value: ProductId;
  onChange: (productId: ProductId) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef(new Map<ProductId, HTMLButtonElement>());
  const listboxId = useId();
  const labelId = useId();
  const selected = options.find((option) => option.productId === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    optionRefs.current.get(value)?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open, value]);

  function choose(productId: ProductId) {
    onChange(productId);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function moveOption(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(options[index].productId);
      return;
    }
    const destination = event.key === "Home" ? 0
      : event.key === "End" ? options.length - 1
        : event.key === "ArrowDown" ? (index + 1) % options.length
          : event.key === "ArrowUp" ? (index - 1 + options.length) % options.length
            : -1;
    if (destination >= 0) {
      event.preventDefault();
      optionRefs.current.get(options[destination].productId)?.focus();
    }
  }

  return (
    <div ref={rootRef} className="plan-selector">
      <span id={labelId} className="plan-selector-label">Choose access</span>
      <button
        ref={triggerRef}
        className="plan-select-trigger"
        type="button"
        aria-label={`Choose access: ${selected.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span>{selected.label}</span>
        <CaretDown aria-hidden="true" weight="bold" />
      </button>
      {open ? (
        <div id={listboxId} className="plan-select-menu" role="listbox" aria-labelledby={labelId}>
          {options.map((option, index) => (
            <button
              key={option.productId}
              ref={(element) => {
                if (element) optionRefs.current.set(option.productId, element);
                else optionRefs.current.delete(option.productId);
              }}
              className="plan-select-option"
              type="button"
              role="option"
              aria-selected={option.productId === value}
              onClick={() => choose(option.productId)}
              onKeyDown={(event) => moveOption(event, index)}
            >
              <span>{option.label}</span>
              {option.productId === value ? <Check aria-hidden="true" weight="bold" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function CheckoutButton({
  interval,
  productId,
  selectedBankIds,
  acknowledgeSeparateSubscription = false,
  navigate = defaultNavigate,
  pending: sharedPending,
  onPendingChange,
  label,
}: {
  interval: BillingInterval;
  productId: ProductId;
  selectedBankIds?: readonly BankSlug[];
  acknowledgeSeparateSubscription?: boolean;
  navigate?: Navigate;
  pending?: boolean;
  onPendingChange?: (pending: boolean) => void;
  label?: string;
}) {
  const [localPending, setLocalPending] = useState(false);
  const pending = sharedPending ?? localPending;
  const [error, setError] = useState<CheckoutErrorCopy | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  const customBankQuery = selectedBankIds?.length
    ? `&banks=${encodeURIComponent([...selectedBankIds].sort().join(","))}`
    : "";

  function setPending(value: boolean) {
    setLocalPending(value);
    onPendingChange?.(value);
  }

  async function start() {
    if (pending) return;
    trackProductEvent("checkout_start", { interval, productId, bankCount: selectedBankIds?.length ?? 0, annualSale: annualSaleLiveInBrowser() });
    setPending(true);
    setError(null);
    setNeedsLogin(false);
    let responseStatus: number | undefined;
    const fail = (copy: CheckoutErrorCopy, errorCode?: string) => {
      trackProductEvent("checkout_error", {
        interval,
        productId,
        ...(responseStatus !== undefined ? { status: responseStatus } : {}),
        ...(errorCode ? { errorCode } : {}),
        errorCategory: responseStatus !== undefined
          ? responseStatus >= 500 ? "server_error" : responseStatus >= 400 ? "client_error" : "unexpected_response"
          : "network_or_invalid_response",
      });
      setError(copy);
    };
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ interval, productId, ...(selectedBankIds ? { selectedBankIds } : {}), ...(acknowledgeSeparateSubscription ? { acknowledgeSeparateSubscription: true } : {}) }),
      });
      responseStatus = response.status;
      const payload = await responsePayload(response);
      if (response.status === 401) {
        trackProductEvent("checkout_auth_required", { interval, productId });
        setNeedsLogin(true);
        return;
      }
      if (response.status === 409 && payload.code === "MANAGE_EXISTING_PLAN" && payload.manageUrl === "/account/subscription") {
        navigate("/account/subscription");
        return;
      }
      if (!response.ok) {
        // Only an allowlisted code reaches analytics, never the server's text.
        fail(checkoutErrorCopy(response.status, payload), isCheckoutErrorCode(payload.code) ? payload.code : undefined);
        return;
      }
      const checkoutUrl = trustedStripeUrl(payload.url, "checkout.stripe.com");
      trackProductEvent("checkout_redirect", { interval, productId });
      navigate(checkoutUrl);
    } catch {
      // fetch rejected (offline, "Failed to fetch") or the response was not a Stripe URL.
      fail(responseStatus === undefined ? NETWORK_ERROR_COPY : checkoutErrorCopy(responseStatus, {}));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="billing-actions">
      <button className={`button ${interval === "annual" ? "primary" : "secondary"}`} type="button" disabled={pending} onClick={start}>
        {pending ? "Opening checkout…" : label ?? `Choose ${interval}`}
      </button>
      {needsLogin ? (
        <Link prefetch={false} href={`/login?next=${encodeURIComponent(`/pricing?interval=${interval}&product=${productId}${customBankQuery}`)}`}>
          Sign in to continue
        </Link>
      ) : null}
      {error ? <CheckoutErrorNotice error={error} navigate={navigate} /> : null}
    </div>
  );
}

export function LifetimeCheckout({ authenticated, previewOnly = false, accessCovered = false, complimentary = false, navigate = defaultNavigate }: { authenticated: boolean; previewOnly?: boolean; accessCovered?: boolean; complimentary?: boolean; navigate?: Navigate }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<CheckoutErrorCopy | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [eligibility, setEligibility] = useState<"loading" | "eligible" | "conversion_eligible" | "covered" | "billing_support" | "payment_issue" | "error">(authenticated ? "loading" : "eligible");
  // Bumped once a failed renewal is verified as settled, so the server decides again whether Lifetime can be bought.
  const [eligibilityCheck, setEligibilityCheck] = useState(0);
  useEffect(() => {
    if (!authenticated || previewOnly) return;
    const controller = new AbortController();
    fetch("/api/billing/lifetime/eligibility", { method: "GET", credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Eligibility could not be verified.");
        const result = await responsePayload(response);
        const validOffer = result.priceCents === 29900 && result.currency === "usd" && result.creditCents === 0;
        if (result.state === "eligible" && validOffer && result.renewalStopsAfterPayment === false) setEligibility("eligible");
        else if (result.state === "conversion_eligible" && validOffer && result.renewalStopsAfterPayment === true) setEligibility("conversion_eligible");
        else if (result.state === "covered" && result.reason === "access_covered") setEligibility("covered");
        else if (result.state === "billing_support" && result.reason === "billing_support") setEligibility("billing_support");
        else if (result.state === "billing_support" && result.reason === "payment_issue") setEligibility("payment_issue");
        else throw new Error("Eligibility could not be verified.");
      })
      .catch(() => { if (!controller.signal.aborted) setEligibility("error"); });
    return () => controller.abort();
  }, [authenticated, previewOnly, eligibilityCheck]);
  if (accessCovered && complimentary) return <div className="billing-actions"><button className="button primary" disabled type="button">Complimentary access is active</button><p className="custom-bundle-selection-note">This account already has complimentary access.</p></div>;
  if (accessCovered) return <div className="billing-actions"><button className="button primary" disabled type="button">Lifetime access is active</button><p className="custom-bundle-selection-note">This account already has lifetime access.</p></div>;
  if (previewOnly) return <div className="billing-actions"><button className="button primary" disabled type="button">Unlock lifetime access</button><p className="custom-bundle-selection-note">Preview only — checkout is disabled.</p></div>;
  if (eligibility === "loading") return <div className="billing-actions"><button className="button primary" disabled type="button">Checking billing eligibility…</button></div>;
  if (eligibility === "covered") return <div className="billing-actions"><button className="button primary" disabled type="button">Access is already active</button><p className="custom-bundle-selection-note">This account already has lifetime or complimentary access.</p></div>;
  // One step only: paying the failed renewal (a disabled checkout button beside it read as a second action).
  if (eligibility === "payment_issue") return <div className="billing-actions"><CheckoutErrorNotice error={copyForCheckoutError("PAYMENT_ISSUE")} navigate={navigate} onResolved={() => { setEligibility("loading"); setEligibilityCheck((count) => count + 1); }} /></div>;
  if (eligibility === "billing_support" || eligibility === "error") return <div className="billing-actions"><button className="button primary" disabled type="button">Lifetime checkout unavailable</button><p className="custom-bundle-selection-note">We couldn’t safely verify this billing arrangement. Manage billing or contact support before purchasing.</p></div>;
  if (!authenticated) return <Link prefetch={false} className="button primary" href={`/login?next=${encodeURIComponent("/pricing?plan=lifetime")}`}>Unlock lifetime access</Link>;
  async function start() {
    if (pending) return;
    setPending(true); setError(null);
    let responseStatus: number | undefined;
    try {
      const response = await fetch("/api/billing/lifetime/checkout", { method: "POST", credentials: "same-origin", cache: "no-store" });
      responseStatus = response.status;
      const payload = await responsePayload(response);
      if (response.status === 401) { setNeedsLogin(true); return; }
      if (!response.ok) { setError(checkoutErrorCopy(response.status, payload)); return; }
      navigate(trustedStripeUrl(payload.url, "checkout.stripe.com"));
    } catch { setError(responseStatus === undefined ? NETWORK_ERROR_COPY : checkoutErrorCopy(responseStatus, {})); }
    finally { setPending(false); }
  }
  return <div className="billing-actions"><button className="button primary" type="button" disabled={pending} onClick={start}>{pending ? "Opening secure checkout…" : "Unlock lifetime access"}</button>{eligibility === "conversion_eligible" ? <p className="custom-bundle-selection-note">After this payment is verified, your current subscription renewals stop. No automatic credit or refund for prepaid time.</p> : null}{needsLogin ? <Link prefetch={false} href={`/login?next=${encodeURIComponent("/pricing?plan=lifetime")}`}>Sign in to continue</Link> : null}{error ? <CheckoutErrorNotice error={error} navigate={navigate} /> : null}</div>;
}

export function CheckoutButtons({ productId, navigate = defaultNavigate }: { productId: ProductId; navigate?: Navigate }) {
  const [pending, setPending] = useState(false);
  return (
    <div className="billing-options-actions">
      <CheckoutButton interval="annual" productId={productId} navigate={navigate} pending={pending} onPendingChange={setPending} />
      <CheckoutButton interval="monthly" productId={productId} navigate={navigate} pending={pending} onPendingChange={setPending} />
    </div>
  );
}

export function PlanCheckout({
  options,
  interval,
  authenticated,
  hasPaidAccess,
  allowPaidPurchase = false,
  previewOnly = false,
  initialProductId,
  ctaLabel = "Continue to checkout",
}: {
  options: readonly { productId: ProductId; label: string }[];
  interval: BillingInterval;
  authenticated: boolean;
  hasPaidAccess: boolean;
  allowPaidPurchase?: boolean;
  previewOnly?: boolean;
  initialProductId?: ProductId;
  ctaLabel?: string;
}) {
  const availableInitial = initialProductId && options.some((option) => option.productId === initialProductId) ? initialProductId : options[0].productId;
  const [productId, setProductId] = useState<ProductId>(availableInitial);
  const [acknowledged, setAcknowledged] = useState(false);
  if (hasPaidAccess && !allowPaidPurchase) return null;
  const pricingReturn = `/pricing?interval=${interval}&product=${productId}`;
  return (
    <div className="plan-checkout">
      {options.length > 1 ? (
        <PlanSelector options={options} value={productId} onChange={setProductId} />
      ) : null}
      {previewOnly ? <div className="billing-actions"><button className="button primary" type="button" disabled>{ctaLabel}</button><p className="custom-bundle-selection-note">Preview only — checkout is disabled.</p></div> : authenticated
        ? <>
          {hasPaidAccess ? <><p className="custom-bundle-selection-note">This starts a separate All Access subscription. Your existing subscription keeps renewing unless you cancel it in Manage billing.</p><label className="custom-bundle-selection-note"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /> I understand my existing subscriptions keep renewing alongside this new All Access subscription.</label></> : null}
          {hasPaidAccess && !acknowledged ? null : <CheckoutButton interval={interval} productId={productId} label={hasPaidAccess ? ctaLabel : undefined} acknowledgeSeparateSubscription={hasPaidAccess && acknowledged} />}
        </>
        : <Link prefetch={false} className="button primary" href={`/login?next=${encodeURIComponent(pricingReturn)}`} onClick={() => trackProductEvent("checkout_auth_required", { interval, productId })}>{ctaLabel}</Link>}
    </div>
  );
}

export function CustomBundleCheckout({
  mode,
  interval,
  authenticated,
  hasPaidAccess,
  previewOnly = false,
  allowPaidPurchase = false,
  initialBankIds = [],
  availableBanks = BANKS,
  onSelectionChange,
  ctaLabel = "Continue to checkout",
  upgradeNudge = true,
  onMoveToBuilder,
  autoOpenPicker = false,
}: {
  mode: "single" | "builder";
  interval: BillingInterval;
  authenticated: boolean;
  hasPaidAccess: boolean;
  previewOnly?: boolean;
  allowPaidPurchase?: boolean;
  initialBankIds?: readonly BankSlug[];
  availableBanks?: readonly Bank[];
  onSelectionChange?: (selectedBankIds: readonly BankSlug[]) => void;
  ctaLabel?: string;
  /** Off when another card already carries the buyer's selection (One Bank while the builder is in use). */
  upgradeNudge?: boolean;
  /** One Bank's nudge hands its bank to the builder card instead of navigating. */
  onMoveToBuilder?: (bankId: BankSlug) => void;
  /** Open the bank list (and bring the card into view) when this checkout mounts. */
  autoOpenPicker?: boolean;
}) {
  const selectableBanks = availableBanks.filter((bank) => mode !== "single" || Boolean(bankProductForSlug(bank.slug)));
  const [acknowledged, setAcknowledged] = useState(false);
  const [selectedBankIds, setSelectedBankIds] = useState<BankSlug[]>(() => {
    const initial = [...initialBankIds];
    const initialSingleBank = initial[0];
    return mode === "single" && initialSingleBank && bankProductForSlug(initialSingleBank)
      ? [initialSingleBank]
      : mode === "builder" ? initial : [];
  });
  useEffect(() => {
    onSelectionChange?.(selectedBankIds);
  }, [onSelectionChange, selectedBankIds]);
  const pickerRef = useRef<HTMLDetailsElement>(null);
  const [pickHint, setPickHint] = useState(false);
  // Open the list, bring it into view and put focus on the first bank still to pick.
  const openPicker = useCallback((scrollCard: boolean) => {
    const picker = pickerRef.current;
    if (!picker) return;
    picker.open = true;
    const target = scrollCard ? picker.closest("article") ?? picker : picker;
    target.scrollIntoView?.({ block: scrollCard ? "start" : "nearest", behavior: "smooth" });
    picker.querySelector<HTMLInputElement>("input:not(:checked):not(:disabled)")?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (autoOpenPicker) openPicker(true);
  }, [autoOpenPicker, openPicker]);
  if (hasPaidAccess && !allowPaidPurchase) return null;
  const quantity = selectedBankIds.length;
  const allAccess = !hasPaidAccess && quantity >= 6;

  const bankSelection = [...selectedBankIds].sort();
  const pricingReturn = `/pricing?interval=${interval}&banks=${encodeURIComponent(bankSelection.join(","))}`;
  const selectedBankName = availableBanks.find((bank) => bank.slug === selectedBankIds[0])?.shortName;
  const singleProductId = selectedBankIds[0] ? bankProductForSlug(selectedBankIds[0]) : undefined;
  const canCheckout = mode === "single" ? quantity === 1 && Boolean(singleProductId) : quantity >= 2;
  const selectionSummary = mode === "single"
    ? selectedBankName ?? "Choose a bank"
    : quantity === 0 ? "None selected" : `${quantity} selected`;
  const resolvedCtaLabel = mode === "single" && selectedBankName
    ? `Unlock ${selectedBankName}`
    : ctaLabel;

  function toggleBank(bankId: BankSlug) {
    setPickHint(false);
    setSelectedBankIds((current) => {
      const next = mode === "single"
        ? [bankId]
        : current.includes(bankId) ? current.filter((id) => id !== bankId) : current.length >= 5 && hasPaidAccess ? current : [...current, bankId];
      trackProductEvent("bank_selection_change", { mode, bankCount: next.length, bank: mode === "single" ? bankId : undefined });
      return next;
    });
  }

  const selectionNote = allAccess ? "Six or more banks automatically use All Access." : null;
  // Until enough banks are picked, the button itself says what is missing.
  const pickPrompt = mode === "single" && quantity === 0
    ? "Pick a bank"
    : mode === "builder" && quantity === 0
      ? "Pick 2+ banks"
      : mode === "builder" && quantity === 1
        ? "Pick 1 more bank"
        : null;
  const pickHintText = mode === "single" ? "Pick a bank first." : quantity === 1 ? "Pick one more bank to continue." : "Pick at least 2 banks to continue.";
  function promptPick() {
    setPickHint(true);
    openPicker(false);
    trackProductEvent("pick_prompt_click", { mode, bankCount: quantity });
  }

  return (
    <div className="plan-checkout custom-bundle-checkout">
      <BankPicker
        banks={pickerBanks(selectableBanks)}
        mode={mode}
        selected={selectedBankIds}
        onPick={(slug) => toggleBank(slug as BankSlug)}
        title={mode === "single" ? "Choose question bank" : "Choose your banks"}
        summaryValue={selectionSummary}
        idPrefix={`bank-picker-${mode}`}
        inputName={(slug) => mode === "single" ? "one-bank" : `custom-bank-${slug}`}
        isDisabled={(slug) => mode === "builder" && hasPaidAccess && selectedBankIds.length >= 5 && !selectedBankIds.includes(slug as BankSlug)}
        detailsRef={pickerRef}
      />
      {selectionNote ? <p className="custom-bundle-selection-note">{selectionNote}</p> : null}
      {canCheckout && !hasPaidAccess && upgradeNudge ? <PlanUpgradeNudge interval={interval} mode={mode} selectedBankIds={bankSelection} onMoveToBuilder={onMoveToBuilder} /> : null}
      {!canCheckout && pickPrompt ? <div className="billing-actions"><button className="button primary plan-pick-prompt" type="button" onClick={promptPick}>{pickPrompt}</button>{pickHint ? <p className="custom-bundle-selection-note plan-pick-hint" role="status">{pickHintText}</p> : null}</div> : null}
      {canCheckout ? <>
        {previewOnly ? <div className="billing-actions"><button className="button primary" type="button" disabled>{resolvedCtaLabel}</button><p className="custom-bundle-selection-note">Preview only — checkout is disabled.</p></div> : <>
        {hasPaidAccess ? <p className="custom-bundle-selection-note">New separate subscription. Existing subscriptions and renewal dates stay unchanged; no credit for banks you already own.</p> : null}
        {hasPaidAccess && mode === "builder" ? <label className="custom-bundle-selection-note"><input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} /> I understand my existing subscriptions keep renewing alongside this new bank bundle.</label> : null}
        {/* data-plan-cta marks the card's real checkout action for the phone bar (not its styling, which varies by interval). */}
        {hasPaidAccess && mode === "builder" && !acknowledged ? null : <div className="plan-cta-slot" data-plan-cta="">{authenticated
          ? mode === "single"
            ? singleProductId ? <CheckoutButton interval={interval} productId={singleProductId} label={resolvedCtaLabel} /> : null
            : <CheckoutButton interval={interval} productId="bundle_custom" selectedBankIds={bankSelection} label={resolvedCtaLabel} acknowledgeSeparateSubscription={hasPaidAccess && acknowledged} />
          : <Link prefetch={false} className="button primary" href={`/login?next=${encodeURIComponent(pricingReturn)}`} onClick={() => trackProductEvent("checkout_auth_required", { interval, productId: mode === "single" ? singleProductId ?? "single_bank" : "bundle_custom", bankCount: bankSelection.length })}>{resolvedCtaLabel}</Link>}</div>}
        </>}
      </> : null}
    </div>
  );
}

export function PortalButton({ navigate = defaultNavigate, label = "Manage billing" }: { navigate?: Navigate; label?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function openPortal() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/billing/portal", { method: "POST" });
      const payload = await responsePayload(response);
      if (!response.ok) {
        const message = (payload as BillingError).error;
        throw new Error(typeof message === "string" ? message : "Billing portal is temporarily unavailable");
      }
      navigate(trustedStripeUrl(payload.url, "billing.stripe.com"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Billing portal is temporarily unavailable");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="billing-actions compact">
      <button className="button secondary" type="button" disabled={pending} onClick={openPortal}>
        {pending ? "Opening portal…" : label}
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

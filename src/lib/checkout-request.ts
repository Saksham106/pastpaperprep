import type { ProductId } from "@/lib/access";
import { annualSaleLiveInBrowser } from "@/lib/annual-sale";
import type { BankSlug } from "@/lib/banks";
import { checkoutErrorCopy, isCheckoutErrorCode, NETWORK_ERROR_COPY, type CheckoutErrorCopy } from "@/lib/checkout-errors";
import { trackProductEvent } from "@/lib/product-analytics";

type BillingInterval = "monthly" | "annual";

export function trustedStripeUrl(value: unknown, host: "checkout.stripe.com" | "billing.stripe.com"): string {
  if (typeof value !== "string") throw new Error("Invalid billing destination");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== host) throw new Error("Invalid billing destination");
  return url.toString();
}

export async function responsePayload(response: Response): Promise<Record<string, unknown>> {
  const payload = await response.json().catch(() => null);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {};
  return payload as Record<string, unknown>;
}

export type CheckoutSource = "resume" | "auto_continue";

export type CheckoutRequestResult =
  | { kind: "redirect"; url: string }
  | { kind: "login" }
  | { kind: "manage" }
  | { kind: "error"; copy: CheckoutErrorCopy };

/**
 * Asks the server for a Stripe Checkout URL for one plan, with the same analytics every checkout
 * button sends. The server re-validates the product, interval, banks and account state.
 */
export async function requestCheckout({ interval, productId, selectedBankIds, acknowledgeSeparateSubscription = false, source }: {
  interval: BillingInterval;
  productId: ProductId;
  selectedBankIds?: readonly BankSlug[];
  acknowledgeSeparateSubscription?: boolean;
  source?: CheckoutSource;
}): Promise<CheckoutRequestResult> {
  trackProductEvent("checkout_start", { interval, productId, bankCount: selectedBankIds?.length ?? 0, annualSale: annualSaleLiveInBrowser(), ...(source ? { source } : {}) });
  let responseStatus: number | undefined;
  const fail = (copy: CheckoutErrorCopy, errorCode?: string): CheckoutRequestResult => {
    trackProductEvent("checkout_error", {
      interval,
      productId,
      ...(responseStatus !== undefined ? { status: responseStatus } : {}),
      ...(errorCode ? { errorCode } : {}),
      errorCategory: responseStatus !== undefined
        ? responseStatus >= 500 ? "server_error" : responseStatus >= 400 ? "client_error" : "unexpected_response"
        : "network_or_invalid_response",
      ...(source ? { source } : {}),
    });
    return { kind: "error", copy };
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
      return { kind: "login" };
    }
    if (response.status === 409 && payload.code === "MANAGE_EXISTING_PLAN" && payload.manageUrl === "/account/subscription") return { kind: "manage" };
    if (!response.ok) {
      // Only an allowlisted code reaches analytics, never the server's text.
      return fail(checkoutErrorCopy(response.status, payload), isCheckoutErrorCode(payload.code) ? payload.code : undefined);
    }
    const checkoutUrl = trustedStripeUrl(payload.url, "checkout.stripe.com");
    trackProductEvent("checkout_redirect", { interval, productId, ...(source ? { source } : {}) });
    return { kind: "redirect", url: checkoutUrl };
  } catch {
    // fetch rejected (offline, "Failed to fetch") or the response was not a Stripe URL.
    return fail(responseStatus === undefined ? NETWORK_ERROR_COPY : checkoutErrorCopy(responseStatus, {}));
  }
}

/** Where sign-in sends a student who clicked checkout while signed out: back to this plan, then straight on to Stripe. */
export function checkoutSignInHref(pricingReturn: string) {
  return `/login?next=${encodeURIComponent(`${pricingReturn}&continue=1`)}`;
}


import { createHash, randomBytes } from "node:crypto";
import { BANK_CATALOG } from "@/lib/catalog";
import { formatPrice, priceForBankCount, type BillingInterval } from "@/lib/pricing-model";
import { getBillingPlan, type StripeConfig } from "@/lib/stripe-config";

/**
 * Parent pay link rules (server-only: node:crypto). A student picks a plan; we keep a snapshot of the
 * server-resolved plan and a hashed token. The Stripe session is created only when the parent presses
 * Continue, so price and eligibility are checked at that moment.
 */

export const PARENT_PAY_LINK_DAYS = 7;
export const PARENT_PASS_HOURS = 72;
/** Site-wide circuit breaker on new 3-day passes per 24 hours. */
export const PARENT_PASS_DAILY_CAP = 40;

export function parentPayLinkEnabled(environment: Record<string, string | undefined> = process.env): boolean {
  return environment.PARENT_PAY_LINK_ENABLED === "true";
}

/** 32 random bytes, base64url: 43 characters. */
export const PARENT_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const newParentToken = (): string => randomBytes(32).toString("base64url");
export const hashParentToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

export type ParentPlanSnapshot = {
  productId: "bundle_all" | "bundle_custom" | `bank_${string}`;
  interval: BillingInterval;
  selectedBankIds: string[];
};

/**
 * Today's sellable plans only: one bank, Build your plan (2–5), All Access. Grandfathered pairs and
 * Lifetime are refused. Throws the same errors as checkout for bad input (the route maps them to 400).
 */
export function resolveParentPlan(productId: unknown, interval: unknown, selectedBankIds: unknown, config: StripeConfig, environment: Record<string, string | undefined> = process.env): ParentPlanSnapshot {
  if (productId !== "bundle_all" && productId !== "bundle_custom" && !(typeof productId === "string" && /^bank_[a-z0-9_]{1,60}$/.test(productId))) {
    throw new Error("Unknown billing product");
  }
  const plan = getBillingPlan(productId, interval, config, selectedBankIds, environment);
  if (plan.productId !== "bundle_all" && plan.productId !== "bundle_custom" && !plan.productId.startsWith("bank_")) throw new Error("Unknown billing product");
  return {
    productId: plan.productId as ParentPlanSnapshot["productId"],
    interval: plan.interval,
    selectedBankIds: "selectedBankIds" in plan && plan.selectedBankIds ? [...plan.selectedBankIds] : [],
  };
}

const bankName = (productId: string) => BANK_CATALOG.find((bank) => bank.productId === productId)?.shortName ?? null;
const bankNameBySlug = (slug: string) => BANK_CATALOG.find((bank) => bank.slug === slug)?.shortName ?? slug;

/**
 * `priceLabel` is always per month ("$18 a month"); `billingLabel` says what is actually charged
 * ("$216 billed yearly" or "Billed monthly"), so annual plans read like /pricing.
 */
export type ParentPlanSummary = { title: string; detail: string; priceCents: number; priceLabel: string; billingLabel: string; intervalLabel: string };

/** What the student and the parent see. Prices come from the pricing model, the same source as /pricing. */
export function describeParentPlan(snapshot: ParentPlanSnapshot): ParentPlanSummary {
  const count = snapshot.productId === "bundle_all" ? 6 : snapshot.productId === "bundle_custom" ? snapshot.selectedBankIds.length : 1;
  const priceCents = priceForBankCount(snapshot.interval, count);
  const title = snapshot.productId === "bundle_all"
    ? "All Access"
    : snapshot.productId === "bundle_custom"
      ? `${snapshot.selectedBankIds.length} question banks`
      : bankName(snapshot.productId) ?? "One question bank";
  // Which banks, when the title doesn't already say: the pitch covers what each bank includes.
  const detail = snapshot.productId === "bundle_all"
    ? "Every IGCSE, IB, A Level and CBSE question bank."
    : snapshot.productId === "bundle_custom"
      ? `${snapshot.selectedBankIds.map(bankNameBySlug).join(", ")}.`
      : "";
  return {
    title,
    detail,
    priceCents,
    priceLabel: `${formatPrice(snapshot.interval === "monthly" ? priceCents : Math.round(priceCents / 12))} a month`,
    billingLabel: snapshot.interval === "monthly" ? "Billed monthly" : `${formatPrice(priceCents)} billed yearly`,
    intervalLabel: snapshot.interval === "monthly" ? "Monthly" : "Annual",
  };
}

/** The bank slugs a pay link covers, or "all" for All Access. */
export function parentPlanBankSlugs(snapshot: ParentPlanSnapshot): readonly string[] | "all" {
  if (snapshot.productId === "bundle_all") return "all";
  if (snapshot.productId === "bundle_custom") return snapshot.selectedBankIds;
  const slug = BANK_CATALOG.find((bank) => bank.productId === snapshot.productId)?.slug;
  return slug ? [slug] : [];
}

/** A first name for the parent to read. Letters, spaces, apostrophes, dots and hyphens; null when blank or odd. */
export function cleanDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!name) return null;
  return /^[\p{L}\p{M}][\p{L}\p{M}' .-]{0,39}$/u.test(name) ? name : null;
}

/** A plausible single address; never containing header-breaking characters. Lower-cases the domain only. */
export function cleanParentEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim();
  if (email.length < 3 || email.length > 254 || /[\s<>,;"\\]/.test(email)) return null;
  const at = email.lastIndexOf("@");
  if (at < 1 || !/^[^@]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(email)) return null;
  return `${email.slice(0, at)}@${email.slice(at + 1).toLowerCase()}`;
}

export function maskParentEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  return `${email.slice(0, Math.min(2, at))}•••${email.slice(at)}`;
}

export const sameAddress = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);

/** What PastPaperPrep does, in three lines, for the parent email and the pay page. */
export const PARENT_PITCH: readonly string[] = [
  "Real past-paper questions, sorted by topic",
  "Mark schemes and worked answers for each one",
  "Practice on exactly the topics they find hard",
];

/** The one email we send to a parent about a pay link. */
export function buildParentPayEmail(input: { to: string; studentName: string | null; plan: ParentPlanSummary; url: string; expiresAt: Date; quote?: { quote: string; name: string; detail: string } | null }) {
  const who = input.studentName ?? "Your child";
  const until = input.expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const subject = `${who} asked you to pay for PastPaperPrep`;
  const price = input.plan.billingLabel === "Billed monthly" ? `${input.plan.priceLabel}` : `${input.plan.priceLabel} (${input.plan.billingLabel})`;
  const text = [
    "Hi,",
    "",
    `${who} would like ${input.plan.title} on PastPaperPrep, for IGCSE, IB, A Level and CBSE revision:`,
    ...PARENT_PITCH.map((line) => `- ${line}`),
    "",
    `It's ${price}. Cancel any time.`,
    "",
    `Review and pay: ${input.url}`,
    "",
    ...(input.quote ? [`"${input.quote.quote}" ${input.quote.name}, ${input.quote.detail}`, ""] : []),
    `The link works until ${until}. If you weren't expecting this, ignore it; nothing is charged.`,
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f1f2ef;font-family:Arial,sans-serif;color:#191917">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #d8d8d1;border-radius:12px;padding:24px;font-size:15px;line-height:1.55">
<p style="margin-top:0">Hi,</p>
<p style="margin-bottom:8px">${escapeHtml(who)} would like <strong>${escapeHtml(input.plan.title)}</strong> on PastPaperPrep, for IGCSE, IB, A Level and CBSE revision:</p>
<ul style="margin:0 0 14px;padding-left:20px">${PARENT_PITCH.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
<p style="margin:0 0 16px">It's <strong>${escapeHtml(input.plan.priceLabel)}</strong>${input.plan.billingLabel === "Billed monthly" ? "" : ` (${escapeHtml(input.plan.billingLabel)})`}. Cancel any time.</p>
<p><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#2f5bea;color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:999px">Review and pay</a></p>
${input.quote ? `<p style="margin:20px 0 0;padding-left:12px;border-left:2px solid #c9d3f7;font-family:Georgia,serif;font-size:15px">&ldquo;${escapeHtml(input.quote.quote)}&rdquo;<br><span style="font-family:Arial,sans-serif;color:#66645f;font-size:13px">${escapeHtml(input.quote.name)}, ${escapeHtml(input.quote.detail)}</span></p>` : ""}
<p style="color:#66645f;font-size:13px">The link works until ${escapeHtml(until)}. If you weren't expecting this, ignore it; nothing is charged.</p>
</div></body></html>`;
  return { to: input.to, subject, text, html };
}

export { escapeHtml };

import { createHash, randomBytes } from "node:crypto";
import { BANK_CATALOG } from "@/lib/catalog";
import {
  EXAM_PASS_MAX_MONTHS, examPassMonths, examPassPerMonthCents, examPassSession, examPassTotalCents, formatExamPassDate, formatPassCents, resolveExamPass,
  type ExamPassProductId, type ExamPassSessionId, type ResolvedExamPass,
} from "@/lib/exam-pass";
import { formatPrice, priceForBankCount, type BillingInterval } from "@/lib/pricing-model";
import { getBillingPlan, type StripeConfig } from "@/lib/stripe-config";
import { EMAIL_FONT, emailButton, emailDocument, emailHeading, emailPanel, emailParagraph, emailQuote, emailTicks, escapeHtml } from "@/lib/email-layout";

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

export type ParentSubscriptionSnapshot = {
  productId: "bundle_all" | "bundle_custom" | `bank_${string}`;
  interval: BillingInterval;
  selectedBankIds: string[];
};
/** An exam pass: one payment until the exam session ends. Priced again when the parent pays (months left then). */
export type ParentPassSnapshot = {
  productId: ExamPassProductId;
  interval: "one_time";
  passSession: ExamPassSessionId;
  selectedBankIds: string[];
};
export type ParentPlanSnapshot = ParentSubscriptionSnapshot | ParentPassSnapshot;

export const isPassSnapshot = (snapshot: ParentPlanSnapshot): snapshot is ParentPassSnapshot => snapshot.interval === "one_time";

/** The pass a link stands for, priced at `now`. Throws ExamPassInputError once its session is off sale. */
export function parentPass(snapshot: ParentPassSnapshot, now = new Date(), environment: Record<string, string | undefined> = process.env): ResolvedExamPass {
  return resolveExamPass({ tier: snapshot.productId === "exam_pass_all" ? "all" : "banks", session: snapshot.passSession, bankIds: snapshot.productId === "exam_pass_all" ? [] : snapshot.selectedBankIds }, now, environment);
}

/**
 * Today's sellable plans only: one bank, Build your plan (2–5), All Access, or an exam pass for a session on sale.
 * Grandfathered pairs and Lifetime are refused. Throws the same errors as checkout for bad input (the route maps
 * them to 400).
 */
export function resolveParentPlan(productId: unknown, interval: unknown, selectedBankIds: unknown, config: StripeConfig, environment: Record<string, string | undefined> = process.env, passSession?: unknown, now = new Date()): ParentPlanSnapshot {
  if (productId === "exam_pass_all" || productId === "exam_pass_banks") {
    if (interval !== "one_time") throw new Error("Unknown billing interval");
    const pass = resolveExamPass({ tier: productId === "exam_pass_all" ? "all" : "banks", session: passSession, bankIds: productId === "exam_pass_all" ? [] : selectedBankIds }, now, environment);
    return { productId: pass.productId, interval: "one_time", passSession: pass.session.id, selectedBankIds: [...pass.bankIds] };
  }
  if (productId !== "bundle_all" && productId !== "bundle_custom" && !(typeof productId === "string" && /^bank_[a-z0-9_]{1,60}$/.test(productId))) {
    throw new Error("Unknown billing product");
  }
  const plan = getBillingPlan(productId, interval, config, selectedBankIds, environment);
  if (plan.productId !== "bundle_all" && plan.productId !== "bundle_custom" && !plan.productId.startsWith("bank_")) throw new Error("Unknown billing product");
  return {
    productId: plan.productId as ParentSubscriptionSnapshot["productId"],
    interval: plan.interval,
    selectedBankIds: "selectedBankIds" in plan && plan.selectedBankIds ? [...plan.selectedBankIds] : [],
  };
}

/** A bank name a parent can place: the board first ("IB Physics HL", "IGCSE Mathematics 0580"). */
export function parentBankName(bank: { shortName: string; qualification: string }): string {
  const board = bank.qualification.replace(/^Cambridge /, "").replace(/ Diploma$/, "");
  return bank.shortName.startsWith(`${board} `) ? bank.shortName : `${board} ${bank.shortName}`;
}
const bankName = (productId: string) => { const bank = BANK_CATALOG.find((entry) => entry.productId === productId); return bank ? parentBankName(bank) : null; };
const bankNameBySlug = (slug: string) => { const bank = BANK_CATALOG.find((entry) => entry.slug === slug); return bank ? parentBankName(bank) : slug; };

/**
 * Subscriptions: `priceLabel` is per month ("$18 a month"); `billingLabel` says what is actually charged ("$216 billed
 * yearly" or "Billed monthly"), so annual plans read like /pricing. Exam passes: the one payment ("$98 one payment")
 * and when access ends. `amount` + `amountSuffix` are the big number and its words; `billingLine` sits under them.
 */
export type ParentPlanSummary = {
  title: string; detail: string; priceCents: number; priceLabel: string; billingLabel: string; intervalLabel: string;
  amount: string; amountSuffix: string; billingLine: string;
};

const ALL_BANKS_DETAIL = "Every IGCSE, IB, A Level and CBSE question bank.";

/** What the student and the parent see. Prices come from the pricing model and exam-pass rules, as on /pricing. */
export function describeParentPlan(snapshot: ParentPlanSnapshot, now = new Date()): ParentPlanSummary {
  if (isPassSnapshot(snapshot)) {
    const session = examPassSession(snapshot.passSession)!;
    const all = snapshot.productId === "exam_pass_all";
    const months = Math.min(examPassMonths(session, now), EXAM_PASS_MAX_MONTHS);
    const banks = all ? "all" as const : snapshot.selectedBankIds.length;
    const priceCents = examPassTotalCents(banks, months);
    const one = !all && snapshot.selectedBankIds.length === 1;
    // As on the pass cards: the monthly rate big, the one payment under it.
    const amount = formatPassCents(examPassPerMonthCents(banks, months));
    const until = formatExamPassDate(session.accessUntil);
    return {
      title: all ? "Exam pass · All Access" : one ? `Exam pass · ${bankNameBySlug(snapshot.selectedBankIds[0])}` : `Exam pass · ${snapshot.selectedBankIds.length} question banks`,
      detail: `${all ? ALL_BANKS_DETAIL.slice(0, -1) : one ? "One question bank" : snapshot.selectedBankIds.map(bankNameBySlug).join(", ")}, for ${session.label} exams.`,
      priceCents,
      priceLabel: `${amount} a month`,
      billingLabel: `${formatPassCents(priceCents)} once`,
      intervalLabel: "Exam pass",
      amount,
      amountSuffix: "a month",
      billingLine: `${formatPassCents(priceCents)} once · until ${until}`,
    };
  }
  const count = snapshot.productId === "bundle_all" ? 6 : snapshot.productId === "bundle_custom" ? snapshot.selectedBankIds.length : 1;
  const priceCents = priceForBankCount(snapshot.interval, count);
  const title = snapshot.productId === "bundle_all"
    ? "All Access"
    : snapshot.productId === "bundle_custom"
      ? `${snapshot.selectedBankIds.length} question banks`
      : bankName(snapshot.productId) ?? "One question bank";
  // Which banks, when the title doesn't already say: the pitch covers what each bank includes.
  const detail = snapshot.productId === "bundle_all"
    ? ALL_BANKS_DETAIL
    : snapshot.productId === "bundle_custom"
      ? `${snapshot.selectedBankIds.map(bankNameBySlug).join(", ")}.`
      : "";
  const amount = formatPrice(snapshot.interval === "monthly" ? priceCents : Math.round(priceCents / 12));
  const billingLabel = snapshot.interval === "monthly" ? "Billed monthly" : `${formatPrice(priceCents)} billed yearly`;
  return {
    title,
    detail,
    priceCents,
    priceLabel: `${amount} a month`,
    billingLabel,
    intervalLabel: snapshot.interval === "monthly" ? "Monthly" : "Annual",
    amount,
    amountSuffix: "a month",
    billingLine: `${billingLabel} · cancel any time`,
  };
}

/** The bank slugs a pay link covers, or "all" for All Access. */
export function parentPlanBankSlugs(snapshot: ParentPlanSnapshot): readonly string[] | "all" {
  if (snapshot.productId === "bundle_all" || snapshot.productId === "exam_pass_all") return "all";
  if (snapshot.productId === "bundle_custom" || snapshot.productId === "exam_pass_banks") return snapshot.selectedBankIds;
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
  const billing = input.plan.billingLine;
  const text = [
    `${who} asked you to pay for PastPaperPrep`,
    "",
    "PastPaperPrep is past-paper practice for IGCSE, IB, A Level and CBSE students.",
    "",
    `${input.plan.title}${input.plan.detail ? `: ${input.plan.detail}` : ""}`,
    `${input.plan.priceLabel}. ${billing}.`,
    "",
    `Review and pay: ${input.url}`,
    "",
    "What's included:",
    ...PARENT_PITCH.map((line) => `- ${line}`),
    "",
    ...(input.quote ? [`"${input.quote.quote}" ${input.quote.name}, ${input.quote.detail}`, ""] : []),
    `This link works until ${until}. Not expecting it? Ignore this email and nothing is charged.`,
    "",
    "Questions? hello@pastpaperprep.com",
  ].join("\n");
  const F = `font-family:${EMAIL_FONT};`;
  const planPanel = emailPanel(
    `<p style="margin:0;${F}font-size:17px;line-height:1.4;font-weight:700;color:#191917">${escapeHtml(input.plan.title)}</p>`
    + (input.plan.detail ? `<p style="margin:4px 0 0;${F}font-size:15px;line-height:1.5;color:#66645f">${escapeHtml(input.plan.detail)}</p>` : "")
    + `<p style="margin:14px 0 0;${F}font-size:16px;line-height:1.2;color:#66645f"><span style="font-size:30px;font-weight:700;letter-spacing:-0.02em;color:#191917">${escapeHtml(input.plan.amount)}</span>&nbsp;${escapeHtml(input.plan.amountSuffix)}</p>`
    + `<p style="margin:6px 0 0;${F}font-size:15px;line-height:1.4;color:#66645f">${escapeHtml(billing)}</p>`,
  );
  const html = emailDocument({
    title: subject,
    preheader: `${input.plan.title} · ${input.plan.priceLabel} · ${input.plan.billingLine}`,
    body: emailHeading(`${who} asked you to pay for PastPaperPrep`)
      + emailParagraph("Past-paper practice for IGCSE, IB, A Level and CBSE students.", { muted: true, margin: "0 0 20px" })
      + planPanel
      + emailButton(input.url, "Review and pay")
      + `<p style="margin:0 0 10px;${F}font-size:15px;line-height:1.4;font-weight:700;color:#191917">What's included</p>`
      + emailTicks(PARENT_PITCH)
      + (input.quote ? emailQuote(input.quote) : "")
      + emailParagraph(`This link works until ${escapeHtml(until)}. Not expecting it? Ignore this email and nothing is charged.`, { muted: true, size: 14, margin: "0" }),
  });
  return { to: input.to, subject, text, html };
}

export { escapeHtml };

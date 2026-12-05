import "server-only";
import { FAQS } from "@/components/FaqContent";
import { HELPER_CREDIT_COST, HELPER_FREE_WEEKLY_MESSAGES, HELPER_GUEST_WEEKLY_MESSAGES, HELPER_PACKS, HELPER_TIER_LABELS, HELPER_WEEKLY_CREDITS, HELPER_TIERS } from "@/lib/helper/credits";
import { HELPER_NAME } from "@/lib/helper/config";
import { examPassPriceSummary } from "@/lib/exam-pass";
import { formatPrice, PRICING_MODEL, priceForBankCount } from "@/lib/pricing-model";
import { RETENTION_DISCOUNT_PERCENT } from "@/lib/retention-offer";
import { PAUSE_MONTH_OPTIONS } from "@/lib/subscription-pause";

// Help-centre notes for Pepper, built from the same constants the site uses, so a price or credit change updates what
// Pepper says. Fixed per deploy (no dates or per-student values): it is part of the shared cached prefix.

/** The FAQ's course list goes stale as banks launch; Pepper looks subjects up with search_site instead. */
const SKIPPED_FAQ = new Set(["Which courses are available?"]);

const credits = HELPER_TIERS.map((tier) => `${HELPER_TIER_LABELS[tier]} ${HELPER_WEEKLY_CREDITS[tier].toLocaleString("en-US")}`).join(", ");
const packs = HELPER_PACKS.map((pack) => `${pack.credits.toLocaleString("en-US")} credits for ${formatPrice(pack.amountCents)}`).join(" or ");
const builderFrom = formatPrice(priceForBankCount("monthly", PRICING_MODEL.builder.minBanks));

const FACTS = [
  `Plans (US dollars): one bank ${formatPrice(PRICING_MODEL.oneBank.monthlyCents)} a month or ${formatPrice(PRICING_MODEL.oneBank.annualCents)} a year; ${PRICING_MODEL.builder.minBanks} to ${PRICING_MODEL.builder.maxBanks} banks from ${builderFrom} a month; every bank (All Access) ${formatPrice(PRICING_MODEL.allAccess.monthlyCents)} a month or ${formatPrice(PRICING_MODEL.allAccess.annualCents)} a year; or an exam pass, paid once with no renewal, that lasts until the exam session the student picks ends (${examPassPriceSummary()}; the total is the rate times the whole months left, within those caps, so it never rises the later you buy; sessions from May/June 2027 to May/June 2029, May/June passes run to 30 June and Oct/Nov passes to 30 November). Lifetime is no longer sold; anyone who bought it keeps it. Exact prices for a chosen set of banks are on /pricing. Sales or coupons may change what someone pays: don't quote a discount unless the page shows it.`,
  "Free without an account: every full past paper with its mark scheme (/past-papers), revision notes, and a set of free questions in each topic bank. A free account opens all the free exam years in each bank and saves progress. A plan opens every year of its banks, newer questions, practice sets and PDF worksheets.",
  "Accounts: sign in or create one at /login with an email code, Google, or a password. If an email code doesn't arrive, check spam and wait a minute before asking for another. If someone keeps being signed out, a wrong clock on their device is a common cause: set it to update automatically.",
  `${HELPER_NAME} credits: each account gets credits every week, reset Monday 00:00 UTC. A message costs ${HELPER_CREDIT_COST.message} credits and a message with a photo ${HELPER_CREDIT_COST.photo}; pages opened by a simple exact request cost nothing. Weekly credits by plan: ${credits}. Credit packs, ${packs}, are one-off purchases from the account page, last 12 months and are used after the week's credits. Signed-out visitors get ${HELPER_GUEST_WEEKLY_MESSAGES} messages a week; a free account gets ${HELPER_FREE_WEEKLY_MESSAGES}.`,
  "Your progress (/progress) shows questions practised, a weekly streak (5 questions a week keeps it), a calendar of practice and topic coverage per bank. A question counts as practised when its answer is revealed.",
  "My worksheets (/worksheets) keeps saved question sets; the paper builder (/worksheets/build) turns them into PDFs with or without answers (up to 50 questions, needs a plan covering that bank).",
  `Billing: /account/billing shows the student's subscription and opens the secure billing portal for the card and invoices; cancelling or pausing starts there too. To change plan or add banks, signed in, use /pricing. Monthly plans can be paused for ${PAUSE_MONTH_OPTIONS.join(", ").replace(/, (\d+)$/, " or $1")} months instead of cancelling. Cancelling stops future renewals; access lasts until the end of the paid period. Some people leaving are offered ${RETENTION_DISCOUNT_PERCENT}% off instead: never promise this. Anything else about a charge, an invoice or a plan change: hello@pastpaperprep.com.`,
  "Failed payments: when a payment fails, the card is usually retried automatically and access can continue for a short while. Paying the open invoice from /account/billing restores access. Card details are never seen by PastPaperPrep or by you.",
  "Refunds are reviewed case by case and are not guaranteed; ask the student to email hello@pastpaperprep.com within 14 days of the purchase (policy on /refund-policy). You can't issue refunds, change plans or apply discounts.",
  "Referrals (/account/referrals): 1 point for each friend who signs up and verifies their account, 1 point once for adding PastPaperPrep as a preferred source on Google; 5 points = 1 month free.",
  "Student ambassadors (/ambassador): students can apply to represent PastPaperPrep at their school, at most two per school. Teachers: /teachers.",
  "Anything else, or anything you can't settle from these notes or the student's account note: hello@pastpaperprep.com. A person replies.",
];

const faq = FAQS.filter((item) => !SKIPPED_FAQ.has(item.question)).map((item) => `Q: ${item.question}\nA: ${item.answer}`);

/** Appended to the system prompt on the server only (the browser never loads it). */
export const PEPPER_SITE_KNOWLEDGE = `Help notes (how PastPaperPrep works; use these for questions about the site, plans, billing, credits and accounts):
${FACTS.map((fact) => `- ${fact}`).join("\n")}

FAQ:
${faq.join("\n\n")}`;

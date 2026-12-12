import Anthropic from "@anthropic-ai/sdk";
import { after, NextResponse } from "next/server";
import { hasBankAccess, type AccessEntitlement } from "@/lib/access";
import { getBank, type BankSlug } from "@/lib/banks";
import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { consumeHelperCredits, readHelperCredits, releaseHelperCredits } from "@/lib/helper/allowance";
import { issueContinueTicket, readContinueTicket } from "@/lib/helper/continue-ticket";
import { HELPER_BOARDS, helperBoard } from "@/lib/helper/config";
import { accountNote, asksAboutBilling, billingNote, creditsLine, guestNote, planLine } from "@/lib/helper/account-note";
import { formatCredits, helperCreditCost, type HelperCredits, HELPER_DAILY_CREDIT_GUARD, HELPER_FREE_WEEKLY_MESSAGES, HELPER_GUEST_WEEKLY_MESSAGES } from "@/lib/helper/credits";
import { consumeHelperGuest, guestCookieHeader, guestIdFrom, HELPER_GUEST_COOKIE, helperGuestKeys, releaseHelperGuest, requestNetwork, type HelperGuestCharge, type HelperGuestKeys } from "@/lib/helper/guest";
import { authorizeHelperContext, fetchHelperContext, HelperAccessError, type HelperContext, type HelperContextAccess } from "@/lib/helper/context";
import { fullPaperLink, resolveNamedQuestion, type NamedQuestion } from "@/lib/helper/named-question";
import { upgradeHref } from "@/lib/upgrade-copy";
import { ANALYTICS_CONSENT_COOKIE, ANALYTICS_CONSENT_REQUIRED, parseAnalyticsConsent } from "@/lib/analytics-consent";
import { captureHelperGenerations, type HelperConversation, type HelperRoundStats } from "@/lib/helper/llm-analytics";
import { HELPER_OPENED_NOTE } from "@/lib/helper/pepper-prompt";
import { savePepperMark } from "@/lib/helper/pepper-mark";
import { buildPepperMessages } from "@/lib/helper/pepper-prompt";
import { pdfPagesProblem } from "@/lib/helper/pdf-pages";
import { parsePepperRequest } from "@/lib/helper/pepper-request";
import { HELPER_MAX_REPLIES, type PepperChoice } from "@/lib/helper/site-events";
import { HELPER_SITE_CUT_OFF, runSiteAgent, type HelperStopReason, type Send } from "@/lib/helper/site-agent";
import { HELPER_CONTINUE_TEXT, VISUAL_ONLY_TEXT } from "@/lib/helper/site-config";
import { siteShortcut } from "@/lib/helper/site-shortcut";
import type { SiteNavigation } from "@/lib/helper/site-tools";
import { helperTier } from "@/lib/helper/tier";
import { loadSiteData, type SiteData } from "@/lib/helper/site-tools";
import { currentQuestionId } from "@/lib/question-id-aliases";
import { withFailureReporting } from "@/lib/route-failure-reporting";
import { createClient } from "@/lib/supabase/server";
import { ambassadorHelperNote } from "@/lib/helper/ambassador-note";

// One endpoint for Pepper on every surface: the floating button (no question) and a question's Ask Pepper button (that
// question attached). Same prompt, tools, allowance and stream either way.

export const runtime = "nodejs";
// Long jobs (big practice sets, several lookups) get room; Pepper starts winding down at 180 s (HELPER_SITE_WIND_DOWN_MS).
export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" } as const;
/** Owner choice (2026-11-25): Sonnet 5.5 at medium effort is plenty for school-level help and site navigation. */
const DEFAULT_MODEL = "claude-sonnet-5-5";
const BUSY = "The helper is busy right now. Try again in a minute.";
const FAILED = "The helper couldn't answer. Try again.";
const REFUSED = "I can't help with that one. Try asking in a different way.";
/** Told to the model when the rules attached a question the student named or had open. */
const NAMED_NOTE = "The student named this question, or it's the one on their screen: it's attached above with its mark scheme. Answer about it directly; don't say you can't see it.";

/** Out of credits: the panel adds when they come back and how to get more. */
function limitMessage(reason: "week" | "day", left: number, cost: number): string {
  if (reason === "day") return `That's today's limit of ${formatCredits(HELPER_DAILY_CREDIT_GUARD)} credits. Try again tomorrow.`;
  if (left > 0) return `This message needs ${cost} credits and you have ${formatCredits(left)} left.`;
  return "You've used this week's credits.";
}

const jsonError = (error: string, status: number, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) => NextResponse.json({ error, ...extra }, { status, headers: { ...NO_STORE, ...headers } });

/** Guests whose allowance can't be read see the sign-in panel instead (signIn: true), so nothing breaks for them. */
const GUEST_SIGN_IN = "Sign in to use the study helper.";
function guestLimitMessage(reason: "guest" | "network"): string {
  return reason === "guest"
    ? `That's this week's ${HELPER_GUEST_WEEKLY_MESSAGES} free messages. A free account gets ${HELPER_FREE_WEEKLY_MESSAGES} a week.`
    : `Guest messages from this network are used up this week. A free account gets ${HELPER_FREE_WEEKLY_MESSAGES} a week.`;
}

let client: Anthropic | undefined;
function anthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

function requestCookie(request: Request, name: string): string | undefined {
  const prefix = `${name}=`;
  return request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
}

async function handlePOST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return jsonError("The study helper isn't available yet.", 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  const parsed = parsePepperRequest(body);
  if (!parsed) return jsonError("Invalid helper request", 400);
  const browserConsent = !ANALYTICS_CONSENT_REQUIRED || parseAnalyticsConsent(requestCookie(request, ANALYTICS_CONSENT_COOKIE)) === true;
  let question: { bank: BankSlug; questionId: string } | null = null;
  if (parsed.question) {
    if (!getBank(parsed.question.bank)) return jsonError("Invalid helper request", 400);
    const bank = parsed.question.bank as BankSlug;
    if (!HELPER_BOARDS[helperBoard(bank)]) return jsonError("The study helper isn't available for this subject yet.", 403);
    question = { bank, questionId: currentQuestionId(bank, parsed.question.questionId) };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  // Signed-out visitors get Pepper for the site (questions about it, finding things) and for the questions they can open
  // (Ask Pepper on a free question, or one they name): loadHelperContext refuses the rest. Photos stay behind an account.
  // Photos and files come with a free account.
  if (!userId && (parsed.image || parsed.files)) return jsonError("Sign in required", 401);
  if (parsed.files) {
    const problem = await pdfPagesProblem(parsed.files);
    if (problem) return jsonError(problem, 400);
  }
  const attachments = Boolean(parsed.image || parsed.files);
  const fileCounts = parsed.files ? { files: parsed.files.length, pdfs: parsed.files.filter((file) => file.kind === "pdf").length } : {};

  let entitlements: AccessEntitlement[] = [];
  if (userId) {
    const accessResult = await fetchAccessEntitlements(supabase as never, userId);
    if (accessResult.error) return jsonError("Could not verify access", 503);
    entitlements = accessResult.rows as AccessEntitlement[];
  }
  const latest = parsed.messages[parsed.messages.length - 1].text;

  /** A reply the rules wrote, with no model call: free, logged like any other message. */
  const rulesReply = (reply: string, navigation: SiteNavigation | null, kind: string, offers: readonly SiteNavigation[] = [], extra: { choices?: readonly PepperChoice[]; replies?: readonly string[] } = {}) => {
    console.info(JSON.stringify({ event: "helper_usage", surface: "site", rules: true, kind, guest: !userId }));
    const output = navigation ? `${reply}\n${HELPER_OPENED_NOTE(navigation.label, navigation.path)}` : reply;
    try {
      after(captureHelperGenerations({
        userId,
        browserConsent,
        ...(parsed.analyticsId ? { guestAnalyticsId: parsed.analyticsId } : {}),
        rounds: [{ round: 0, model: "rules", stopReason: "end_turn", inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, latencyMs: 0, error: false }],
        meta: { surface: "site", mode: parsed.mode, navigated: Boolean(navigation), creditsReserved: 0, creditsSpent: 0, rules: true, guest: !userId, ...(userId ? {} : { tier: "guest" }), ...(parsed.chat ? { chat: parsed.chat } : {}) },
        conversation: { input: parsed.messages, output },
      }));
    } catch {
      // Analytics never blocks an answer.
    }
    // Offers are pages to choose from: shown as cards, never opened for the student.
    const lines = [...(navigation ? [{ type: "navigate", ...navigation }] : []), { type: "text", text: reply }, ...offers.map((offer) => ({ type: "navigate", ...offer, offer: true })),
      ...(extra.choices?.length ? [{ type: "choices", options: extra.choices }] : []),
      ...(extra.replies?.length ? [{ type: "replies", options: extra.replies }] : []),
      { type: "done", rules: true }];
    return new Response(lines.map((line) => JSON.stringify(line)).join("\n") + "\n", { headers: { ...NO_STORE, "Content-Type": "application/x-ndjson; charset=utf-8" } });
  };

  // Rules first: a question the student names exactly ("2026 May paper 2 TZ1 question 3"), or "this question" right
  // after working on one, is attached so Pepper answers from its mark scheme. A name that fits several gets one question.
  // A question the site chat's rules attached earlier stays for follow-ups, until the student names another one.
  let named: Extract<NamedQuestion, { kind: "attach" }> | null = null;
  if (!attachments && (!question || parsed.named)) {
    let found: NamedQuestion | null = null;
    try {
      found = await resolveNamedQuestion({ messages: parsed.messages, page: parsed.page, recent: question && parsed.named ? question : parsed.recent, ...(parsed.visible ? { visible: parsed.visible } : {}) });
    } catch (error) {
      console.error(JSON.stringify({ event: "helper_named_question_failed", error: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
    }
    if (found?.kind === "ask") return rulesReply(found.reply, null, "ask_question", [], { replies: found.options?.length && found.options.length <= HELPER_MAX_REPLIES ? found.options : [] });
    if (found?.kind === "choose") return rulesReply(found.reply, null, "choose_question", [], { choices: found.options });
    if (found?.kind === "attach" && found.questionId !== question?.questionId) {
      named = found;
      question = { bank: found.bank, questionId: found.questionId };
    }
  }

  // Started now, read after the charge: billing only when the message is about it (a live Stripe read).
  const billing = userId && asksAboutBilling(latest) ? billingNote(userId) : Promise.resolve(null);

  let data: SiteData;
  // Access is checked here, cheaply; the crops download only after the message is charged (below).
  let access: HelperContextAccess | null = null;
  try {
    [data, access] = await Promise.all([
      loadSiteData(),
      question ? authorizeHelperContext(question.bank, question.questionId, entitlements) : Promise.resolve(null),
    ]);
  } catch (error) {
    if (error instanceof HelperAccessError && named) {
      // Named but outside their plan (or the free years, for a guest): the free full past paper has it with its mark
      // scheme, and a plan unlocks it here.
      const paper = await fullPaperLink(named.bank, named.questionId, named.number).catch(() => null);
      const where = userId ? "isn't in your plan" : "isn't in the free years";
      const choices = paper
        ? `Open it in the full past paper to see it with its mark scheme for free, or unlock ${named.bankTitle} and I'll go through it with you here.`
        : `Unlock ${named.bankTitle} and I'll go through it with you here, mark scheme and all.`;
      const offers: SiteNavigation[] = [
        ...(paper ? [{ kind: "page" as const, path: paper, label: `Full past paper · Question ${named.number}`, bank: named.bank }] : []),
        { kind: "page", path: upgradeHref(named.bank, "pepper_locked"), label: `Plans for ${named.bankTitle}`, bank: named.bank },
      ];
      return rulesReply(`That's ${named.label}. It ${where}, so I can't use its mark scheme here. ${choices}`, null, "named_locked", offers);
    }
    if (error instanceof HelperAccessError) return jsonError("Access required", 403);
    console.error(JSON.stringify({ event: "helper_context_failed", bank: question?.bank, error: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
    return jsonError(question ? "The question could not load. Try again." : FAILED, 503);
  }

  // Rules first: an exact paper, topic or subject opens with no model call and costs the student nothing.
  if (!question && !attachments) {
    const shortcut = siteShortcut(data, latest, parsed.page, parsed.messages.length > 1);
    if (shortcut) return rulesReply(shortcut.reply, shortcut.navigation, shortcut.navigation.kind);
  }

  // The plan tier and the cost are the server's: entitlements read above, and whether this message carries a photo.
  const tier = userId ? helperTier(entitlements) : "guest";
  // A message with files costs what a photo does.
  const cost = helperCreditCost(attachments);
  const surface = question ? "question" : "site";
  let charge: { kind: "account"; userId: string; charge: Parameters<typeof releaseHelperCredits>[1] } | { kind: "guest"; keys: HelperGuestKeys; charge: HelperGuestCharge };
  let credits: HelperCredits | null = null;
  let guestLeft = 0;
  const responseHeaders: Record<string, string> = {};
  let note: string;
  if (userId) {
    // One charge per message, however many model calls it takes (src/lib/helper/allowance.ts).
    const allowance = await consumeHelperCredits(userId, tier as Exclude<typeof tier, "guest">, cost);
    if (allowance.status !== "ok") {
      if (allowance.status === "disabled") return jsonError("The study helper is paused right now. Try again later.", 503);
      if (allowance.status === "busy") return jsonError("The helper is very busy today. Try again tomorrow.", 503);
      if (allowance.status === "error") return jsonError("Could not check your credits", 503);
      return jsonError(limitMessage(allowance.reason, allowance.credits.planLeft + allowance.credits.packLeft, cost), 429, { reason: allowance.reason, cost, credits: allowance.credits });
    }
    charge = { kind: "account", userId, charge: allowance.charge };
    credits = allowance.credits;
    note = accountNote([planLine(entitlements), creditsLine(allowance.credits), await billing]);
  } else {
    const guest = guestIdFrom(requestCookie(request, HELPER_GUEST_COOKIE));
    if (guest.isNew) responseHeaders["Set-Cookie"] = guestCookieHeader(guest.id);
    const keys = helperGuestKeys(guest.id, requestNetwork(request.headers));
    if (!keys) return jsonError(GUEST_SIGN_IN, 401, { signIn: true });
    const allowance = await consumeHelperGuest(keys);
    if (allowance.status === "limit") {
      return jsonError(guestLimitMessage(allowance.reason), 429, { reason: allowance.reason, guest: { left: 0, limit: HELPER_GUEST_WEEKLY_MESSAGES }, signIn: true }, responseHeaders);
    }
    if (allowance.status === "busy") return jsonError("Lots of visitors are asking right now. Sign in to keep going.", 503, { signIn: true }, responseHeaders);
    if (allowance.status !== "ok") return jsonError(GUEST_SIGN_IN, 401, { signIn: true });
    charge = { kind: "guest", keys, charge: allowance.charge };
    guestLeft = allowance.left;
    note = guestNote(allowance.left);
  }
  // The ambassador hub only: lets an accepted ambassador draft posts about us (one status read, on that page alone).
  const ambassadorNote = userId && !question ? await ambassadorHelperNote(parsed.page, supabase) : null;
  const giveBack = () => charge.kind === "account" ? releaseHelperCredits(charge.userId, charge.charge) : releaseHelperGuest(charge.keys, charge.charge);

  // Only a charged message downloads crops, so a student who is out of credits never costs a storage read.
  let context: HelperContext | null = null;
  if (access) {
    try {
      context = await fetchHelperContext(access);
    } catch (error) {
      await giveBack();
      console.error(JSON.stringify({ event: "helper_context_failed", bank: access.bank, error: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
      return jsonError("The question could not load. Try again.", 503, {}, responseHeaders);
    }
  }

  // Model-call analytics: counts collected per round, plus the message text below, sent after the response has finished.
  const rounds: HelperRoundStats[] = [];
  const outcome: { refused: boolean; navigated: boolean; creditsSpent: number; stopped?: HelperStopReason; toolCalls?: number; toolErrors?: number; toolRepeats?: number; visuals?: number; searches?: number } = { refused: false, navigated: false, creditsSpent: userId ? cost : 0 };
  const continued = parsed.messages.at(-1)?.text === HELPER_CONTINUE_TEXT;
  // What the student typed and what Pepper wrote, for the owner's message log (photos reduced to a marker).
  const conversation: HelperConversation = {
    input: parsed.messages.map((turn, index) => ({ role: turn.role, text: index === parsed.messages.length - 1 && attachments ? `${attachmentMarker(parsed)} ${turn.text}` : turn.text })),
    output: "",
  };
  let finishAnalytics: () => void = () => {};
  const analyticsDone = new Promise<void>((resolve) => { finishAnalytics = resolve; });
  try {
    after(analyticsDone.then(() => captureHelperGenerations({
      userId,
      browserConsent,
      ...(parsed.analyticsId ? { guestAnalyticsId: parsed.analyticsId } : {}),
      rounds,
      meta: { surface, mode: parsed.mode, photo: Boolean(parsed.image), ...fileCounts, ...(question ? { bank: question.bank } : {}), refused: outcome.refused, navigated: outcome.navigated, creditsReserved: userId ? cost : 0, creditsSpent: outcome.creditsSpent, tier, guest: !userId, ...(named ? { named: true } : {}), ...(parsed.chat ? { chat: parsed.chat } : {}), ...(outcome.stopped ? { stopped: outcome.stopped } : {}), ...(outcome.toolCalls !== undefined ? { toolCalls: outcome.toolCalls, toolErrors: outcome.toolErrors, toolRepeats: outcome.toolRepeats } : {}), ...(outcome.visuals ? { visuals: outcome.visuals } : {}), ...(outcome.searches ? { searches: outcome.searches } : {}), ...(continued ? { continued: true } : {}) },
      conversation,
    })));
  } catch {
    finishAnalytics();
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const body$ = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Send = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      let sentText = false;
      // Pepper's own words only: a score is read from its "Mark: X / Y" first line, so notes like "[Opened …]" stay out.
      let replyText = "";
      // Logged after the reply, so the reply itself starts the conversation's output (a "Mark: x/y" line stays first).
      let openedNote = "";
      try {
        if (named && context) {
          // The chat keeps this question attached for follow-ups; it opens in the bank unless it's already on screen.
          send({ type: "attach", question: { bank: named.bank, questionId: named.questionId, label: named.label, freePreview: context.freePreview } });
          if (!named.onScreen) {
            send({ type: "navigate", kind: "bank", path: named.focusPath, label: named.label, bank: named.bank });
            openedNote = HELPER_OPENED_NOTE(named.label, named.focusPath);
            outcome.navigated = true;
          }
        }
        const result = await runSiteAgent({
          api: anthropic().beta.messages,
          model: userId ? process.env.HELPER_MODEL?.trim() || DEFAULT_MODEL : process.env.HELPER_GUEST_MODEL?.trim() || process.env.HELPER_MODEL?.trim() || DEFAULT_MODEL,
          data,
          messages: buildPepperMessages(parsed, context, [note, ...(named ? [NAMED_NOTE] : []), ...(ambassadorNote ? [ambassadorNote] : [])]),
          send: (event) => {
            if (event.type === "text") { sentText = true; conversation.output += event.text; replyText += event.text; }
            if (event.type === "navigate") conversation.output += `\n${HELPER_OPENED_NOTE(event.label, event.path)}`;
            if (event.type === "artifact") conversation.output += `\n[Visual: ${event.artifact.kind}]`;
            if (event.type === "sources") conversation.output += `\n[Sources: ${event.sources.length}]`;
            send(event);
          },
          signal: abort.signal,
          onRound: (stats) => { rounds.push(stats); },
          usage: { surface, mode: parsed.mode, photo: Boolean(parsed.image), ...(parsed.files ? { files: true } : {}), ...(question ? { bank: question.bank } : {}), guest: !userId },
          // Practice sets follow the paper builder's rule: only banks the student's plan covers (none for a guest).
          tools: { canBuild: (bank) => Boolean(userId) && hasBankAccess(bank as BankSlug, entitlements) },
          // Web search is for public facts: never offered with the student's own files or photo, or an attached question.
          webSearch: !attachments && !context,
        });
        outcome.refused = result.refused;
        outcome.navigated = outcome.navigated || result.navigated;
        outcome.toolCalls = result.toolCalls;
        outcome.toolErrors = result.toolErrors;
        outcome.toolRepeats = result.repeats;
        outcome.visuals = result.visuals;
        outcome.searches = result.searches;
        if (result.stopped) outcome.stopped = result.stopped;
        if (!result.sentText && !result.navigated && !result.visuals) {
          // Nothing reached the student: give the message back (only ever before the first words).
          await giveBack();
          outcome.creditsSpent = 0;
          send({ type: "error", message: REFUSED, status: 422 });
        } else {
          if (!result.sentText && !result.navigated) {
            // Only a visual, with no words. A visual can still fail to draw in the browser (a slip in a diagram's
            // syntax), so a picture alone is never charged, and a line of text says what it's for.
            send({ type: "text", text: VISUAL_ONLY_TEXT });
            conversation.output += `\n${VISUAL_ONLY_TEXT}`;
            if ((await giveBack()) !== false) {
              outcome.creditsSpent = 0;
              if (charge.kind === "account") {
                const balance = await readHelperCredits(supabase as never, charge.userId, tier as Exclude<typeof tier, "guest">).catch(() => null);
                if (balance) credits = { tier: balance.tier, weekly: balance.weekly, planLeft: balance.planLeft, packLeft: balance.packLeft, resetsAt: balance.resetsAt };
              } else {
                guestLeft += 1;
              }
            }
          }
          if (userId && question && context && parsed.mode === "mark") {
            const result = await savePepperMark(userId, question, context, replyText);
            if (result) send({ type: "score", bank: question.bank, questionId: question.questionId, result });
          }
          // Continue after a wound-down reply: that reply's charge is given back (once: the refund names the charge),
          // so the two cost one message. Only once the continuation has reached the student.
          if (continued && charge.kind === "account" && parsed.continueTicket) {
            const earlier = readContinueTicket(parsed.continueTicket, charge.userId);
            if (earlier && earlier !== charge.charge.chargeId && await releaseHelperCredits(charge.userId, { chargeId: earlier })) {
              outcome.creditsSpent = 0;
              const balance = await readHelperCredits(supabase as never, charge.userId, tier as Exclude<typeof tier, "guest">).catch(() => null);
              if (balance) credits = { tier: balance.tier, weekly: balance.weekly, planLeft: balance.planLeft, packLeft: balance.packLeft, resetsAt: balance.resetsAt };
            }
          }
          // A reply wound down before the job was done offers a Continue button, with a ticket that makes it free.
          const ticket = result.stopped && charge.kind === "account" ? issueContinueTicket(charge.userId, charge.charge.chargeId) : null;
          const more = result.stopped ? { more: true, ...(ticket ? { ticket } : {}) } : {};
          send(credits ? { type: "done", credits, cost, ...more } : { type: "done", guest: { left: guestLeft, limit: HELPER_GUEST_WEEKLY_MESSAGES }, ...more });
        }
      } catch (error) {
        if (abort.signal.aborted) return;
        if (!sentText) { await giveBack(); outcome.creditsSpent = 0; }
        const busy = error instanceof Anthropic.RateLimitError || (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500);
        if (sentText) send({ type: "text", text: HELPER_SITE_CUT_OFF });
        send({ type: "error", message: busy ? BUSY : FAILED, status: busy ? 503 : 502 });
      } finally {
        if (openedNote) conversation.output += `${conversation.output ? "\n" : ""}${openedNote}`;
        finishAnalytics();
        try { controller.close(); } catch { /* already closed by a cancel */ }
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(body$, {
    headers: {
      ...NO_STORE,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Helper-Credits-Left": String(credits ? credits.planLeft + credits.packLeft : guestLeft),
      ...responseHeaders,
      ...(context ? { "X-Helper-Free-Preview": context.freePreview ? "1" : "0" } : {}),
    },
  });
}

/** How a message's attachments show in the owner's message log: kinds and counts, never file names or contents. */
function attachmentMarker(request: { image?: unknown; files?: { kind: "image" | "pdf" }[] }): string {
  if (request.image) return "[photo]";
  const photos = request.files?.filter((file) => file.kind === "image").length ?? 0;
  const pdfs = (request.files?.length ?? 0) - photos;
  return `[${[photos ? `${photos} photo${photos > 1 ? "s" : ""}` : "", pdfs ? `${pdfs} PDF${pdfs > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ")}]`;
}

export const POST = withFailureReporting("/api/helper", handlePOST);

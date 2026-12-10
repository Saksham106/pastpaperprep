import "server-only";
import { randomUUID } from "node:crypto";
import { GUEST_ANALYTICS_ID, stableAnalyticsDistinctId } from "@/lib/analytics-consent";
import { CHAT_ID } from "@/lib/helper/pepper-request";
import { hasCurrentConsent } from "@/lib/server-conversion-analytics";

/**
 * PostHog LLM analytics for Pepper: one `$ai_generation` event per model call.
 * Property names follow https://posthog.com/docs/llm-analytics/manual-capture.
 *
 * PRIVACY: the round properties are counts and fixed vocabularies only, picked by name from a typed allowlist, so
 * extra fields passed in are dropped. Message text is a separate, explicit input (`conversation`): what the student
 * typed and what Pepper wrote, owner decision 2026-12-02, so the owner can read what people ask. Photos, tool inputs and
 * results and the attached question's materials are never logged. HELPER_LOG_MESSAGES=off turns the text off.
 */

/** One model call, as reported by runSiteAgent's `onRound`. */
export type HelperRoundStats = {
  /** Zero-based, same as the helper_usage log. */
  round: number;
  model: string;
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  latencyMs: number;
  error: boolean;
  /** The student stopped the reply (stream aborted); not counted as an error. */
  cancelled?: boolean;
  httpStatus?: number;
  /** Web searches the model ran during this call (billed per search). */
  webSearches?: number;
};

/** Bounded per-message context. */
export type HelperTraceMeta = {
  surface: "question" | "site";
  mode?: string;
  photo?: boolean;
  /** Files attached with the + button, and how many were PDFs (counts only, never names). */
  files?: number;
  pdfs?: number;
  /** Visuals (show_artifact) sent with the reply: a whole-reply total, so it rides on the last round only. */
  visuals?: number;
  bank?: string;
  refused?: boolean;
  navigated?: boolean;
  /** Credits reserved for the message when it started. */
  creditsReserved?: number;
  /** Credits actually charged: 0 when they were given back (nothing reached the student). */
  creditsSpent?: number;
  tier?: string;
  /** A signed-out visitor. */
  guest?: boolean;
  /** Answered by the rules, with no model call. */
  rules?: boolean;
  /** The rules attached a question the student named in the site chat, or the one on their screen. */
  named?: boolean;
  /** The browser's random chat id: PostHog's `$ai_session_id`, so one chat's messages group into a session. */
  chat?: string;
  /** Why the reply was wound down early (step backstop, loop, repeated errors, time), for tuning the limits. */
  stopped?: "rounds" | "loop" | "errors" | "time";
  /** Tool calls in the message, how many failed, and how many were blocked as exact repeats. */
  toolCalls?: number;
  toolErrors?: number;
  toolRepeats?: number;
  /** The student pressed Continue after a wound-down reply. */
  continued?: boolean;
};

/** The text of one message exchange: the history sent (photos already reduced to a marker) and the reply. */
export type HelperConversation = { input: { role: "user" | "assistant"; text: string }[]; output: string };

const MAX_LOGGED_TURNS = 12;
const MAX_LOGGED_CHARS = 4_000;
const PHOTO_MARKER = /data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/g;
const clip = (text: string) => {
  const clean = text.replace(PHOTO_MARKER, "[photo]");
  return clean.length > MAX_LOGGED_CHARS ? `${clean.slice(0, MAX_LOGGED_CHARS)}…` : clean;
};

/** Pure: PostHog's `$ai_input` / `$ai_output_choices` for the last round, or nothing when logging is off. */
export function conversationProperties(conversation: HelperConversation | undefined, enabled = process.env.HELPER_LOG_MESSAGES !== "off"): Record<string, unknown> {
  if (!enabled || !conversation || !Array.isArray(conversation.input)) return {};
  const input = conversation.input.slice(-MAX_LOGGED_TURNS)
    .filter((turn) => (turn.role === "user" || turn.role === "assistant") && typeof turn.text === "string")
    .map((turn) => ({ role: turn.role, content: clip(turn.text) }));
  const output = typeof conversation.output === "string" ? clip(conversation.output) : "";
  return { $ai_input: input, $ai_output_choices: [{ role: "assistant", content: output }] };
}

const SURFACES = new Set(["question", "site"]);
const SAFE_WORD = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback);

/** Pure: the `$ai_generation` property bag for one round. Exported for tests. */
export function buildGenerationProperties(
  traceId: string,
  round: HelperRoundStats,
  roundsTotal: number,
  meta: HelperTraceMeta,
  consented: boolean,
): Record<string, string | number | boolean> {
  const properties: Record<string, string | number | boolean> = {
    $ai_trace_id: traceId,
    $ai_span_id: randomUUID(),
    $ai_span_name: "pepper_round",
    $ai_model: typeof round.model === "string" ? round.model.slice(0, 100) : "unknown",
    $ai_provider: "anthropic",
    $ai_input_tokens: num(round.inputTokens),
    $ai_output_tokens: num(round.outputTokens),
    $ai_cache_read_input_tokens: num(round.cacheReadTokens),
    $ai_cache_creation_input_tokens: num(round.cacheWriteTokens),
    $ai_latency: Math.round(num(round.latencyMs)) / 1000,
    $ai_stream: true,
    $ai_is_error: round.error === true && round.cancelled !== true,
    $process_person_profile: consented,
    $geoip_disable: true,
    round: num(round.round),
    rounds_total: num(roundsTotal),
    surface: SURFACES.has(meta.surface) ? meta.surface : "site",
  };
  if (typeof round.stopReason === "string" && SAFE_WORD.test(round.stopReason)) properties.$ai_stop_reason = round.stopReason;
  if (typeof round.httpStatus === "number" && Number.isInteger(round.httpStatus) && round.httpStatus >= 100 && round.httpStatus < 600) properties.$ai_http_status = round.httpStatus;
  if (typeof meta.mode === "string" && SAFE_WORD.test(meta.mode)) properties.mode = meta.mode;
  if (typeof meta.photo === "boolean") properties.photo = meta.photo;
  for (const key of ["files", "pdfs"] as const) {
    const value = meta[key];
    if (typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 10) properties[key] = value;
  }
  if (typeof meta.bank === "string" && SAFE_WORD.test(meta.bank)) properties.bank = meta.bank;
  if (typeof meta.refused === "boolean") properties.refused = meta.refused;
  if (typeof meta.navigated === "boolean") properties.navigated = meta.navigated;
  if (round.cancelled === true) properties.cancelled = true;
  if (typeof round.webSearches === "number" && Number.isInteger(round.webSearches) && round.webSearches > 0 && round.webSearches <= 1000) properties.web_searches = round.webSearches;
  if (typeof meta.creditsReserved === "number" && Number.isFinite(meta.creditsReserved) && meta.creditsReserved >= 0) properties.credits_reserved = meta.creditsReserved;
  if (typeof meta.creditsSpent === "number" && Number.isFinite(meta.creditsSpent) && meta.creditsSpent >= 0) properties.credits_spent = meta.creditsSpent;
  if (typeof meta.tier === "string" && SAFE_WORD.test(meta.tier)) properties.tier = meta.tier;
  if (meta.guest === true) properties.guest = true;
  if (meta.rules === true) properties.rules = true;
  if (meta.named === true) properties.named = true;
  if (meta.stopped === "rounds" || meta.stopped === "loop" || meta.stopped === "errors" || meta.stopped === "time") properties.stopped = meta.stopped;
  for (const [key, value] of [["tool_calls", meta.toolCalls], ["tool_errors", meta.toolErrors], ["tool_repeats", meta.toolRepeats]] as const) {
    if (typeof value === "number" && Number.isInteger(value) && value >= 0) properties[key] = value;
  }
  if (meta.continued === true) properties.continued = true;
  if (typeof meta.chat === "string" && CHAT_ID.test(meta.chat)) properties.$ai_session_id = meta.chat;
  return properties;
}

/** Whole-reply totals, sent once, on the reply's last round, so summing them over events counts each reply once. */
export function replyTotalProperties(meta: HelperTraceMeta): Record<string, number> {
  const visuals = meta.visuals;
  return typeof visuals === "number" && Number.isInteger(visuals) && visuals > 0 && visuals <= 10 ? { visuals } : {};
}

/**
 * Best-effort: one batched POST for all rounds of a message. Never throws, no token means no-op. One consent lookup
 * per message, and only when the request's own browser has opted in. Linked to the account only when the browser's
 * consent cookie accepts AND the account's stored acceptance is current; otherwise a random per-trace anonymous id.
 * Either way each event carries the account id as `user_id`.
 */
export async function captureHelperGenerations(input: { userId: string | null; browserConsent: boolean; guestAnalyticsId?: string; rounds: HelperRoundStats[]; meta: HelperTraceMeta; conversation?: HelperConversation }): Promise<void> {
  try {
    const token = process.env.POSTHOG_PROJECT_TOKEN ?? process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
    if (!token || !input.rounds.length) return;
    const base = new URL(process.env.POSTHOG_HOST || process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com");
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) return;
    // Linked to the account only like browser analytics: this browser opted in AND the account's acceptance is current.
    const consented = input.browserConsent === true && input.userId ? await hasCurrentConsent(input.userId) : false;
    const traceId = randomUUID();
    // A guest whose browser analytics are on keeps its own anonymous browser id, so the chat sits with its page views.
    const guestId = !input.userId && input.browserConsent === true && input.guestAnalyticsId && GUEST_ANALYTICS_ID.test(input.guestAnalyticsId) ? input.guestAnalyticsId : null;
    const distinctId = (consented ? stableAnalyticsDistinctId(input.userId) : null) ?? guestId ?? `anon:${randomUUID()}`;
    const timestamp = new Date().toISOString();
    const last = input.rounds.length - 1;
    const batch = input.rounds.map((round, index) => ({
      event: "$ai_generation",
      distinct_id: distinctId,
      timestamp,
      // The account id rides on every reply; consent only adds the person profile (and email) via the distinct id.
      // The text and the whole-reply totals ride on the last round only: the whole exchange, once.
      properties: {
        ...buildGenerationProperties(traceId, round, input.rounds.length, input.meta, consented),
        ...(input.userId ? { user_id: input.userId } : {}),
        ...(index === last ? { ...replyTotalProperties(input.meta), ...conversationProperties(input.conversation) } : {}),
      },
    }));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1_500);
    try {
      await fetch(new URL("/batch/", base), {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ api_key: token, batch }),
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Analytics must never affect the helper.
  }
}

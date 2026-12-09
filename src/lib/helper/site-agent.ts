import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { HelperRoundStats } from "@/lib/helper/llm-analytics";
import { HELPER_SITE_DEADLINE_MS, HELPER_SITE_FINAL_ANSWER_MS, HELPER_SITE_MAX_ROUNDS, HELPER_SITE_WIND_DOWN_MS, HELPER_SITE_WIND_DOWN_ROUND } from "@/lib/helper/site-config";
import type { SiteHelperEvent } from "@/lib/helper/site-events";
import { PEPPER_SYSTEM_PROMPT } from "@/lib/helper/pepper-prompt";
import { PEPPER_SITE_KNOWLEDGE } from "@/lib/helper/site-knowledge";
import { collectSources, PEPPER_BLOCKED_DOMAINS } from "@/lib/helper/web-search";
import { buildPracticeSetTool, runSiteTool, siteToolStep, SITE_TOOLS, syllabusCodeTool, type SiteData, type ToolContext } from "@/lib/helper/site-tools";

/** Per model call: room for a full worked explanation or a marking breakdown. Only what is written is billed. */
const MAX_TOKENS = 8000;
export const HELPER_SITE_CUT_OFF = "\n\n_Sorry, that answer was cut off. Try again._";
/** After a reply stopped at the time limit: the Continue button picks it up. */
export const HELPER_SITE_TIME_CUT_OFF = "\n\n_That took longer than expected, so I stopped here. Press Continue and I'll pick it up._";
/** The result for a tool call skipped because the message ran out of time. */
export const SKIPPED_TOOL_RESULT = "Not run: this message is out of time. Answer now with what you have; the student can press Continue for the rest.";

export type Send = (event: SiteHelperEvent) => void;

/** Added after the tool results that come before the last model call, which runs with tools off. */
export const LAST_ROUND_NOTE = "[Operator note: no more tool calls are possible for this message. Write your reply to the student now: say what you opened or built, say plainly what you couldn't do yet, and offer to do the next part if they ask. Don't promise to open or build anything now.]";

/** Added to tool results once Pepper has used most of its steps: finish now rather than start new work. */
export const WIND_DOWN_NOTE = "[Operator note: you are running low on steps for this message. Finish what you are doing with at most one or two more tool calls, then answer. If the job isn't done, say what you've done and what's left; the student can press Continue.]";

/** Why a reply was wound down early, for the Continue button and the logs. */
export type HelperStopReason = "rounds" | "loop" | "errors" | "time";

/** Same tool and same input, keys sorted: two calls that would do exactly the same thing. */
export function toolFingerprint(name: string, input: unknown): string {
  const canonical = (value: unknown): unknown => Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === "object"
      ? Object.fromEntries(Object.keys(value as Record<string, unknown>).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]))
      : typeof value === "string" ? value.trim().toLowerCase() : value;
  return `${name}:${JSON.stringify(canonical(input))}`;
}

/**
 * Loop detection, kept deliberately narrow so real work never trips it: different calls (five units searched one by one)
 * are always fine. Only an exact repeat of a call that already failed, the same call made three times, or three failed
 * calls in a row count as stuck.
 */
export class LoopGuard {
  private seen = new Map<string, { count: number; failed: string | null }>();
  private failedInARow = 0;
  stuck: "loop" | "errors" | null = null;

  /** A failed result to return instead of running the call again, or null to run it. */
  before(fingerprint: string): string | null {
    const prior = this.seen.get(fingerprint);
    const count = (prior?.count ?? 0) + 1;
    this.seen.set(fingerprint, { count, failed: prior?.failed ?? null });
    if (count >= 3) this.stuck = "loop";
    if (prior?.failed) {
      this.stuck ??= count >= 3 ? "loop" : null;
      return `You already made exactly this call and it failed: ${prior.failed} Don't repeat it. Change the input (look up exact values with bank_details or search_site) or tell the student what's wrong.`;
    }
    return null;
  }

  /**
   * A tool found new links (a syllabus code's filter): a call that failed before may work now, e.g. open_page on a
   * link that was unknown until then. Earlier failures stop blocking repeats; the three-in-a-row count starts again.
   */
  forgetFailures(): void {
    for (const entry of this.seen.values()) entry.failed = null;
    this.failedInARow = 0;
    if (this.stuck === "errors") this.stuck = null;
  }

  after(fingerprint: string, failed: string | null): void {
    const entry = this.seen.get(fingerprint);
    if (entry) entry.failed = failed;
    this.failedInARow = failed ? this.failedInARow + 1 : 0;
    if (this.failedInARow >= 3) this.stuck ??= "errors";
  }
}

/** A user message with an operator note added at the end (used when a round is cut short and its results are gone). */
function withNote(message: Anthropic.Beta.BetaMessageParam, note: string): Anthropic.Beta.BetaMessageParam {
  if (message.role !== "user") return message;
  const content = typeof message.content === "string" ? [{ type: "text" as const, text: message.content }] : message.content ?? [];
  return { ...message, content: [...content, { type: "text", text: note }] };
}

/** Characters held back at the start of a round while checking its first line. */
const OPENING_HOLD = 48;
/** A first line that is only a code-style token, such as DRAFT_PLACEHOLDER: never meant for the student. */
const PLACEHOLDER_LINE = /^\s*[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\s*(?:\n+|$)/;

/** Drops a leading placeholder token line from a round's opening text. Exported for tests. */
export function withoutPlaceholderLine(text: string): string {
  return text.replace(PLACEHOLDER_LINE, "");
}

/**
 * Anthropic's web search, run on its servers inside a model call. Other revision sites never come back; the pages Pepper
 * cites are sent to the browser as source links. Last in the tool list, after Pepper's own tools. No search limit of our
 * own (owner decision 2026-12-07: watch usage first); a message's model calls are bounded by the round backstop.
 *
 * Called directly, not through dynamic filtering: filtered results reach the model as code output, which it can't cite,
 * so replies came back with no source links (seen live 2026-12-09). Direct calls cost more input tokens per search, but
 * searches are rare and every fact then links to its page.
 */
export const PEPPER_WEB_SEARCH: Anthropic.Beta.BetaToolUnion = {
  type: "web_search_20260209",
  name: "web_search",
  allowed_callers: ["direct"],
  blocked_domains: [...PEPPER_BLOCKED_DOMAINS],
};
/** Haiku models only take the basic search tool (no dynamic filtering). */
const HAIKU_WEB_SEARCH: Anthropic.Beta.BetaToolUnion = { type: "web_search_20250305", name: "web_search", blocked_domains: [...PEPPER_BLOCKED_DOMAINS] };

/** Pepper's tools for a model: its own, plus web search unless this message has none (files, a photo, a question). */
function pepperTools(model: string, webSearch: boolean): Anthropic.Beta.BetaToolUnion[] {
  if (!webSearch) return SITE_TOOLS;
  return [...SITE_TOOLS, model.includes("haiku") ? HAIKU_WEB_SEARCH : PEPPER_WEB_SEARCH];
}

/**
 * Whether a reply ends with a server tool call still to run: a paused turn, or a web search asked for alongside one of
 * Pepper's own tools (the API runs it in the next call). The next call must then keep the tools on.
 */
export function pendingServerTool(message: Pick<Anthropic.Beta.BetaMessage, "stop_reason" | "content">): boolean {
  if (message.stop_reason === "pause_turn") return true;
  const done = new Set(message.content.flatMap((block) => "tool_use_id" in block && typeof block.tool_use_id === "string" ? [block.tool_use_id] : []));
  return message.content.some((block) => block.type === "server_tool_use" && !done.has(block.id));
}

/** The shared cached prefix: Pepper's rules, then the help notes (server-only, so the browser never loads them). */
const PEPPER_SYSTEM = `${PEPPER_SYSTEM_PROMPT}\n\n${PEPPER_SITE_KNOWLEDGE}`;

/**
 * The agent loop: stream a reply, run any tool calls, send their results back, repeat. Text streams to the student as
 * it arrives; navigations go out as their own events. Returns whether any text reached the student.
 */
export async function runSiteAgent(options: {
  api: Pick<Anthropic["beta"]["messages"], "stream">;
  model: string;
  data: SiteData;
  messages: Anthropic.Beta.BetaMessageParam[];
  send: Send;
  signal?: AbortSignal;
  /** Counts-only log fields (never text): surface, mode, photo, bank. */
  usage?: Record<string, string | boolean>;
  /** Called once per model call (also when it throws) with counts and timing only, never text. */
  onRound?: (stats: HelperRoundStats) => void;
  /** Offer web search (default on). Off for messages with files, a photo or an attached question. */
  webSearch?: boolean;
  /** Which banks the student's plan covers, for building practice sets; plus test hooks. */
  tools?: Pick<ToolContext, "canBuild" | "builderQuestions" | "bankQuestions" | "seed">;
  /** Test hooks: the backstop, the wind-down point, the hard deadlines and the clock. */
  limits?: { maxRounds?: number; windDownRound?: number; windDownMs?: number; deadlineMs?: number; finalAnswerMs?: number; now?: () => number };
}): Promise<{ sentText: boolean; navigated: boolean; refused: boolean; rounds: number; stopped: HelperStopReason | null; toolCalls: number; toolErrors: number; repeats: number; visuals: number; searches: number }> {
  const { api, model, data, send, signal } = options;
  const maxRounds = options.limits?.maxRounds ?? HELPER_SITE_MAX_ROUNDS;
  const windDownRound = options.limits?.windDownRound ?? HELPER_SITE_WIND_DOWN_ROUND;
  const windDownMs = options.limits?.windDownMs ?? HELPER_SITE_WIND_DOWN_MS;
  const deadlineMs = options.limits?.deadlineMs ?? HELPER_SITE_DEADLINE_MS;
  const finalAnswerMs = options.limits?.finalAnswerMs ?? HELPER_SITE_FINAL_ANSWER_MS;
  const now = options.limits?.now ?? Date.now;
  const began = now();
  const messages = [...options.messages];
  const context: ToolContext = { data, navigations: 0, ...options.tools };
  const guard = new LoopGuard();
  let sentText = false;
  let stopped: HelperStopReason | null = null;
  let toolCalls = 0;
  let toolErrors = 0;
  let repeats = 0;
  let finalNext = false;
  // The last reply left a server tool call to run (a paused search): the next call carries on from it, tools on.
  let pending = false;
  let searches = 0;
  const tools = pepperTools(model, options.webSearch !== false);
  // Every page cited this message, in order; sent once as source links when the reply ends.
  const cited: unknown[] = [];
  let sourcesSent = 0;
  const sendSources = () => {
    const sources = collectSources(cited);
    if (sources.length > sourcesSent) { sourcesSent = sources.length; send({ type: "sources", sources }); }
  };
  const summary = (refused: boolean, rounds: number) => {
    sendSources();
    return { sentText, navigated: context.navigations > 0, refused, rounds, stopped, toolCalls, toolErrors, repeats, visuals: context.artifacts ?? 0, searches };
  };
  for (let round = 0; round < maxRounds; round += 1) {
    const lastRound = round === maxRounds - 1 || finalNext;
    const startedAt = Date.now();
    let final: Anthropic.Beta.BetaMessage;
    let roundText = false;
    // Words already shown this round, then a web search: the words after it start a new paragraph.
    let breakNext = false;
    const emit = (text: string) => {
      if (!text) return;
      // Words from an earlier round stay on screen: start this round's on a new paragraph.
      if (sentText && (!roundText || breakNext)) send({ type: "text", text: "\n\n" });
      breakNext = false;
      roundText = true;
      sentText = true;
      send({ type: "text", text });
    };
    // The first line of each round is held back until it is complete, so a stray placeholder token never shows.
    let opening: string | null = "";
    const flushOpening = () => {
      if (opening === null) return;
      const held = opening;
      opening = null;
      emit(withoutPlaceholderLine(held));
    };
    // A hard stop for this call, so a slow round can't run into the route's limit: a tool round leaves room for the
    // final answer, and the final answer stops at the deadline.
    const timer = new AbortController();
    const timeout = setTimeout(() => timer.abort(), Math.max(0, began + (lastRound ? deadlineMs : deadlineMs - finalAnswerMs) - now()));
    try {
    const stream = api.stream({
      model,
      max_tokens: MAX_TOKENS,
      system: [{ type: "text", text: PEPPER_SYSTEM, cache_control: { type: "ephemeral" } }],
      // Also cache the conversation so far: each tool round re-sends it, and the next round reads it from cache.
      cache_control: { type: "ephemeral" },
      tools,
      // The last round must answer in words, so a looping model still ends with a reply; unless a search is still
      // to run, which needs the tools on.
      ...(lastRound && !pending ? { tool_choice: { type: "none" as const } } : {}),
      messages,
      // Sonnet 5.5 at medium effort (owner decision, 2026-11-25).
      output_config: { effort: "medium" },
      // Haiku has no server-side refusal fallback.
      ...(model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    }, { signal: signal ? AbortSignal.any([signal, timer.signal]) : timer.signal });
    for await (const event of stream) {
      // A web search runs on the model's side: show it as a step while it works.
      if (event.type === "content_block_start" && event.content_block.type === "server_tool_use") {
        if (event.content_block.name === "web_search") send({ type: "step", label: "Searching the web" });
        // Pepper writes nothing before a tool call: a line still held back is narration ("Need official source."), so
        // it never shows. Words already on screen stay, and the answer after the search starts a new paragraph.
        if (opening !== null) opening = "";
        else if (roundText) breakNext = true;
      }
      if (event.type === "content_block_delta" && event.delta.type === "citations_delta" && event.delta.citation.type === "web_search_result_location") cited.push({ url: event.delta.citation.url, title: event.delta.citation.title });
      if (event.type === "content_block_delta" && event.delta.type === "text_delta" && event.delta.text) {
        if (opening === null) { emit(event.delta.text); continue; }
        opening += event.delta.text;
        if (opening.includes("\n") || opening.length >= OPENING_HOLD) flushOpening();
      }
    }
    flushOpening();
    final = await stream.finalMessage();
    } catch (error) {
      const status = (error as { status?: unknown } | null)?.status;
      // A student closing the reply aborts the stream: that is a cancellation, not a model failure.
      const cancelled = signal?.aborted === true;
      const timedOut = !cancelled && timer.signal.aborted;
      // A connection that drops mid-line keeps the words already written (the route then says the reply was cut off).
      // A held line that is only a placeholder token is still dropped by flushOpening.
      if (!cancelled) flushOpening();
      options.onRound?.({
        round, model, stopReason: null, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
        latencyMs: Date.now() - startedAt, error: !cancelled, ...(cancelled ? { cancelled: true } : {}),
        ...(!cancelled && typeof status === "number" ? { httpStatus: status } : {}),
      });
      if (timedOut && !lastRound) {
        // Out of time for tools: one last call answers with what it has (Continue picks up the rest). A paused search
        // can't be resumed with tools off, so it is dropped and the call answers from the student's last turn.
        stopped = "time";
        finalNext = true;
        if (messages[messages.length - 1].role === "assistant") messages.pop();
        pending = false;
        messages[messages.length - 1] = withNote(messages[messages.length - 1], LAST_ROUND_NOTE);
        continue;
      }
      if (timedOut && sentText) {
        send({ type: "text", text: HELPER_SITE_TIME_CUT_OFF });
        stopped = "time";
        return summary(false, round + 1);
      }
      // Cut off: the pages already cited still go out with the words already written.
      if (!cancelled) sendSources();
      throw error;
    } finally {
      clearTimeout(timeout);
    }
    const roundSearches = final.usage.server_tool_use?.web_search_requests ?? 0;
    searches += roundSearches;
    options.onRound?.({
      round, model: final.model, stopReason: final.stop_reason, inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens,
      cacheReadTokens: final.usage.cache_read_input_tokens ?? 0, cacheWriteTokens: final.usage.cache_creation_input_tokens ?? 0,
      latencyMs: Date.now() - startedAt, error: false, ...(roundSearches ? { webSearches: roundSearches } : {}),
    });
    console.info(JSON.stringify({
      event: "helper_usage", surface: "site", ...options.usage, round, model: final.model, stop: final.stop_reason,
      input_tokens: final.usage.input_tokens, output_tokens: final.usage.output_tokens,
      cache_read_tokens: final.usage.cache_read_input_tokens ?? 0, cache_write_tokens: final.usage.cache_creation_input_tokens ?? 0,
      ...(roundSearches ? { web_searches: roundSearches } : {}),
    }));
    if (final.stop_reason === "refusal") return summary(true, round + 1);
    const toolUses = final.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use");
    if (final.stop_reason === "max_tokens") {
      // A tool call cut off mid-input must never run.
      if (sentText) send({ type: "text", text: HELPER_SITE_CUT_OFF });
      return summary(!sentText, round + 1);
    }
    pending = pendingServerTool(final);
    // A long server-side search turn pauses: send it back exactly as it is (nothing added after it) and the model carries
    // on from there.
    if (final.stop_reason === "pause_turn" && !lastRound) {
      messages.push({ role: "assistant", content: final.content });
      continue;
    }
    if (final.stop_reason !== "tool_use" || !toolUses.length || lastRound) return summary(false, round + 1);
    messages.push({ role: "assistant", content: final.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const use of toolUses) {
      // Late in the message: the rest of the batch is skipped, and the next call answers with what it has.
      if (now() - began >= windDownMs) {
        stopped = "time";
        results.push({ type: "tool_result", tool_use_id: use.id, content: SKIPPED_TOOL_RESULT, is_error: true });
        continue;
      }
      send({ type: "step", label: siteToolStep(use.name, use.input, data) });
      const foundBefore = context.found?.size ?? 0;
      const input = use.input && typeof use.input === "object" && !Array.isArray(use.input) ? use.input as Record<string, unknown> : null;
      const fingerprint = toolFingerprint(use.name, use.input);
      const repeated = guard.before(fingerprint);
      toolCalls += 1;
      if (repeated) repeats += 1;
      const outcome = repeated
        ? { content: repeated, isError: true }
        : use.name === "build_practice_set" || use.name === "syllabus_code"
          ? input ? await (use.name === "build_practice_set" ? buildPracticeSetTool : syllabusCodeTool)(context, input) : { content: "Tool input must be an object.", isError: true }
          : runSiteTool(use.name, use.input, context);
      if (!repeated) guard.after(fingerprint, outcome.isError ? outcome.content.slice(0, 300) : null);
      // New links (a syllabus code's filter) can make an earlier failed call work, so it may be tried again.
      if ((context.found?.size ?? 0) > foundBefore) guard.forgetFailures();
      if (outcome.isError) toolErrors += 1;
      if ("navigation" in outcome && outcome.navigation) send({ type: "navigate", ...outcome.navigation });
      // Options are cards and buttons only: nothing opens by itself.
      if ("offers" in outcome) for (const offer of outcome.offers ?? []) send({ type: "navigate", ...offer, offer: true });
      if ("replies" in outcome && outcome.replies?.length) send({ type: "replies", options: outcome.replies });
      if ("artifact" in outcome && outcome.artifact) send({ type: "artifact", artifact: outcome.artifact });
      results.push({ type: "tool_result", tool_use_id: use.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
    }
    // Decide whether the next call is the last: the backstop, loop detection, or a long-running message. Pepper is told
    // before that call, which can't use tools: otherwise it may promise an action it can no longer take and stop there.
    const reason: HelperStopReason | null = round + 1 === maxRounds - 1 ? "rounds" : guard.stuck ?? (stopped === "time" || now() - began >= windDownMs ? "time" : null);
    if (reason) { stopped = reason; finalNext = true; }
    const note = finalNext ? LAST_ROUND_NOTE : round + 1 >= windDownRound - 1 ? WIND_DOWN_NOTE : null;
    // All results in one message, so parallel calls stay parallel.
    messages.push({ role: "user", content: [...results, ...(note ? [{ type: "text" as const, text: note }] : [])] });
  }
  return summary(false, maxRounds);
}


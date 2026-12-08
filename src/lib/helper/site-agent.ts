import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import type { HelperRoundStats } from "@/lib/helper/llm-analytics";
import { HELPER_SITE_MAX_ROUNDS } from "@/lib/helper/site-config";
import type { SiteHelperEvent } from "@/lib/helper/site-events";
import { PEPPER_SYSTEM_PROMPT } from "@/lib/helper/pepper-prompt";
import { PEPPER_SITE_KNOWLEDGE } from "@/lib/helper/site-knowledge";
import { buildPracticeSetTool, runSiteTool, siteToolStep, SITE_TOOLS, type SiteData, type ToolContext } from "@/lib/helper/site-tools";

/** Per model call: room for a full worked explanation or a marking breakdown. Only what is written is billed. */
const MAX_TOKENS = 8000;
export const HELPER_SITE_CUT_OFF = "\n\n_Sorry, that answer was cut off. Try again._";

export type Send = (event: SiteHelperEvent) => void;

/** Added after the tool results that come before the last model call, which runs with tools off. */
export const LAST_ROUND_NOTE = "[Operator note: no more tool calls are possible for this message. Write your reply to the student now: say what you opened or built, say plainly what you couldn't do yet, and offer to do the next part if they ask. Don't promise to open or build anything now.]";

/** Characters held back at the start of a round while checking its first line. */
const OPENING_HOLD = 48;
/** A first line that is only a code-style token, such as DRAFT_PLACEHOLDER: never meant for the student. */
const PLACEHOLDER_LINE = /^\s*[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\s*(?:\n+|$)/;

/** Drops a leading placeholder token line from a round's opening text. Exported for tests. */
export function withoutPlaceholderLine(text: string): string {
  return text.replace(PLACEHOLDER_LINE, "");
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
  /** Which banks the student's plan covers, for building practice sets; plus test hooks. */
  tools?: Pick<ToolContext, "canBuild" | "builderQuestions" | "seed">;
}): Promise<{ sentText: boolean; navigated: boolean; refused: boolean }> {
  const { api, model, data, send, signal } = options;
  const messages = [...options.messages];
  const context: ToolContext = { data, navigations: 0, ...options.tools };
  let sentText = false;
  for (let round = 0; round < HELPER_SITE_MAX_ROUNDS; round += 1) {
    const lastRound = round === HELPER_SITE_MAX_ROUNDS - 1;
    const startedAt = Date.now();
    let final: Anthropic.Beta.BetaMessage;
    let roundText = false;
    const emit = (text: string) => {
      if (!text) return;
      // Words from an earlier round stay on screen: start this round's on a new paragraph.
      if (!roundText && sentText) send({ type: "text", text: "\n\n" });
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
    try {
    const stream = api.stream({
      model,
      max_tokens: MAX_TOKENS,
      system: [{ type: "text", text: PEPPER_SYSTEM, cache_control: { type: "ephemeral" } }],
      // Also cache the conversation so far: each tool round re-sends it, and the next round reads it from cache.
      cache_control: { type: "ephemeral" },
      tools: SITE_TOOLS,
      // The last round must answer in words, so a looping model still ends with a reply.
      ...(lastRound ? { tool_choice: { type: "none" as const } } : {}),
      messages,
      // Sonnet 5.5 at medium effort (owner decision, 2026-11-25).
      output_config: { effort: "medium" },
      // Haiku has no server-side refusal fallback.
      ...(model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    }, { signal });
    for await (const event of stream) {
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
      // A connection that drops mid-line keeps the words already written (the route then says the reply was cut off).
      // A held line that is only a placeholder token is still dropped by flushOpening.
      if (!cancelled) flushOpening();
      options.onRound?.({
        round, model, stopReason: null, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
        latencyMs: Date.now() - startedAt, error: !cancelled, ...(cancelled ? { cancelled: true } : {}),
        ...(!cancelled && typeof status === "number" ? { httpStatus: status } : {}),
      });
      throw error;
    }
    options.onRound?.({
      round, model: final.model, stopReason: final.stop_reason, inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens,
      cacheReadTokens: final.usage.cache_read_input_tokens ?? 0, cacheWriteTokens: final.usage.cache_creation_input_tokens ?? 0,
      latencyMs: Date.now() - startedAt, error: false,
    });
    console.info(JSON.stringify({
      event: "helper_usage", surface: "site", ...options.usage, round, model: final.model, stop: final.stop_reason,
      input_tokens: final.usage.input_tokens, output_tokens: final.usage.output_tokens,
      cache_read_tokens: final.usage.cache_read_input_tokens ?? 0, cache_write_tokens: final.usage.cache_creation_input_tokens ?? 0,
    }));
    if (final.stop_reason === "refusal") return { sentText, navigated: context.navigations > 0, refused: true };
    const toolUses = final.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use");
    if (final.stop_reason === "max_tokens") {
      // A tool call cut off mid-input must never run.
      if (sentText) send({ type: "text", text: HELPER_SITE_CUT_OFF });
      return { sentText, navigated: context.navigations > 0, refused: !sentText };
    }
    if (final.stop_reason !== "tool_use" || !toolUses.length) return { sentText, navigated: context.navigations > 0, refused: false };
    messages.push({ role: "assistant", content: final.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const use of toolUses) {
      send({ type: "step", label: siteToolStep(use.name, use.input, data) });
      const input = use.input && typeof use.input === "object" && !Array.isArray(use.input) ? use.input as Record<string, unknown> : null;
      const outcome = use.name === "build_practice_set"
        ? input ? await buildPracticeSetTool(context, input) : { content: "Tool input must be an object.", isError: true }
        : runSiteTool(use.name, use.input, context);
      if (outcome.navigation) send({ type: "navigate", ...outcome.navigation });
      results.push({ type: "tool_result", tool_use_id: use.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
    }
    // All results in one message, so parallel calls stay parallel. Before the last call, which can't use tools, Pepper is
    // told so: otherwise it may promise an action it can no longer take ("I'll open it now") and stop there.
    messages.push({ role: "user", content: round + 1 === HELPER_SITE_MAX_ROUNDS - 1 ? [...results, { type: "text", text: LAST_ROUND_NOTE }] : results });
  }
  return { sentText, navigated: context.navigations > 0, refused: false };
}


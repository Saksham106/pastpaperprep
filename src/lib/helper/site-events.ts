// Browser-safe: the site helper's stream, one JSON event per line, and the browser's reader for it.
import { parseArtifact, type HelperArtifact } from "@/lib/helper/artifacts";
import { HelperRequestError } from "@/lib/helper/client";
import { collectSources, type HelperSource } from "@/lib/helper/web-search";
import type { HelperMode } from "@/lib/helper/config";
import { parseHelperCredits, parseHelperGuest, type HelperCredits, type HelperGuestAllowance } from "@/lib/helper/credits";
import type { HelperTurn } from "@/lib/helper/request";
import { safeHelperPath } from "@/lib/helper/site-paths";
import { isGrade, type QuestionResult } from "@/lib/practice-results";

/** offer: a page to choose from, shown as a card but not opened for the student. */
export type SiteNavigationEvent = { type: "navigate"; kind: "bank" | "page" | "build"; path: string; label: string; bank?: string; offer?: boolean };
/** A question the rules attached to the site chat (named by the student, or the one on their screen). */
export type SiteAttachEvent = { type: "attach"; question: { bank: string; questionId: string; label: string; freePreview: boolean } };
/** A question to pick when the student said "this question" and several are on their screen. */
export type PepperChoice = { bank: string; questionId: string; label: string };
/** Most cards and quick replies shown under one reply. */
export const HELPER_MAX_CHOICES = 5;
export const HELPER_MAX_REPLIES = 8;
const QUESTION_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;

export type SiteHelperEvent =
  | { type: "text"; text: string }
  | SiteAttachEvent
  /** What Pepper is doing right now, shown while it works. */
  | { type: "step"; label: string }
  | SiteNavigationEvent
  /** credits is absent when the rules answered without AI, so nothing was spent; guest is a signed-out visitor's allowance. */
  /** more: the reply was wound down before the job was done; the chat offers Continue. */
  | { type: "done"; credits?: HelperCredits; cost?: number; rules?: boolean; guest?: HelperGuestAllowance; more?: boolean; ticket?: string }
  /** A marking reply saved as a practice result (signed-in, full mark scheme, total matching the question). */
  | { type: "score"; bank: string; questionId: string; result: QuestionResult }
  | { type: "error"; message: string; status: number }
  /** Questions to pick from, shown as cards; tapping one attaches it. */
  | { type: "choices"; options: PepperChoice[] }
  /** Short answers to Pepper's question, shown as buttons that send them. */
  | { type: "replies"; options: string[] }
  /** A visual shown under the reply, drawn in a sandboxed frame. */
  | { type: "artifact"; artifact: HelperArtifact }
  /** Web pages the reply cited, shown as links under it (other revision sites are never among them). */
  | { type: "sources"; sources: HelperSource[] };

/** One line of the stream, or null for anything malformed or unsafe (a navigation to a path we don't allow). */
export function parseSiteEvent(line: string): SiteHelperEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const event = value as Record<string, unknown>;
  switch (event.type) {
    case "text":
      return typeof event.text === "string" ? { type: "text", text: event.text } : null;
    case "step":
      return typeof event.label === "string" && event.label.trim() ? { type: "step", label: event.label.trim().slice(0, 80) } : null;
    case "navigate": {
      const path = safeHelperPath(event.path);
      if (!path || (event.kind !== "bank" && event.kind !== "page" && event.kind !== "build")) return null;
      const label = typeof event.label === "string" && event.label.trim() ? event.label.trim().slice(0, 80) : "Page";
      return { type: "navigate", kind: event.kind, path, label, ...(typeof event.bank === "string" ? { bank: event.bank } : {}), ...(event.offer === true ? { offer: true } : {}) };
    }
    case "attach": {
      const question = event.question as Record<string, unknown> | null;
      const id = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
      if (!question || typeof question !== "object" || typeof question.bank !== "string" || !id.test(question.bank) || typeof question.questionId !== "string" || !id.test(question.questionId)) return null;
      const label = typeof question.label === "string" && question.label.trim() ? question.label.trim().slice(0, 120) : "This question";
      return { type: "attach", question: { bank: question.bank, questionId: question.questionId, label, freePreview: question.freePreview === true } };
    }
    case "done":
      return {
        type: "done",
        ...(parseHelperCredits(event.credits) ? { credits: parseHelperCredits(event.credits)! } : {}),
        ...(typeof event.cost === "number" ? { cost: event.cost } : {}),
        ...(event.rules === true ? { rules: true } : {}),
        ...(parseHelperGuest(event.guest) ? { guest: parseHelperGuest(event.guest)! } : {}),
        ...(event.more === true ? { more: true } : {}),
        // Sent back with Continue; only the server can read it.
        ...(event.more === true && typeof event.ticket === "string" && event.ticket.length <= 120 ? { ticket: event.ticket } : {}),
      };
    case "score": {
      const result = event.result as Record<string, unknown> | null;
      if (typeof event.bank !== "string" || typeof event.questionId !== "string" || !result || typeof result !== "object" || !isGrade(result.grade)) return null;
      const earned = Number(result.earned);
      const available = Number(result.available);
      if (!Number.isFinite(earned) || !Number.isFinite(available) || available <= 0) return null;
      return { type: "score", bank: event.bank, questionId: event.questionId, result: { grade: result.grade, source: "pepper", earned, available } };
    }
    case "choices": {
      const options = (Array.isArray(event.options) ? event.options : []).flatMap((option): PepperChoice[] => {
        const value = option as Record<string, unknown> | null;
        if (!value || typeof value !== "object" || typeof value.bank !== "string" || !QUESTION_ID.test(value.bank) || typeof value.questionId !== "string" || !QUESTION_ID.test(value.questionId)) return [];
        const label = typeof value.label === "string" && value.label.trim() ? value.label.trim().slice(0, 120) : "Question";
        return [{ bank: value.bank, questionId: value.questionId, label }];
      }).slice(0, HELPER_MAX_CHOICES);
      return options.length ? { type: "choices", options } : null;
    }
    case "replies": {
      const options = [...new Set((Array.isArray(event.options) ? event.options : []).filter((option): option is string => typeof option === "string").map((option) => option.trim()).filter((option) => option && option.length <= 60))].slice(0, HELPER_MAX_REPLIES);
      return options.length ? { type: "replies", options } : null;
    }
    case "artifact": {
      const artifact = parseArtifact(event.artifact);
      return artifact ? { type: "artifact", artifact } : null;
    }
    case "sources": {
      const sources = collectSources(Array.isArray(event.sources) ? event.sources : []);
      return sources.length ? { type: "sources", sources } : null;
    }
    case "error":
      return typeof event.message === "string" ? { type: "error", message: event.message, status: typeof event.status === "number" ? event.status : 0 } : null;
    default:
      return null;
  }
}

/** Sends one message and hands each event to onEvent as it arrives. Throws HelperRequestError for HTTP errors. */
/** Shown under a reply whose stream stopped before the server finished it. */
export const HELPER_STREAM_CUT_OFF = "The reply was cut off. Send it again to retry.";

/** Thrown when the stream ends without a `done` or `error` event: a dropped connection, not a finished reply. */
export class HelperStreamCutOff extends HelperRequestError {
  constructor() {
    super(HELPER_STREAM_CUT_OFF, 0);
  }
}

export async function streamPepper(
  input: { messages: HelperTurn[]; page: string; question?: { bank: string; questionId: string }; named?: boolean; mode?: HelperMode; image?: string; chat?: string; recent?: { bank: string; questionId: string }; visible?: string[]; analyticsId?: string; continueTicket?: string },
  onEvent: (event: SiteHelperEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/helper", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok || !response.body) {
    let message = "The helper couldn't answer. Try again.";
    let credits: HelperCredits | null = null;
    let signIn = false;
    try {
      const body = await response.json() as { error?: unknown; credits?: unknown; signIn?: unknown };
      if (typeof body.error === "string") message = body.error;
      credits = parseHelperCredits(body.credits);
      signIn = body.signIn === true;
    } catch {
      // Keep the generic message.
    }
    throw new HelperRequestError(message, response.status, credits, signIn);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // Every reply the server finishes ends with `done` or `error`; a stream that just stops was cut off on the way.
  let ended = false;
  const flush = (final: boolean) => {
    const lines = buffer.split("\n");
    buffer = final ? "" : lines.pop() ?? "";
    for (const line of lines) {
      const event = line.trim() ? parseSiteEvent(line) : null;
      if (!event) continue;
      if (event.type === "done" || event.type === "error") ended = true;
      onEvent(event);
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    flush(false);
  }
  buffer += decoder.decode();
  flush(true);
  if (!ended && !signal?.aborted) throw new HelperStreamCutOff();
}

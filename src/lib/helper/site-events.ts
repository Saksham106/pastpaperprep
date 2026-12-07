// Browser-safe: the site helper's stream, one JSON event per line, and the browser's reader for it.
import { HelperRequestError } from "@/lib/helper/client";
import type { HelperMode } from "@/lib/helper/config";
import { parseHelperCredits, parseHelperGuest, type HelperCredits, type HelperGuestAllowance } from "@/lib/helper/credits";
import type { HelperTurn } from "@/lib/helper/request";
import { safeHelperPath } from "@/lib/helper/site-paths";
import { isGrade, type QuestionResult } from "@/lib/practice-results";

/** offer: a page to choose from, shown as a card but not opened for the student. */
export type SiteNavigationEvent = { type: "navigate"; kind: "bank" | "page" | "build"; path: string; label: string; bank?: string; offer?: boolean };
/** A question the rules attached to the site chat (named by the student, or the one on their screen). */
export type SiteAttachEvent = { type: "attach"; question: { bank: string; questionId: string; label: string; freePreview: boolean } };
export type SiteHelperEvent =
  | { type: "text"; text: string }
  | SiteAttachEvent
  /** What Pepper is doing right now, shown while it works. */
  | { type: "step"; label: string }
  | SiteNavigationEvent
  /** credits is absent when the rules answered without AI, so nothing was spent; guest is a signed-out visitor's allowance. */
  | { type: "done"; credits?: HelperCredits; cost?: number; rules?: boolean; guest?: HelperGuestAllowance }
  /** A marking reply saved as a practice result (signed-in, full mark scheme, total matching the question). */
  | { type: "score"; bank: string; questionId: string; result: QuestionResult }
  | { type: "error"; message: string; status: number };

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
      };
    case "score": {
      const result = event.result as Record<string, unknown> | null;
      if (typeof event.bank !== "string" || typeof event.questionId !== "string" || !result || typeof result !== "object" || !isGrade(result.grade)) return null;
      const earned = Number(result.earned);
      const available = Number(result.available);
      if (!Number.isFinite(earned) || !Number.isFinite(available) || available <= 0) return null;
      return { type: "score", bank: event.bank, questionId: event.questionId, result: { grade: result.grade, source: "pepper", earned, available } };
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
  input: { messages: HelperTurn[]; page: string; question?: { bank: string; questionId: string }; named?: boolean; mode?: HelperMode; image?: string; chat?: string; recent?: { bank: string; questionId: string }; analyticsId?: string },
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

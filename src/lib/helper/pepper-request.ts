import {
  HELPER_MAX_IMAGE_CHARS, HELPER_MAX_RAW_TURN_TEXT, HELPER_MAX_TEXT, HELPER_MAX_TURNS, HELPER_MODES, historyText, type HelperMode,
} from "@/lib/helper/config";
import type { HelperImage, HelperTurn } from "@/lib/helper/request";
import { GUEST_ANALYTICS_ID } from "@/lib/analytics-consent";
import { cleanFileName, HELPER_MAX_FILES, HELPER_MAX_FILES_CHARS, HELPER_MAX_PDF_PAGES, roughPdfPages, type HelperFile } from "@/lib/helper/files";

/** One message to Pepper, from any surface. A question is attached when Pepper was opened from that question. */
export type PepperRequest = {
  /** Earlier turns then the new student message, oldest first; the last one is always the student's. */
  messages: HelperTurn[];
  /** The path plus chosen study filters (helperPageContext), so "this bank" makes sense. */
  page: string;
  question?: { bank: string; questionId: string };
  mode: HelperMode;
  /** A photo of the student's working on the attached question (Ask Pepper's marking). */
  image?: HelperImage;
  /** Photos and PDFs attached with the + button, drag and drop or paste, in any chat. Never with `image`. */
  files?: HelperFile[];
  /** A random id for this chat (one per thread until Clear chat): groups its messages into one PostHog session. */
  chat?: string;
  /**
   * The question the student last worked on (revealed, explained or asked about) on this bank page, sent by the site
   * chat so "this question" or "question 3" means the one on their screen. A hint only: the server looks it up itself.
   */
  recent?: { bank: string; questionId: string };
  /**
   * Questions on the student's screen on a bank page, top first (a hint, like recent): when they say "this question"
   * with nothing open, one on screen is attached and several are offered as cards.
   */
  visible?: string[];
  /** The attached question came from the site chat's rules, not an Ask Pepper button: naming another one replaces it. */
  named?: boolean;
  /** A signed-out visitor's anonymous PostHog id, so their chat joins their page views. Ignored for accounts. */
  analyticsId?: string;
  /** With Continue: the ticket the wound-down reply came with, so the pair costs one message (the server checks it). */
  continueTicket?: string;
};

const PAGE = /^\/[A-Za-z0-9\-._~%/?&=+]{0,599}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
/** A browser-made UUID, nothing else: anything malformed is dropped, never a 400. */
export const CHAT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
const FILE_URL = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/;

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Validates the browser's request body. Returns null for anything malformed; the route answers 400. */
export function parsePepperRequest(body: unknown): PepperRequest | null {
  if (!isRecord(body)) return null;
  const { messages, page, question, mode = "chat", image, files, chat, recent, visible, named, analyticsId, continueTicket } = body;
  if (typeof page !== "string" || !PAGE.test(page)) return null;
  if (typeof mode !== "string" || !(HELPER_MODES as readonly string[]).includes(mode)) return null;

  let attached: PepperRequest["question"];
  if (question !== undefined && question !== null) {
    if (!isRecord(question) || typeof question.bank !== "string" || !ID.test(question.bank) || typeof question.questionId !== "string" || !ID.test(question.questionId)) return null;
    attached = { bank: question.bank, questionId: question.questionId };
  }
  // Hints, explanations and marking are about one question: they need it attached.
  if (mode !== "chat" && !attached) return null;

  if (!Array.isArray(messages) || messages.length < 1 || messages.length > HELPER_MAX_TURNS + 1) return null;
  const turns: HelperTurn[] = [];
  const last = messages.length - 1;
  for (const [index, message] of messages.entries()) {
    if (!isRecord(message) || (message.role !== "user" && message.role !== "assistant")) return null;
    if (typeof message.text !== "string" || message.text.length > HELPER_MAX_RAW_TURN_TEXT) return null;
    const text = message.text.trim();
    if (index === last) {
      // The new message is the student's own text, capped like the input box.
      if (text.length > HELPER_MAX_TEXT) return null;
      turns.push({ role: message.role, text });
      continue;
    }
    // Earlier turns are history: shortened rather than rejected, so a long reply never breaks the thread.
    if (!text) continue;
    turns.push({ role: message.role, text: historyText(text) });
  }
  if (turns[turns.length - 1].role !== "user") return null;
  while (turns.length && turns[0].role !== "user") turns.shift();

  let parsedImage: HelperImage | undefined;
  if (image !== undefined && image !== null) {
    // A photo is marked against a mark scheme, so it needs a question attached.
    if (!attached || typeof image !== "string" || image.length > HELPER_MAX_IMAGE_CHARS) return null;
    const match = DATA_URL.exec(image);
    if (!match) return null;
    parsedImage = { mediaType: match[1] as HelperImage["mediaType"], data: match[2] };
  }
  let parsedFiles: HelperFile[] | undefined;
  if (files !== undefined && files !== null) {
    parsedFiles = parseFiles(files) ?? undefined;
    // Malformed, too many, too big, or alongside a marking photo: refused, never trimmed silently.
    if (!parsedFiles || parsedImage) return null;
  }
  const latest = turns[turns.length - 1].text;
  if (!parsedImage && !parsedFiles && !latest) return null;
  if (mode === "mark" && !parsedImage && !latest) return null;
  return {
    messages: turns, page, mode: mode as HelperMode,
    ...(attached ? { question: attached } : {}),
    ...(parsedImage ? { image: parsedImage } : {}),
    ...(parsedFiles ? { files: parsedFiles } : {}),
    ...(typeof chat === "string" && CHAT_ID.test(chat) ? { chat } : {}),
    ...(attached && named === true ? { named: true } : {}),
    ...(typeof analyticsId === "string" && GUEST_ANALYTICS_ID.test(analyticsId) ? { analyticsId } : {}),
    ...(typeof continueTicket === "string" && continueTicket.length <= 120 && /^[A-Za-z0-9_.-]+$/.test(continueTicket) ? { continueTicket } : {}),
    // A hint, so anything malformed is dropped rather than refused.
    ...(!attached && isRecord(recent) && typeof recent.bank === "string" && ID.test(recent.bank) && typeof recent.questionId === "string" && ID.test(recent.questionId)
      ? { recent: { bank: recent.bank, questionId: recent.questionId } } : {}),
    ...(!attached && Array.isArray(visible) && visible.length ? onScreen(visible) : {}),
  };
}

/** Most on-screen questions the browser sends. */
export const HELPER_MAX_VISIBLE = 8;
function onScreen(ids: unknown[]): { visible?: string[] } {
  const valid = [...new Set(ids.filter((id): id is string => typeof id === "string" && ID.test(id)))].slice(0, HELPER_MAX_VISIBLE);
  return valid.length ? { visible: valid } : {};
}

/** The + button's files: 1 to HELPER_MAX_FILES photos or PDFs as data URLs, within the size and page limits. */
function parseFiles(value: unknown): HelperFile[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > HELPER_MAX_FILES) return null;
  let chars = 0;
  let pages = 0;
  const parsed: HelperFile[] = [];
  for (const file of value) {
    if (!isRecord(file) || typeof file.dataUrl !== "string") return null;
    chars += file.dataUrl.length;
    if (chars > HELPER_MAX_FILES_CHARS) return null;
    const match = FILE_URL.exec(file.dataUrl);
    if (!match) return null;
    if (match[1] === "application/pdf") {
      const bytes = Buffer.from(match[2], "base64");
      if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return null;
      pages += roughPdfPages(bytes);
      if (pages > HELPER_MAX_PDF_PAGES) return null;
      parsed.push({ kind: "pdf", name: cleanFileName(file.name, "pdf"), mediaType: "application/pdf", data: match[2] });
    } else {
      parsed.push({ kind: "image", name: cleanFileName(file.name, "image"), mediaType: match[1] as HelperImage["mediaType"], data: match[2] });
    }
  }
  return parsed;
}

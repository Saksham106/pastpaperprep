// Pepper's conversations for this browser tab: in memory, and in the tab's session storage under the signed-in
// account's id, so a reload or moving between pages keeps them; closing the tab or window ends them (safer on shared
// school computers). Each thread is the site chat or one question's chat. Another account never sees them: signing
// out or switching account deletes them, and so does Clear chat. Photos are never stored (a turn only remembers that
// one was sent), which keeps well under storage limits.
//
// Each chat also carries a random id, sent with every message so PostHog groups the chat into one session. It lives on
// the thread itself, so it is restored, evicted and cleared with the chat, and says nothing about the person.
import type { HelperArtifact } from "@/lib/helper/artifacts";
import type { PepperQuestion } from "@/lib/helper/site-config";
import type { HelperSource } from "@/lib/helper/web-search";
import type { PepperChoice, SiteNavigationEvent } from "@/lib/helper/site-events";

export type SiteOpened = Pick<SiteNavigationEvent, "path" | "label"> & { kind?: SiteNavigationEvent["kind"]; offer?: boolean };
/** `photo` is the student's photo (a data URL) in this tab, or PHOTO_SENT once reloaded from storage. */
/** attached: on a site-chat reply, the question the rules attached (named, or on screen); it stays for follow-ups. */
/**
 * more: the reply was wound down before the job was done, so the chat offers Continue (ticket: sent with it, so it's free). choices: questions to pick from
 * (cards); replies: short answers to tap. All three only show under the latest reply.
 */
export type SiteTurn = { role: "user" | "assistant"; text: string; opened?: SiteOpened[]; photo?: string; attached?: PepperQuestion; files?: SiteFile[]; artifacts?: HelperArtifact[]; sources?: HelperSource[]; more?: boolean; ticket?: string; choices?: PepperChoice[]; replies?: string[] };

/** sources: web pages a reply cited (kept: they're small). */
/** artifacts: visuals under a reply. Only their kind and title are stored (content ""), so a reload shows a placeholder. */
/** A photo that was sent but isn't kept: shown as a label, and resent as the photo note. */
export const PHOTO_SENT = "sent";

/** A file the student sent with a message: its kind and name, plus a photo's preview in this tab only. */
export type SiteFile = { kind: "image" | "pdf"; name: string; preview?: string };

/** The site-wide chat, or one question's chat. */
export const siteThread = "site";
export const questionThread = (bank: string, questionId: string) => `q:${bank}:${questionId}`;

const PREFIX = "ppp:pepper:v1:";
/** Chats kept per account (the oldest goes first), and turns kept per chat. */
const MAX_THREADS = 8;
const MAX_TURNS = 40;

type Thread = { turns: SiteTurn[]; chat?: string };
type Threads = Map<string, Thread>;
let memory: { userId: string; threads: Threads } | null = null;

const storageKey = (userId: string) => `${PREFIX}${userId}`;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

const isTurn = (value: unknown): value is SiteTurn => {
  const turn = value as SiteTurn | null;
  return Boolean(turn) && (turn!.role === "user" || turn!.role === "assistant") && typeof turn!.text === "string";
};

function load(userId: string): Threads {
  const threads: Threads = new Map();
  try {
    const raw = storage()?.getItem(storageKey(userId));
    const parsed = raw ? JSON.parse(raw) as { threads?: Array<[string, unknown[], unknown?]> } : null;
    for (const [thread, turns, chat] of parsed?.threads ?? []) {
      if (typeof thread !== "string" || !Array.isArray(turns)) continue;
      threads.set(thread, { turns: turns.filter(isTurn), ...(typeof chat === "string" && CHAT_ID.test(chat) ? { chat } : {}) });
    }
  } catch {
    // Unreadable or old data: start fresh.
  }
  return threads;
}

let pendingSave: ReturnType<typeof setTimeout> | null = null;

/** Writes at most a few times a second: a streaming reply updates the chat on every word. */
function save(userId: string, threads: Threads): void {
  if (pendingSave) clearTimeout(pendingSave);
  pendingSave = setTimeout(() => { pendingSave = null; write(userId, threads); }, 250);
}

function write(userId: string, threads: Threads): void {
  const store = storage();
  if (!store) return;
  // Text only: photos stay in this tab.
  const plain = [...threads].map(([thread, { turns, chat }]) => [
    thread,
    turns.slice(-MAX_TURNS).map((turn) => ({
      ...turn,
      ...(turn.photo ? { photo: PHOTO_SENT } : {}),
      ...(turn.files ? { files: turn.files.map(({ kind, name }) => ({ kind, name })) } : {}),
      // A visual can be tens of kilobytes: only its title is kept.
      ...(turn.artifacts ? { artifacts: turn.artifacts.map(({ kind, title }) => ({ kind, title, content: "" })) } : {}),
    })),
    ...(chat ? [chat] : []),
  ]);
  try {
    if (plain.length) store.setItem(storageKey(userId), JSON.stringify({ threads: plain }));
    else store.removeItem(storageKey(userId));
  } catch {
    // Full or blocked storage: the chat still works in this tab.
  }
}

/** Deletes every stored chat on this device except the given account's (all of them when it is null). */
function removeOthers(userId: string | null): void {
  const store = storage();
  if (!store) return;
  try {
    const keys = Array.from({ length: store.length }, (_, index) => store.key(index)).filter((key): key is string => Boolean(key?.startsWith(PREFIX)));
    for (const key of keys) if (key !== (userId ? storageKey(userId) : "")) store.removeItem(key);
  } catch {
    // Nothing to clean.
  }
}

function threadsFor(userId: string): Threads {
  if (!memory || memory.userId !== userId) {
    // A different account on this device: its chats never sit beside another account's.
    removeOthers(userId);
    memory = { userId, threads: load(userId) };
  }
  return memory.threads;
}

/** This account's conversation in a thread (empty when there is none). */
export function recallSiteChat(userId: string, thread: string = siteThread): SiteTurn[] {
  return threadsFor(userId).get(thread)?.turns ?? [];
}

export function rememberSiteChat(userId: string, turns: SiteTurn[], thread: string = siteThread): void {
  const threads = threadsFor(userId);
  const chat = threads.get(thread)?.chat;
  threads.delete(thread);
  // A cleared chat loses its id with its turns; an evicted one takes it along.
  if (turns.length) threads.set(thread, { turns, ...(chat ? { chat } : {}) });
  while (threads.size > MAX_THREADS) threads.delete(threads.keys().next().value!);
  // Clearing a chat is written at once, so a reload straight after never brings it back.
  if (turns.length) save(userId, threads); else { if (pendingSave) clearTimeout(pendingSave); pendingSave = null; write(userId, threads); }
}

/** Signed out: forget every chat in memory and on this device. */
export function forgetSiteChat(): void {
  if (pendingSave) clearTimeout(pendingSave);
  pendingSave = null;
  memory = null;
  removeOthers(null);
}

// A signed-out visitor's chats (the site chat and one per question): this page load only (never stored), so they
// survive closing and reopening the panel but not a reload. Cleared when someone signs in.
const guestThreads = new Map<string, { turns: SiteTurn[]; chat: string | null }>();
function guestThread(thread: string) {
  let entry = guestThreads.get(thread);
  if (!entry) {
    entry = { turns: [], chat: null };
    guestThreads.set(thread, entry);
    while (guestThreads.size > MAX_THREADS) guestThreads.delete(guestThreads.keys().next().value!);
  }
  return entry;
}
export const recallGuestChat = (thread: string = siteThread): SiteTurn[] => guestThreads.get(thread)?.turns ?? [];
export function rememberGuestChat(turns: SiteTurn[], thread: string = siteThread): void {
  const entry = guestThread(thread);
  entry.turns = turns.slice(-MAX_TURNS);
  if (!turns.length) entry.chat = null;
}
export function forgetGuestChat(): void { guestThreads.clear(); }

const CHAT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function newChatId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The id of this chat, made on its first message and kept on the thread with its turns. */
export function chatSessionId(userId: string | null, thread: string = siteThread): string {
  if (!userId) {
    const entry = guestThread(thread);
    return (entry.chat ??= newChatId());
  }
  const threads = threadsFor(userId);
  const existing = threads.get(thread);
  if (existing?.chat) return existing.chat;
  const chat = newChatId();
  // The first message's turns may not be remembered yet: hold the id on an empty thread until they are.
  if (existing) existing.chat = chat;
  else {
    threads.set(thread, { turns: [], chat });
    while (threads.size > MAX_THREADS) threads.delete(threads.keys().next().value!);
  }
  save(userId, threads);
  return chat;
}

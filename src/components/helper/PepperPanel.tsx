"use client";

import { ArrowRight, ArrowSquareOut, ArrowsInSimple, ArrowsOutSimple, ArrowUp, Camera, Check, DeviceMobile, FilePdf, FileText, Gift, Image as ImageIcon, Lightbulb, ListChecks, MagnifyingGlass, NotePencil, Path, PencilSimpleLine, Plus, Question, Tag, X, type Icon as PhosphorIcon } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type SetStateAction } from "react";
import { courseToneForBank } from "@/components/CourseIcon";
import { ArtifactFrame, ArtifactGone } from "@/components/helper/ArtifactFrame";
import { HelperFace } from "@/components/helper/HelperFace";
import { HelperSources } from "@/components/helper/HelperSources";
import { HelperMessage } from "@/components/helper/HelperMessage";
import { creditsLeft, OutOfCredits } from "@/components/helper/PepperCredits";
import type { PepperLayout } from "@/components/helper/usePepperLayout";
import { chatSessionId, forgetGuestChat, forgetSiteChat, PHOTO_SENT, recallGuestChat, rememberGuestChat, questionThread, recallSiteChat, rememberSiteChat, siteThread, type SiteOpened, type SiteTurn } from "@/components/helper/site-chat-memory";
import { getCatalogBank } from "@/lib/catalog";
import { HELPER_MAX_ARTIFACTS, helperArtifactsNote, type HelperArtifact } from "@/lib/helper/artifacts";
import { addPendingFiles, HelperRequestError, photoToDataUrl, type PendingFile } from "@/lib/helper/client";
import { HELPER_MAX_FILES, helperFilesNote } from "@/lib/helper/files";
import { HELPER_CREDIT_COST, HELPER_FREE_WEEKLY_MESSAGES, helperCreditCost, type HelperCredits } from "@/lib/helper/credits";
import { loadHelperCredits } from "@/lib/helper/credits-client";
import { HELPER_CHIP_PROMPTS, HELPER_CHIPS, HELPER_GUIDE_PROMPT, HELPER_MAX_TEXT, HELPER_MAX_TURNS, HELPER_NAME, HELPER_PHOTO_NOTE, helperPhonePath, type HelperChip, type HelperMode } from "@/lib/helper/config";
import { parseMarkLine } from "@/lib/helper/marking";
import { HELPER_OPENED_NOTE } from "@/lib/helper/pepper-prompt";
import { recentQuestionFor, visibleQuestionIds } from "@/lib/helper/recent-question";
import { BANK_OPEN_EVENT, HELPER_CONTINUE_TEXT, HELPER_GUEST_STARTERS, HELPER_SITE_STARTERS, type BankOpenDetail, type PepperAsk } from "@/lib/helper/site-config";
import { HELPER_STREAM_CUT_OFF, streamPepper } from "@/lib/helper/site-events";
import { helperPageContext, helperPageKind } from "@/lib/helper/site-paths";
import { helperSourcesNote, type HelperSource } from "@/lib/helper/web-search";
import { browserGuestAnalyticsId, trackProductEvent } from "@/lib/product-analytics";
import { createClient } from "@/lib/supabase/browser";
import styles from "./helper.module.css";
import { RESULT_SAVED_EVENT, type ResultSavedDetail } from "@/lib/practice-results";

// One Pepper on every surface. Opened from a question, it has that question (and its mark scheme) attached and offers
// hints, explanations and marking; opened from the floating button, it has none. Either way it can find, open and build.

export type { PepperQuestion } from "@/lib/helper/site-config";
import type { PepperQuestion } from "@/lib/helper/site-config";

/** One icon per starter row, by its id (question rows, then site and guest rows). */
const ROW_ICONS: Readonly<Record<string, PhosphorIcon>> = {
  guide: Path, hint: Lightbulb, explain: PencilSimpleLine, mark: Camera,
  set: ListChecks, find: MagnifyingGlass, check: Camera, free: Gift, price: Tag, paper: FileText,
};

/** A starter row: the same look whether Pepper opened on a question or from the corner button. */
function StartRow({ id, label, hint, disabled, onClick }: { id: string; label: string; hint: string; disabled?: boolean; onClick: () => void }) {
  const Icon = ROW_ICONS[id] ?? Lightbulb;
  return (
    <button type="button" className={styles.tile} disabled={disabled} onClick={onClick}>
      <span className={styles.tileIcon}><Icon weight="fill" aria-hidden="true" /></span>
      <span><b>{label}</b><span>{hint}</span></span>
    </button>
  );
}

const toneFor = (bank: string) => {
  const catalog = getCatalogBank(bank as never);
  return catalog ? courseToneForBank(catalog) : "math";
};

/** What earlier turns send back: their words, the pages they opened, and a note where a photo was. */
function historyText(turn: SiteTurn): string {
  // Offered pages weren't opened: the reply's own words already name them.
  const notes = (turn.opened ?? []).filter((o) => !o.offer).map((o) => HELPER_OPENED_NOTE(o.label, o.path));
  return [turn.text, turn.photo ? HELPER_PHOTO_NOTE : "", turn.files?.length ? helperFilesNote(turn.files) : "", turn.artifacts?.length ? helperArtifactsNote(turn.artifacts) : "", turn.sources?.length ? helperSourcesNote(turn.sources) : "", ...notes].filter(Boolean).join("\n");
}

const ATTACHED_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
/** The question the site chat's rules attached most recently (it stays for follow-ups), or null. */
export function attachedQuestion(turns: readonly SiteTurn[]): PepperQuestion | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const attached = turns[index].attached;
    if (!attached) continue;
    // Read back from storage, so checked like any other input.
    if (typeof attached.bank !== "string" || !ATTACHED_ID.test(attached.bank) || typeof attached.questionId !== "string" || !ATTACHED_ID.test(attached.questionId)) return null;
    return { bank: attached.bank, questionId: attached.questionId, label: typeof attached.label === "string" ? attached.label.slice(0, 120) : "This question", freePreview: attached.freePreview === true };
  }
  return null;
}

/** Opens `path` in place when it's another view of the bank page the student is on; false when it isn't handled. */
function openInBank(path: string): boolean {
  const url = new URL(path, window.location.origin);
  const match = /^\/banks\/([a-z0-9-]+)$/.exec(url.pathname);
  if (!match || url.pathname !== window.location.pathname) return false;
  const detail: BankOpenDetail = { bank: match[1], search: url.search };
  window.dispatchEvent(new CustomEvent<BankOpenDetail>(BANK_OPEN_EVENT, { detail }));
  return detail.handled === true;
}

/** Finished steps with a tick, then the current one shimmering. Shown only until the reply starts. */
function Working({ steps, opened, idle }: { steps: string[]; opened: boolean; idle: string }) {
  // Once a page has opened every step is done; until then the latest is still running.
  const done = opened ? steps : steps.slice(0, -1);
  const current = opened ? "Almost done" : steps.at(-1) ?? idle;
  return <div className={styles.working}>
    {done.length > 0 && <ol className={styles.steps} aria-label="Done so far">
      {done.map((step, index) => <li key={index}><Check weight="bold" aria-hidden="true" />{step}</li>)}
    </ol>}
    <p className={styles.thinking}><HelperFace thinking size={26} /><span key={current} className={styles.shimmer}>{current}</span></p>
  </div>;
}

/** "loading" until the session is read; after that, the signed-in account's id or null. */
type Identity = { status: "loading" } | { status: "signed-out" } | { status: "user"; id: string };

export type PepperPanelProps = {
  question?: PepperQuestion;
  /** "sheet" slides in over the page; "page" fills the phone page opened from a question's QR code. */
  variant?: "sheet" | "page";
  onClose?: () => void;
  /** After a reply opened a page (the floating button steps aside on phones). */
  onNavigated?: () => void;
  /** The sheet is sliding out: the run is already cancelled and the sheet is inert; only the visuals linger. */
  closing?: boolean;
  onExited?: () => void;
  /** Where the sheet sits (docked side panel, overlay, phone bottom sheet); the "page" variant ignores it. */
  layout?: PepperLayout;
  /** Full screen on desktop, full height on phones. */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** Full screen from a question: that question's card, shown beside the chat (a copy taken when expanding). */
  beside?: HTMLElement | null;
  /** Sent once as the student's message when it arrives (site chat only). */
  ask?: PepperAsk | null;
};

export function PepperPanel({ question, variant = "sheet", onClose, onNavigated, closing = false, onExited, layout = "overlay", expanded = false, onExpandedChange, beside = null, ask = null }: PepperPanelProps) {
  const thread = question ? questionThread(question.bank, question.questionId) : siteThread;
  const analytics = question ? { surface: "question", bank: question.bank, freePreview: question.freePreview } : { surface: "site" };
  const [identity, setIdentity] = useState<Identity>({ status: "loading" });
  const [turns, setTurnState] = useState<SiteTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  // Photos and PDFs waiting to go with the next message (the + button, drag and drop, paste).
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credits, setCredits] = useState<HelperCredits | null>(null);
  // Signed-out visitors: whether they have to sign in to go on.
  const [guestStop, setGuestStop] = useState<"limit" | "unavailable" | null>(null);
  // A signed-out visitor tried to send a photo: marking a photo comes with a free account.
  const [photoGate, setPhotoGate] = useState(false);
  const [qr, setQr] = useState<{ open: boolean; src?: string }>({ open: false });
  // Bumped when a reply lands, so the face gives a small hop.
  const [hop, setHop] = useState(0);
  // The reply (by turn index) that just earned full marks on a marking request; only it celebrates.
  const [celebrate, setCelebrate] = useState<number | null>(null);
  // Marking replies (by turn index) whose score was saved to the student's progress.
  const [savedScores, setSavedScores] = useState<ReadonlySet<number>>(new Set());
  // What Pepper is doing for the reply in progress (not kept in the chat).
  const [steps, setSteps] = useState<string[]>([]);
  // A page to open by clicking its card, so the site's own navigation guards (unsaved worksheets) apply.
  const pendingOpenRef = useRef<string | null>(null);
  const [openTick, setOpenTick] = useState(0);
  const userRef = useRef<string | null>(null);
  /** Bumped to cancel a reply: events from an older run are ignored. */
  const runRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const pendingMode = useRef<HelperMode | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();

  /** Updates the chat and keeps the in-memory copy owned by the current account. */
  const setTurns = useCallback((update: SetStateAction<SiteTurn[]>) => {
    setTurnState((current) => {
      const next = typeof update === "function" ? update(current) : update;
      if (userRef.current) rememberSiteChat(userRef.current, next, thread);
      else rememberGuestChat(next, thread);
      return next;
    });
  }, [thread]);

  /** Stops the reply in flight: its request is aborted and any event still on its way is ignored. */
  const stopRun = useCallback(() => {
    runRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    pendingOpenRef.current = null;
  }, []);
  const cancelRun = useCallback(() => {
    stopRun();
    setBusy(false);
  }, [stopRun]);

  // Whose chat this is. Nothing renders until the session is known, and a change of account (or signing out) stops any
  // reply in flight and shows only that account's conversation.
  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let resolved = false;
    const apply = (userId: string | null) => {
      if (!active || (resolved && userRef.current === userId)) return;
      resolved = true;
      cancelRun();
      userRef.current = userId;
      if (!userId) forgetSiteChat();
      else forgetGuestChat();
      setTurnState(userId ? recallSiteChat(userId, thread) : recallGuestChat(thread));
      setCredits(null);
      setGuestStop(null);
      setPhotoGate(false);
      setError("");
      setDraft("");
      setPhoto(null);
      setIdentity(userId ? { status: "user", id: userId } : { status: "signed-out" });
    };
    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user?.id ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => apply(session?.user?.id ?? null));
    return () => {
      active = false;
      subscription.unsubscribe();
      runRef.current += 1;
      abortRef.current?.abort();
    };
  }, [cancelRun, thread]);
  // The balance for the footer, read when the account is known; replies and limits keep it current after that.
  const accountId = identity.status === "user" ? identity.id : null;
  useEffect(() => {
    if (!accountId) return;
    let live = true;
    void loadHelperCredits().then((balance) => {
      // Only fills an empty footer: a reply that landed first carries the newer balance.
      if (live && balance && userRef.current === accountId) setCredits((current) => current ?? balance);
    });
    return () => { live = false; };
  }, [accountId]);
  // Close means close: stop the reply now and ignore anything still on its way, before the exit animation ends.
  useEffect(() => { if (closing) stopRun(); }, [closing, stopRun]);
  useEffect(() => {
    if (closing || variant !== "sheet" || !onClose) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, closing, variant]);
  // The chat follows the newest words while the student is at the bottom: new turns, and anything that grows after
  // them (buttons that appear when a reply ends, a visual that sizes itself, maths that typesets). Scrolling up to
  // read stops the following until they come back down; sending always brings them back.
  const stickRef = useRef(true);
  // An empty chat sits at the top instead, so the greeting shows even when the rows don't all fit (phone sheet).
  const emptyRef = useRef(true);
  const followList = useCallback((node: HTMLDivElement | null) => {
    listRef.current = node;
    if (!node) return;
    const toBottom = () => { if (stickRef.current && !emptyRef.current) node.scrollTop = node.scrollHeight; };
    // Only the student's own scrolling (wheel, touch, keys, the scrollbar) stops the following: a scroll event from
    // our own jump can arrive a frame late, after more content has grown, and would look like scrolling up.
    let touchedAt = 0;
    const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
    const touched = (event: Event) => {
      // A tap on a button in the chat isn't scrolling; a press on the scrollbar (the list itself) is.
      if (event.type === "pointerdown" && event.target !== node) return;
      if (event.type === "keydown" && !SCROLL_KEYS.has((event as KeyboardEvent).key)) return;
      touchedAt = Date.now();
    };
    const onScroll = () => {
      const near = node.scrollHeight - node.scrollTop - node.clientHeight < 48;
      if (near) stickRef.current = true;
      else if (Date.now() - touchedAt < 800) stickRef.current = false;
    };
    const inputs = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    for (const type of inputs) node.addEventListener(type, touched, { passive: true });
    node.addEventListener("scroll", onScroll, { passive: true });
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(toBottom);
    const watch = () => { if (sizes) { sizes.disconnect(); sizes.observe(node); for (const child of node.children) sizes.observe(child); } toBottom(); };
    const added = new MutationObserver(watch);
    added.observe(node, { childList: true });
    watch();
    return () => { for (const type of inputs) node.removeEventListener(type, touched); node.removeEventListener("scroll", onScroll); sizes?.disconnect(); added.disconnect(); listRef.current = null; };
  }, []);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const wasEmpty = emptyRef.current;
    emptyRef.current = !turns.length && !error;
    if (emptyRef.current) { if (!wasEmpty) list.scrollTop = 0; return; }
    // A chat that appears (restored, or an error on the empty screen) and every sent message start at the bottom.
    if (wasEmpty || turns.at(-1)?.role === "user") stickRef.current = true;
    if (stickRef.current) list.scrollTop = list.scrollHeight;
  }, [turns, busy, error]);
  // Signed out: Pepper answers questions about the site, finds pages and helps with the questions a guest can open
  // (hints, explanations, typed working). Marking a photo needs an account.
  const guest = identity.status === "signed-out";
  const canChat = identity.status === "user" || (guest && guestStop !== "unavailable");
  // Typing comes first: the message box takes focus on open (not on touch screens, where it would pop the keyboard).
  useEffect(() => {
    if (canChat && window.matchMedia?.("(pointer: fine)").matches) inputRef.current?.focus();
  }, [canChat]);
  useEffect(() => {
    const path = pendingOpenRef.current;
    pendingOpenRef.current = null;
    if (!path) return;
    // Another view of the bank page they're on: the page applies it, since following a link there wouldn't.
    if (openInBank(path)) return;
    const card = [...(listRef.current?.querySelectorAll<HTMLAnchorElement>("a[data-helper-open]") ?? [])].find((link) => link.dataset.helperOpen === path);
    // A real click on the card's link: the unsaved-worksheet guard and any other link guard see it like any other link.
    card?.click();
  }, [openTick]);

  /** pick: a question card the student tapped, attached to this message like one they named. */
  const send = async (mode: HelperMode, text: string, image: string | null, pick?: PepperQuestion, attach: readonly PendingFile[] = []) => {
    if (busyRef.current || (!text && !image && !attach.length) || !canChat || (guest && (image || attach.length || guestStop))) return;
    busyRef.current = true;
    const run = ++runRef.current;
    const current = () => runRef.current === run;
    const page = helperPageContext(window.location.pathname, window.location.search);
    // The site chat carries a question its rules attached; otherwise it says which question the student was just on.
    const attachedNow = question ? null : pick ?? attachedQuestion(turns);
    const recent = question || attachedNow ? null : recentQuestionFor(window.location.pathname);
    // Nothing open: the questions on their screen, so "this question" can be settled (one) or offered as cards (several).
    const visible = question || attachedNow || recent ? [] : visibleQuestionIds();
    // Signed out: the browser's anonymous analytics id, so this chat joins the visitor's page views in analytics.
    const guestAnalyticsId = userRef.current ? undefined : browserGuestAnalyticsId();
    // Continue carries the wound-down reply's ticket, so the server can make the pair cost one message.
    const lastTurn = turns.at(-1);
    const continueTicket = text === HELPER_CONTINUE_TEXT && lastTurn?.role === "assistant" && lastTurn.more ? lastTurn.ticket : undefined;
    const history = turns.filter((turn) => turn.text || turn.opened?.length || turn.files?.length || turn.photo || turn.artifacts?.length).slice(-HELPER_MAX_TURNS).map((turn) => ({ role: turn.role, text: historyText(turn) }));
    const replyIndex = turns.length + 1;
    const sentFiles = attach.map((file) => ({ kind: file.kind, name: file.name, ...(file.kind === "image" ? { preview: file.dataUrl } : {}) }));
    setTurns((existing) => [...existing, { role: "user", text, ...(image ? { photo: image } : {}), ...(sentFiles.length ? { files: sentFiles } : {}) }, { role: "assistant", text: "" }]);
    setSteps([]);
    setBusy(true);
    setError("");
    setDraft("");
    setPhoto(null);
    setFiles([]);
    trackProductEvent("helper_send", { ...analytics, mode, photo: Boolean(image), ...(attach.length ? { files: attach.length, pdfs: attach.filter((file) => file.kind === "pdf").length } : {}), page: helperPageKind(window.location.pathname), ...(guest ? { guest: true } : {}) });
    const controller = new AbortController();
    abortRef.current = controller;
    let reply = "";
    let rules = false;
    const opened: SiteOpened[] = [];
    // A tapped card is attached from the start; the server confirms it with its own attach event.
    let attached: PepperQuestion | null = pick ?? null;
    let more = false;
    let ticket: string | undefined;
    let choices: NonNullable<SiteTurn["choices"]> = [];
    let replies: string[] = [];
    let artifacts: HelperArtifact[] = [];
    let sources: HelperSource[] = [];
    const update = () => setTurns((existing) => [...existing.slice(0, -1), {
      role: "assistant", text: reply, opened: [...opened], ...(attached ? { attached } : {}), ...(more ? { more, ...(ticket ? { ticket } : {}) } : {}),
      ...(choices.length ? { choices } : {}), ...(replies.length ? { replies } : {}), ...(artifacts.length ? { artifacts } : {}), ...(sources.length ? { sources } : {}),
    }]);
    try {
      const outcome: { failure: { message: string; status: number } | null } = { failure: null };
      await streamPepper({
        messages: [...history.filter((turn) => turn.text), { role: "user", text }],
        page,
        mode,
        ...(question ? { question: { bank: question.bank, questionId: question.questionId } } : {}),
        ...(attachedNow ? { question: { bank: attachedNow.bank, questionId: attachedNow.questionId }, named: true } : {}),
        ...(recent ? { recent } : {}),
        ...(visible.length ? { visible } : {}),
        ...(image ? { image } : {}),
        ...(attach.length ? { files: attach.map((file) => ({ name: file.name, dataUrl: file.dataUrl })) } : {}),
        chat: chatSessionId(userRef.current, thread),
        ...(guestAnalyticsId ? { analyticsId: guestAnalyticsId } : {}),
        ...(continueTicket ? { continueTicket } : {}),
      }, (event) => {
        if (!current()) return;
        if (event.type === "text") { reply += event.text; update(); }
        else if (event.type === "step") setSteps((existing) => [...existing, event.label]);
        else if (event.type === "choices") { choices = event.options; update(); }
        else if (event.type === "replies") { replies = event.options; update(); }
        else if (event.type === "sources") { sources = event.sources; update(); }
        else if (event.type === "artifact") {
          if (artifacts.length >= HELPER_MAX_ARTIFACTS) return;
          artifacts = [...artifacts, event.artifact];
          update();
        }
        else if (event.type === "attach") {
          if (question) return;
          attached = event.question;
          update();
          trackProductEvent("helper_attach", { ...analytics, bank: event.question.bank });
        }
        else if (event.type === "navigate" && event.offer) {
          // Pages to choose from (the free full paper, plans): cards only, nothing opens by itself.
          opened.push({ path: event.path, label: event.label, kind: event.kind, offer: true });
          update();
        } else if (event.type === "navigate") {
          // One page per message: anything after the first stays unopened.
          if (opened.some((page) => !page.offer)) return;
          opened.push({ path: event.path, label: event.label, kind: event.kind });
          update();
          trackProductEvent("helper_navigate", { ...analytics, kind: event.kind, ...(event.bank ? { bank: event.bank } : {}) });
          pendingOpenRef.current = event.path;
          setOpenTick((tick) => tick + 1);
        } else if (event.type === "done") {
          if (event.credits) setCredits(event.credits);
          rules = Boolean(event.rules);
          if (event.more) { more = true; ticket = event.ticket; update(); }
        } else if (event.type === "score") {
          setSavedScores((existing) => new Set(existing).add(replyIndex));
          window.dispatchEvent(new CustomEvent<ResultSavedDetail>(RESULT_SAVED_EVENT, { detail: { bank: event.bank, questionId: event.questionId, result: event.result } }));
        } else if (event.type === "error") outcome.failure = { message: event.message, status: event.status };
      }, controller.signal);
      if (!current()) return;
      const { failure } = outcome;
      if (failure && !reply && !opened.length && !artifacts.length) throw new HelperRequestError(failure.message, failure.status);
      if (failure) setError(failure.message);
      const mark = mode === "mark" ? parseMarkLine(reply) : null;
      if (mark && mark.score >= mark.total) setCelebrate(replyIndex);
      trackProductEvent("helper_result", { ...analytics, mode, opened: opened.length, rules, ...(artifacts.length ? { visuals: artifacts.length, visualKinds: [...new Set(artifacts.map((artifact) => artifact.kind))].join(",") } : {}), ...(sources.length ? { sources: sources.length } : {}), ...(more ? { more: true } : {}), ...(mark ? { score: mark.score, total: mark.total } : {}) });
      setHop((count) => count + 1);
      if (opened.length) onNavigated?.();
    } catch (caught) {
      if (controller.signal.aborted || !current()) return;
      const status = caught instanceof HelperRequestError ? caught.status : 0;
      if (reply || opened.length || artifacts.length) {
        // The connection dropped part-way: keep what arrived, say it was cut off, and put the message back to resend.
        reply += reply ? `\n\n_${HELPER_STREAM_CUT_OFF}_` : "";
        update();
        setDraft((Object.values(HELPER_CHIP_PROMPTS) as string[]).includes(text) ? "" : text);
        setError(HELPER_STREAM_CUT_OFF);
        trackProductEvent("helper_error", { ...analytics, mode, code: status, partial: true });
        return;
      }
      // Drop the failed exchange so the next message isn't sent with a half-finished history.
      setTurns((existing) => existing.slice(0, -2));
      setDraft((Object.values(HELPER_CHIP_PROMPTS) as string[]).includes(text) ? "" : text);
      if (image) setPhoto(image);
      if (attach.length) setFiles([...attach]);
      setError(caught instanceof HelperRequestError ? caught.message : "The helper couldn't answer. Check your connection and try again.");
      if (guest && caught instanceof HelperRequestError && caught.signIn && status !== 503) {
        // Used up: the chat stays with a sign-up card. Guest messages off or unreadable: back to the sign-in panel.
        // Busy (503) is neither: the message shows and the draft comes back, so they can retry or open a page by name.
        setError("");
        setGuestStop(status === 429 ? "limit" : "unavailable");
        trackProductEvent(status === 429 ? "helper_limit" : "helper_error", { ...analytics, guest: true, code: status });
      } else if (status === 429) {
        if (caught instanceof HelperRequestError && caught.credits) setCredits(caught.credits);
        trackProductEvent("helper_limit", analytics);
      }
      else trackProductEvent("helper_error", { ...analytics, mode, code: status });
    } finally {
      if (current()) {
        busyRef.current = false;
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  // A "Draft with Pepper" button: send its message once the account is known and nothing else is running.
  const askedRef = useRef(0);
  useEffect(() => {
    if (!ask || question || askedRef.current === ask.id || identity.status === "loading" || !canChat || busy) return;
    askedRef.current = ask.id;
    void send("chat", ask.text, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send is recreated every render; ask.id guards repeats
  }, [ask, question, identity.status, canChat, busy]);

  const choosePhoto = (mode: HelperMode | null) => {
    if (guest) {
      setPhotoGate(true);
      trackProductEvent("helper_photo_gate", { ...analytics, guest: true });
      return;
    }
    pendingMode.current = mode;
    fileRef.current?.click();
  };

  const onPhotoChosen = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    try {
      const dataUrl = await photoToDataUrl(file);
      const mode = pendingMode.current;
      pendingMode.current = null;
      // The "Mark my working" row sends straight away; the camera button attaches the photo to the next message.
      if (mode === "mark") void send("mark", HELPER_CHIP_PROMPTS.mark, dataUrl);
      else { setPhoto(dataUrl); inputRef.current?.focus(); }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That photo couldn't be read. Try another one.");
    }
  };

  /** Adds picked, dropped or pasted files to the next message. Guests see the free-account card instead. */
  const addFiles = async (picked: File[]) => {
    if (!picked.length || !canChat) return;
    if (guest) {
      setPhotoGate(true);
      trackProductEvent("helper_photo_gate", { ...analytics, guest: true, from: "files" });
      return;
    }
    try {
      setFiles(await addPendingFiles(files, picked));
      setError("");
      inputRef.current?.focus();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That file couldn't be read. Try another one.");
    }
  };

  // One photo waiting on a question is its marking photo, as the camera button's was.
  const markPhoto = photo ?? (question && files.length === 1 && files[0].kind === "image" ? files[0].dataUrl : null);

  const pickChip = (chip: HelperChip) => {
    trackProductEvent("helper_chip", { ...analytics, chip: chip.id });
    if (chip.mode === "chat") { void send("chat", HELPER_GUIDE_PROMPT, null); return; }
    if (chip.mode === "mark") {
      if (markPhoto) { setFiles([]); void send("mark", draft.trim() || HELPER_CHIP_PROMPTS.mark, markPhoto); }
      else if (draft.trim()) void send("mark", draft.trim(), null);
      else choosePhoto("mark");
      return;
    }
    void send(chip.mode, HELPER_CHIP_PROMPTS[chip.mode], null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text && !photo && !files.length) return;
    if (markPhoto) {
      // A lone photo on a question is marked; with words it's sent with them, as before.
      setFiles([]);
      void send(text ? "chat" : "mark", text || HELPER_CHIP_PROMPTS.mark, markPhoto);
      return;
    }
    if (files.length) { void send("chat", text, null, undefined, files); return; }
    void send("chat", text, null);
  };

  const clearChat = () => {
    cancelRun();
    setTurns([]);
    setFiles([]);
    setError("");
    setCelebrate(null);
    setSavedScores(new Set());
    trackProductEvent("helper_clear", analytics);
    inputRef.current?.focus();
  };

  const toggleQr = async () => {
    if (!question) return;
    if (qr.open) { setQr({ open: false, src: qr.src }); return; }
    trackProductEvent("helper_phone_qr", analytics);
    if (qr.src) { setQr({ open: true, src: qr.src }); return; }
    setQr({ open: true });
    try {
      const QRCode = await import("qrcode");
      const src = await QRCode.toDataURL(`${window.location.origin}${helperPhonePath(question.bank, question.questionId)}`, { margin: 1, width: 180 });
      setQr({ open: true, src });
    } catch {
      setQr({ open: false });
      setError("The QR code couldn't be made. Open this page on your phone instead.");
    }
  };

  // Phones: drag the handle up for full height, down to go back to half height (or close from half).
  const dragRef = useRef<number | null>(null);
  const onGrabEnd = (y: number) => {
    const start = dragRef.current;
    dragRef.current = null;
    if (start === null || !onExpandedChange) return;
    const moved = y - start;
    if (moved < -40) onExpandedChange(true);
    else if (moved > 60) { if (expanded) onExpandedChange(false); else onClose?.(); }
  };

  const returnPath = typeof window === "undefined" ? "/" : helperPageContext(window.location.pathname, window.location.search);
  const empty = turns.length === 0;
  const attached = question ? null : attachedQuestion(turns);
  const tone = question ? toneFor(question.bank) : attached ? toneFor(attached.bank) : null;
  const lastUser = [...turns].reverse().find((turn) => turn.role === "user");

  return (
    <section
      className={[
        styles.panel,
        variant === "page" ? styles.page : styles.sheet,
        variant === "sheet" ? { docked: styles.layoutDocked, overlay: styles.layoutOverlay, phone: styles.layoutPhone }[layout] : "",
        variant === "sheet" && expanded ? styles.expanded : "",
        variant === "sheet" && expanded && beside ? styles.withBeside : "",
        closing ? styles.leaving : "",
      ].filter(Boolean).join(" ")}
      role={variant === "sheet" ? "dialog" : undefined}
      aria-labelledby={titleId}
      inert={closing}
      // Files dragged onto the chat are attached to the next message.
      onDragOver={(event) => {
        if (!canChat || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(false);
        void addFiles([...event.dataTransfer.files]);
      }}
      onAnimationEnd={(event) => { if (closing && event.target === event.currentTarget) onExited?.(); }}
    >
      {dragging && <div className={styles.dropZone} aria-hidden="true"><Plus weight="bold" />Drop photos or PDFs</div>}
      {variant === "sheet" && expanded && beside && <div className={styles.beside} aria-label="The question" ref={(node) => { if (node && node.firstChild !== beside) node.replaceChildren(beside); }} />}
      <div className={styles.chatCol}>
      {variant === "sheet" && layout === "phone" && onExpandedChange && (
        <div
          className={styles.grab}
          role="button"
          tabIndex={0}
          aria-label={expanded ? "Half height" : "Full height"}
          onPointerDown={(event) => { dragRef.current = event.clientY; }}
          onPointerUp={(event) => onGrabEnd(event.clientY)}
          onClick={() => onExpandedChange(!expanded)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onExpandedChange(!expanded); } }}
        ><i aria-hidden="true" /></div>
      )}
      <header className={`${styles.header}${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone ?? undefined}>
        <span key={hop} className={`${styles.faceWrap}${hop ? ` ${styles.faceHop}` : ""}`}><HelperFace thinking={busy} /></span>
        <div className={styles.heading}>
          <h2 id={titleId}>{HELPER_NAME}</h2>
          <p>{question ? question.label : attached ? attached.label : "Questions · papers · topics"}</p>
        </div>
        {canChat && !empty && <button type="button" className={styles.close} aria-label="New chat" title="New chat" onClick={clearChat}><NotePencil weight="bold" /></button>}
        {variant === "sheet" && onExpandedChange && (
          <button type="button" className={styles.close} aria-label={expanded ? (layout === "phone" ? "Half height" : layout === "docked" ? "Back to side panel" : "Exit full screen") : (layout === "phone" ? "Full height" : "Full screen")} title={expanded ? "Shrink" : "Expand"} onClick={() => onExpandedChange(!expanded)}>
            {expanded ? <ArrowsInSimple weight="bold" /> : <ArrowsOutSimple weight="bold" />}
          </button>
        )}
        {onClose && <button type="button" className={styles.close} aria-label={`Close ${HELPER_NAME}`} onClick={onClose}><X weight="bold" /></button>}
      </header>

      {guest && !canChat ? (
        <div className={styles.signin}>
          {question
            ? <><p className={styles.greet}>Stuck on this one? <em>I can help.</em></p><p className={styles.muted}>Hints, full explanations, and marking from a photo of your working. Free with an account.</p></>
            : <><p className={styles.greet}>Ask me anything. <em>I&apos;ll find it or explain it.</em></p><p className={styles.muted}>Questions by topic and year, full past papers, practice sets and quick explanations. Free with an account.</p></>}
          <a className="button primary" href={`/login?mode=sign-up&next=${encodeURIComponent(returnPath)}`} onClick={() => trackProductEvent("helper_signin_click", { ...analytics, action: "sign_up" })}>Create free account</a>
          <p className={styles.muted}>Have an account? <a href={`/login?next=${encodeURIComponent(returnPath)}`} onClick={() => trackProductEvent("helper_signin_click", { ...analytics, action: "sign_in" })}>Sign in</a></p>
        </div>
      ) : (
        <>
          <div className={styles.list} ref={followList} aria-live="polite">
            {canChat && empty && (question ? (
              <div className={styles.start}>
                <p className={styles.greet}>I&apos;ve read this question <em>and its mark scheme.</em></p>
                <div className={styles.tiles}>
                  {HELPER_CHIPS.map((chip) => <StartRow key={chip.id} id={chip.id} label={chip.label} hint={chip.hint} disabled={busy} onClick={() => pickChip(chip)} />)}
                </div>
                {variant === "sheet" && <button type="button" className={styles.phone} aria-expanded={qr.open} onClick={toggleQr}><DeviceMobile weight="bold" aria-hidden="true" />On a laptop? <span>Use your phone&apos;s camera</span></button>}
                {qr.open && (
                  <div className={styles.qr}>
                    {qr.src ? <Image unoptimized src={qr.src} width={180} height={180} alt="QR code that opens this question on your phone" /> : <span className={styles.muted}>Making QR code…</span>}
                    <p>Scan with your phone, sign in, then take a photo. The marking shows on your phone.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className={styles.start}>
                <p className={styles.greet}>Ask me anything. <em>{guest ? "I'll find it or explain it." : "I'll find it, explain it or mark it."}</em></p>
                <div className={styles.tiles}>
                  {guest ? HELPER_GUEST_STARTERS.map((starter) => (
                    <StartRow key={starter.id} id={starter.id} label={starter.label} hint={starter.hint} disabled={busy} onClick={() => {
                      trackProductEvent("helper_chip", { ...analytics, chip: starter.id, guest: true });
                      if ("send" in starter) void send("chat", starter.send, null);
                      else { setDraft(starter.fill); inputRef.current?.focus(); }
                    }} />
                  )) : HELPER_SITE_STARTERS.map((starter) => (
                    <StartRow key={starter.id} id={starter.id} label={starter.label} hint={starter.hint} onClick={() => {
                      trackProductEvent("helper_chip", { ...analytics, chip: starter.id });
                      // The files go with whatever the student types; nothing is left in the box if they cancel.
                      if ("attach" in starter) { filesRef.current?.click(); return; }
                      setDraft(starter.fill);
                      inputRef.current?.focus();
                    }} />
                  ))}
                </div>
              </div>
            ))}
            {turns.map((turn, index) => turn.role === "user"
              ? <div key={index} className={`${styles.user} ${styles.enter}`}>{turn.photo && (turn.photo === PHOTO_SENT
                ? <span className={styles.photoSent}><Camera weight="bold" aria-hidden="true" />Photo of your working</span>
                : <Image unoptimized width={0} height={0} src={turn.photo} alt="Your working" className={styles.thumb} />)}{turn.files?.length ? <SentFiles files={turn.files} /> : null}{turn.text && <p>{turn.text}</p>}</div>
              : <div key={index} className={`${styles.assistant} ${styles.enter}`}>
                {turn.text && <HelperMessage text={turn.text} complete={!(busy && index === turns.length - 1)} celebrate={celebrate === index} />}
                {turn.artifacts?.map((artifact, at) => artifact.content
                  ? <ArtifactFrame key={`${index}:${at}`} artifact={artifact} />
                  : <ArtifactGone key={`${index}:${at}`} title={artifact.title} />)}
                {turn.sources?.length && !(busy && index === turns.length - 1) ? <HelperSources sources={turn.sources} analytics={analytics} /> : null}
                {savedScores.has(index) && <p className={styles.savedScore}>Saved to your progress</p>}
                {turn.opened?.map((page) => (
                  <Link key={page.path} className={`${styles.opened}${page.offer ? ` ${styles.offer}` : ""}`} href={page.path} data-helper-open={page.offer ? undefined : page.path}
                    onClick={page.offer ? () => trackProductEvent("helper_offer_click", { ...analytics, target: page.path.startsWith("/pricing") ? "plans" : page.path.startsWith("/past-papers") ? "full_paper" : "page" }) : undefined}>
                    {page.offer ? <ArrowRight weight="bold" aria-hidden="true" /> : <ArrowSquareOut weight="bold" aria-hidden="true" />}
                    <span><small>{page.offer ? "Open" : page.kind === "build" ? "Built · check and save" : "Opened"}</small><b>{page.label}</b></span>
                  </Link>
                ))}
                {index === turns.length - 1 && !busy && canChat && !(guest && guestStop) && turn.choices?.length ? (
                  <div className={styles.choices}>
                    {turn.choices.map((choice) => (
                      <button key={`${choice.bank}:${choice.questionId}`} type="button" className={styles.choice} onClick={() => {
                        trackProductEvent("helper_choice", { ...analytics, bank: choice.bank });
                        void send("chat", choice.label, null, { ...choice, freePreview: false });
                      }}>
                        <Question weight="bold" aria-hidden="true" />
                        <b>{choice.label}</b>
                      </button>
                    ))}
                  </div>
                ) : null}
                {index === turns.length - 1 && !busy && canChat && !(guest && guestStop) && turn.replies?.length ? (
                  <div className={`${styles.starters} ${styles.replies}`}>
                    {turn.replies.map((option) => (
                      <button key={option} type="button" className={styles.starter} onClick={() => {
                        trackProductEvent("helper_quick_reply", analytics);
                        void send("chat", option, null);
                      }}>{option}</button>
                    ))}
                  </div>
                ) : null}
                {/* Wound down before the job was done (step backstop, a loop, repeated errors or a long run): one tap carries on. */}
                {turn.more && index === turns.length - 1 && !busy && canChat && !(guest && guestStop) && (
                  <button type="button" className={`${styles.starter} ${styles.continue}`} onClick={() => {
                    trackProductEvent("helper_continue", analytics);
                    void send("chat", HELPER_CONTINUE_TEXT, null);
                  }}>Continue</button>
                )}
                {/* Still working until words arrive: what Pepper has done so far, then what it is doing now. */}
                {busy && index === turns.length - 1 && !turn.text && <Working steps={steps} opened={Boolean(turn.opened?.length)} idle={lastUser?.photo ? "Reading your working" : question ? "Thinking" : "Looking"} />}
              </div>)}
          </div>

          {error && <p className={styles.error} role="alert">{error}</p>}
          {guest && guestStop === "limit" && (
            <div className={styles.guestStop}>
              <p><b>Want to keep going?</b> A free account gets {HELPER_FREE_WEEKLY_MESSAGES} messages a week, plus marking from a photo of your working.</p>
              <a className="button primary" href={`/login?mode=sign-up&next=${encodeURIComponent(returnPath)}`} onClick={() => trackProductEvent("helper_signin_click", { ...analytics, action: "sign_up", guest: true })}>Create free account</a>
              <p className={styles.muted}>Have an account? <a href={`/login?next=${encodeURIComponent(returnPath)}`} onClick={() => trackProductEvent("helper_signin_click", { ...analytics, action: "sign_in", guest: true })}>Sign in</a></p>
            </div>
          )}
          {guest && photoGate && guestStop !== "limit" && (
            <div className={styles.guestStop}>
              <p><b>Photos and PDFs come with a free account.</b> You can still type your working here and I&apos;ll check it.</p>
              <a className="button primary" href={`/login?mode=sign-up&next=${encodeURIComponent(returnPath)}`} onClick={() => trackProductEvent("helper_signin_click", { ...analytics, action: "sign_up", guest: true, from: "photo" })}>Create free account</a>
              <p className={styles.muted}>Have an account? <a href={`/login?next=${encodeURIComponent(returnPath)}`} onClick={() => trackProductEvent("helper_signin_click", { ...analytics, action: "sign_in", guest: true, from: "photo" })}>Sign in</a> · <button type="button" className={styles.textButton} onClick={() => setPhotoGate(false)}>Not now</button></p>
            </div>
          )}
          {credits && creditsLeft(credits) < (photo || files.length ? helperCreditCost(true) : HELPER_CREDIT_COST.message) && <OutOfCredits credits={credits} surface={analytics.surface} />}

          <form className={styles.composer} onSubmit={submit}>
            {files.length > 0 && (
              <ul className={styles.pendingFiles} aria-label="Files to send">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`} className={styles.attached}>
                    {file.kind === "image"
                      ? <Image unoptimized width={0} height={0} src={file.dataUrl} alt={file.name} />
                      : <span className={styles.fileChip}><FilePdf weight="bold" aria-hidden="true" /><span>{file.name}</span>{file.pages ? <small>{file.pages} {file.pages === 1 ? "page" : "pages"}</small> : null}</span>}
                    <button type="button" className={styles.removePhoto} aria-label={`Remove ${file.name}`} onClick={() => setFiles((existing) => existing.filter((_, at) => at !== index))}><X weight="bold" /></button>
                  </li>
                ))}
              </ul>
            )}
            {photo && (
              <div className={styles.attached}>
                <Image unoptimized width={0} height={0} src={photo} alt="Photo to send" />
                <button type="button" className={styles.removePhoto} aria-label="Remove photo" onClick={() => setPhoto(null)}><X weight="bold" /></button>
              </div>
            )}
            <div className={styles.inputRow}>
              <textarea
                ref={inputRef}
                className={styles.input}
                rows={1}
                maxLength={HELPER_MAX_TEXT}
                placeholder={photo || files.length ? "Add a note, or just send" : !empty ? "Ask a follow-up" : question ? "Ask anything about this question" : "Ask anything"}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
                onPaste={(event) => {
                  // A pasted screenshot or file is attached; pasted text goes in as usual.
                  const pasted = [...event.clipboardData.files];
                  if (!pasted.length) return;
                  event.preventDefault();
                  void addFiles(pasted);
                }}
                aria-label={`Message ${HELPER_NAME}`}
                disabled={!canChat || (guest && guestStop !== null)}
              />
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Attach photos or PDFs"
                title="Attach photos or PDFs"
                disabled={busy || identity.status === "loading" || files.length >= HELPER_MAX_FILES || (guest && guestStop !== null)}
                onClick={() => {
                  if (guest) { setPhotoGate(true); trackProductEvent("helper_photo_gate", { ...analytics, guest: true, from: "files" }); return; }
                  filesRef.current?.click();
                }}
              ><Plus weight="bold" /></button>
              <button type="submit" className={styles.send} aria-label="Send" disabled={busy || (!draft.trim() && !photo && !files.length) || !canChat || (guest && guestStop !== null)}><ArrowUp weight="bold" /></button>
            </div>
            <p className={styles.footnote}>{question || attached ? "The mark scheme has the final say." : `${HELPER_NAME} can make mistakes.`}</p>
          </form>
          {question && <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => void onPhotoChosen(event.target.files?.[0])} />}
          <input ref={filesRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(event) => {
            const picked = [...(event.target.files ?? [])];
            event.target.value = "";
            void addFiles(picked);
          }} />
        </>
      )}
      </div>
    </section>
  );
}

/** The files a student sent with a message: photo previews in this tab, then names (a reloaded chat keeps names only). */
function SentFiles({ files }: { files: NonNullable<SiteTurn["files"]> }) {
  return (
    <span className={styles.sentFiles}>
      {files.map((file, index) => file.kind === "image" && file.preview
        ? <Image key={index} unoptimized width={0} height={0} src={file.preview} alt={file.name} className={styles.thumb} />
        : <span key={index} className={styles.photoSent}>{file.kind === "pdf" ? <FilePdf weight="bold" aria-hidden="true" /> : <ImageIcon weight="bold" aria-hidden="true" />}{file.name}</span>)}
    </span>
  );
}

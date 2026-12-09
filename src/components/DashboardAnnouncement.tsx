"use client";

import Link from "next/link";
import { use, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarCheck, Pause, Play, Sparkle, X } from "@phosphor-icons/react/dist/ssr";
import { CourseIcon, type CourseTone } from "@/components/CourseIcon";
import { PAGE_NAVIGATION } from "@/components/PageTransition";
import { ANNOUNCEMENT_SLIDES, annualAnnouncement, annualOfferFrom, isDismissed, pruneDismissals, rankAnnouncements, type Announcement, type AnnualOffer, type Dismissals } from "@/lib/announcement-pick";
import { PEPPER_OPEN_EVENT, type PepperOpenDetail } from "@/lib/helper/site-config";
import { trackProductEvent } from "@/lib/product-analytics";
import { readRememberedBoard } from "@/lib/remembered-board";
import { HelperFace } from "@/components/helper/HelperFace";
import { HELPER_NAME } from "@/lib/helper/config";
import { monthLabel, pickSuggestion, type Suggestion } from "@/lib/practice-progress";
import { continueSlide, tipSlide, type PracticeStrip } from "@/lib/practice-slides";
import { readDismissals as readPracticeDismissals, savePreference, usePracticeTimeZone, writeDismissal as writePracticeDismissal } from "@/components/practice/practice-client";
import type { QualificationId } from "@/lib/qualifications";

const DISMISS_KEY = (userId: string) => `ppp-announcements:${userId}`;
const ANNUAL_KEY = (userId: string) => `ppp-annual-offer:${userId}`;
/** The billing read calls Stripe, so a "no offer" answer (annual already, no subscription, a coupon) is kept for a week. */
const ANNUAL_CHECK_MS = 7 * 86_400_000;

function readJson<T>(key: string): T | null {
  try { const value = window.localStorage.getItem(key); return value ? JSON.parse(value) as T : null; } catch { return null; }
}
function writeJson(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: the card just comes back next visit */ }
}
function readDismissals(userId: string): Dismissals {
  const value = readJson<unknown>(DISMISS_KEY(userId));
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, at]) => typeof at === "number")) as Dismissals;
}

/** Only "no offer" is cached: the savings figures always come from a fresh read of what they pay now. */
type CachedNoOffer = { at: number; offer: null };

/** Whether this subscriber pays monthly, at full price, on a plan that can switch to annual. */
async function loadAnnualOffer(userId: string, signal: AbortSignal): Promise<AnnualOffer | null> {
  // An older entry holding an offer is ignored: only a fresh read may show figures.
  const cached = readJson<{ at?: unknown; offer?: unknown }>(ANNUAL_KEY(userId));
  if (cached && cached.offer === null && typeof cached.at === "number" && Date.now() - cached.at < ANNUAL_CHECK_MS) return null;
  const response = await fetch("/api/billing/subscription", { cache: "no-store", signal });
  // 404: no billing account. Anything else unexpected: try again on a later visit.
  if (!response.ok && response.status !== 404) return null;
  const offer = response.ok ? annualOfferFrom(await response.json()) : null;
  // A cached "yes" could outlive a coupon or a plan change and show savings they no longer get, so only "no" is kept.
  if (offer) { try { window.localStorage.removeItem(ANNUAL_KEY(userId)); } catch { /* private mode */ } }
  else writeJson(ANNUAL_KEY(userId), { at: Date.now(), offer: null } satisfies CachedNoOffer);
  return offer;
}

export type DashboardAnnouncementProps = {
  userId: string;
  candidates: readonly Announcement[];
  /** Boards of the banks the reader owns; empty for free accounts and all-bank plans. */
  boards: readonly QualificationId[];
  /** Has a Stripe subscription that might be monthly. */
  annualCheck: boolean;
  tones?: Readonly<Record<string, CourseTone>>;
  /** Shown when there is no card (the free plan card), so the dashboard never stacks two banners. */
  fallback?: ReactNode;
  /** A student who has practised: a pinned "Continue" slide first, then at most one Pepper tip. */
  practice?: PracticeStrip;
};

/** How long each card stays before the strip slides on by itself. */
export const SLIDE_MS = 6000;
/** The longest the strip waits for the billing read before showing the cards it already has. */
export const ANNUAL_WAIT_MS = 1500;
/** Scrolling counts as settled on a card after this long without scroll events (smooth scrolls pass through others). */
const SCROLL_SETTLE_MS = 140;

function prefersReducedMotion() {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

/** Waits for the streamed practice data (the dashboard shows a placeholder meanwhile), then shows the strip. */
export function DashboardAnnouncementWithPractice({ practice, ...props }: Omit<DashboardAnnouncementProps, "practice"> & { practice: Promise<PracticeStrip | null> }) {
  return <DashboardAnnouncement {...props} practice={use(practice) ?? undefined} />;
}

/**
 * The dashboard's one "for you" strip. For a student who has practised it is the pinned "Continue" card (never
 * dismissible) with one quiet line under it for the rest: at most one Pepper tip, then up to three dismissible cards in
 * all (new banks, the annual-plan nudge, new papers, features), shown one at a time. Without practice the cards take
 * turns as slides: it moves on by itself once round and rests on the first, unless the reader swipes, points at it,
 * focuses it, pauses it or prefers reduced motion.
 */
export function DashboardAnnouncement({ userId, candidates, boards, annualCheck, tones = {}, fallback = null, practice }: DashboardAnnouncementProps) {
  usePracticeTimeZone();
  // The first tip renders straight away; once this device's snoozes are read, a snoozed one gives way to the next.
  const [tip, setTip] = useState<Suggestion | null>(practice?.suggestions[0] ?? null);
  const [savedMonth, setSavedMonth] = useState<string | null>(null);
  const [examSaveFailed, setExamSaveFailed] = useState(false);
  const examFieldId = useId();
  const [examMonth, setExamMonth] = useState(() => practice?.examChoices.slice(1).find((month) => month.endsWith("-05")) ?? practice?.examChoices[0] ?? "");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads this device's tip snoozes once after hydration
    setTip(practice ? pickSuggestion(practice.suggestions, readPracticeDismissals(userId)) : null);
  }, [practice, userId]);
  const practiceSlides = useMemo(() => practice
    ? [continueSlide(practice), ...(tip ? [tipSlide(tip, practice, HELPER_NAME)] : [])]
    : [], [practice, tip]);
  // Dismissible cards share three places with the tip; the pinned "Continue" slide sits on top.
  const limit = ANNOUNCEMENT_SLIDES - (tip ? 1 : 0);
  const [ready, setReady] = useState(false);
  const [dismissals, setDismissals] = useState<Dismissals>({});
  const [board, setBoard] = useState<QualificationId | null>(null);
  const [annual, setAnnual] = useState<Announcement | null>(null);
  const [annualChecked, setAnnualChecked] = useState(false);
  const [index, setIndex] = useState(0);
  // Auto-slide: on until the reader takes over, pauses or it has gone round once.
  const [auto, setAuto] = useState(true);
  const [held, setHeld] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [emptied, setEmptied] = useState(false);
  const [waitedForAnnual, setWaitedForAnnual] = useState(false);
  const [shownFrom, setShownFrom] = useState<"start" | "late" | null>(null);
  const viewed = useRef(new Set<string>());
  const track = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const refocus = useRef(false);

  useEffect(() => {
    const stored = pruneDismissals(readDismissals(userId));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off restore from localStorage after hydration
    setDismissals(stored);
    setBoard(readRememberedBoard());
    setReducedMotion(prefersReducedMotion());
    setReady(true);
  }, [userId]);

  const readerBoards = boards.length ? boards : board ? [board] : [];
  const wantsAnnual = ready && annualCheck && !isDismissed("annual", dismissals);
  useEffect(() => {
    if (!wantsAnnual) return;
    const controller = new AbortController();
    loadAnnualOffer(userId, controller.signal)
      .then((offer) => { if (!controller.signal.aborted && offer) setAnnual(annualAnnouncement(offer)); })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setAnnualChecked(true); });
    return () => controller.abort();
  }, [wantsAnnual, userId]);

  // The cards that need no billing read. A new bank leads regardless, so it shows at once; otherwise the strip waits
  // briefly for the nudge (it ranks ahead of papers and features), but never longer than ANNUAL_WAIT_MS.
  const withoutOffer = useMemo(() => ready ? rankAnnouncements(candidates, { dismissals, boards: readerBoards }, limit) : [],
  // readerBoards is derived from boards and board.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [ready, candidates, dismissals, boards, board, limit]);
  // "Continue" or a new bank leads, so the strip shows at once instead of waiting for the billing read.
  const holding = wantsAnnual && !annualChecked && !waitedForAnnual && withoutOffer[0]?.tier !== 0 && !practiceSlides.length;
  useEffect(() => {
    if (!holding) return;
    const timer = window.setTimeout(() => setWaitedForAnnual(true), ANNUAL_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [holding]);
  // The nudge only while it still applies (a later render can turn the billing check off).
  const offer = wantsAnnual ? annual : null;
  const cards = useMemo(() => {
    if (!ready || holding) return [];
    if (!offer) return withoutOffer;
    // Arriving after the strip was on screen, the nudge joins at the end instead of reordering what the reader sees.
    return shownFrom === "late"
      ? [...withoutOffer.filter((item) => item.id !== offer.id), ...rankAnnouncements([offer], { dismissals })].slice(0, limit)
      : rankAnnouncements([...candidates, offer], { dismissals, boards: readerBoards }, limit);
  // readerBoards is derived from boards and board.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, holding, offer, withoutOffer, shownFrom, candidates, dismissals, boards, board, limit]);
  const slides = useMemo(() => !ready || holding ? [] : [...practiceSlides, ...cards], [ready, holding, practiceSlides, cards]);
  // Remember whether the strip first appeared with the billing answer in or without it.
  useEffect(() => {
    if (shownFrom || !slides.length) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- records the first paint's order once
    setShownFrom(wantsAnnual && !annualChecked ? "late" : "start");
  }, [slides.length, shownFrom, wantsAnnual, annualChecked]);
  // A student who has practised gets "Continue" on its own, and everything else as one quiet line under it (one at a
  // time; dismissing shows the next). Otherwise the cards take turns in the carousel.
  const pinned = slides[0]?.pinned ? slides[0] : null;
  const carousel = useMemo(() => pinned ? [pinned] : slides, [pinned, slides]);
  const line = pinned ? slides[1] ?? null : null;
  const active = carousel[Math.min(index, carousel.length - 1)];

  useEffect(() => {
    for (const item of [active, line]) {
      if (!item || viewed.current.has(item.id)) continue;
      viewed.current.add(item.id);
      if (item.kind === "practice") continue;
      if (item.tip) trackProductEvent("practice_suggestion_shown", { kind: item.tip, bank: practice?.bank });
      else trackProductEvent("announcement_view", { updateId: item.id, type: item.kind, bank: item.bank, position: cards.indexOf(item) + 1 });
    }
  }, [active, line, cards, practice]);

  const stride = () => {
    const children = track.current?.children;
    return children && children.length > 1 ? (children[1] as HTMLElement).offsetLeft - (children[0] as HTMLElement).offsetLeft : track.current?.clientWidth ?? 0;
  };
  const goTo = (next: number) => {
    window.clearTimeout(settle.current);
    setIndex(next);
    const width = stride();
    if (width) track.current?.scrollTo?.({ left: next * width, behavior: reducedMotion ? "auto" : "smooth" });
  };
  const takeOver = () => setAuto(false);

  useEffect(() => {
    if (!auto || held || reducedMotion || carousel.length < 2) return;
    const timer = window.setTimeout(() => {
      const next = (index + 1) % carousel.length;
      goTo(next);
      // Once round: back on the first card, it stays.
      if (next === 0) setAuto(false);
    }, SLIDE_MS);
    return () => window.clearTimeout(timer);
  // goTo only reads refs and reducedMotion.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, held, reducedMotion, carousel.length, index]);

  // After a dismissal, focus goes to the card (or line) now on show rather than falling to <body>.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (pinned) {
      const root = track.current?.parentElement;
      (root?.querySelector<HTMLElement>(".dashboard-update-line .dashboard-announcement-dismiss") ?? root?.querySelector<HTMLElement>(".dashboard-announcement .button.primary"))?.focus();
      return;
    }
    track.current?.querySelector<HTMLElement>(".dashboard-announcement:not([inert]) .dashboard-announcement-dismiss")?.focus();
  }, [slides, index, pinned]);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  if (!active) return emptied ? null : <>{fallback}</>;

  // Practice slides report as practice events; the update cards keep their own (position counts update cards only).
  const log = (name: "announcement_click" | "announcement_dismiss", item: Announcement, target?: "primary" | "secondary") => {
    if (item.kind === "practice") {
      if (name === "announcement_click") trackProductEvent(target === "secondary" ? "progress_page_open" : "practice_continue_click", target === "secondary" ? { entry: "dashboard" } : { bank: item.bank });
      return;
    }
    if (item.tip) {
      trackProductEvent(name === "announcement_click" ? "practice_suggestion_accepted" : "practice_suggestion_dismissed", { kind: item.tip, bank: practice?.bank });
      return;
    }
    trackProductEvent(name, { updateId: item.id, type: item.kind, bank: item.bank, target, position: cards.indexOf(item) + 1 });
  };
  async function saveExam(item: Announcement) {
    if (!examMonth) return;
    log("announcement_click", item, "primary");
    setExamSaveFailed(false);
    if (!(await savePreference({ examMonth }))) { setExamSaveFailed(true); return; }
    if (item.tip) writePracticeDismissal(userId, item.tip);
    trackProductEvent("practice_exam_month_set", { monthsAway: Math.max(0, practice?.examChoices.indexOf(examMonth) ?? 0) });
    setSavedMonth(examMonth);
  }
  function dismiss(item: Announcement) {
    if (item.pinned) return;
    log("announcement_dismiss", item);
    setAuto(false);
    if (item.tip) {
      // A tip snoozes its kind for a week ("Not now" on the exam question is stored and never asked again).
      writePracticeDismissal(userId, item.tip === "milestone" ? item.id.slice("tip:".length) : item.tip);
      if (item.tip === "exam_ask") { void savePreference({ examPrompt: "dismissed" }); trackProductEvent("practice_exam_prompt_dismissed", {}); }
      setTip(null);
    } else {
      const next = { ...dismissals, [item.id]: Date.now() };
      writeJson(DISMISS_KEY(userId), next);
      setDismissals(next);
    }
    if (line && item.id === line.id) { refocus.current = true; return; }
    // The last card going leaves the slot empty for this visit rather than swapping in another banner;
    // focus moves to the page heading rather than falling to <body>.
    if (carousel.length === 1) {
      setEmptied(true);
      const heading = document.querySelector<HTMLElement>("main h1, h1");
      if (heading) { if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1"); heading.focus(); }
    } else {
      refocus.current = true;
      goTo(Math.min(carousel.indexOf(item), carousel.length - 2));
    }
  }
  // Only the card the scroll settles on counts, not the ones a smooth scroll passes.
  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const width = stride();
      if (!width || !track.current) return;
      const at = Math.round(track.current.scrollLeft / width);
      if (at >= 0 && at < carousel.length) setIndex(at);
    }, SCROLL_SETTLE_MS);
  };

  return (
    <aside className="dashboard-announcements" aria-label="For you" aria-roledescription={carousel.length > 1 ? "carousel" : undefined}
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false); }}>
      <div ref={track} className="dashboard-announcements-track" onScroll={onScroll} onPointerDown={takeOver} onWheel={takeOver} onTouchStart={takeOver}>
        {carousel.map((item, at) => {
          const tone = item.bank ? tones[item.bank] : undefined;
          const icon = item.tip ? <span className="course-icon dashboard-announcement-face" aria-hidden="true"><HelperFace size={30} /></span>
            : tone ? <CourseIcon tone={tone} /> : <span className="course-icon" aria-hidden="true">{item.kind === "annual" ? <CalendarCheck weight="bold" /> : <Sparkle weight="fill" />}</span>;
          const cta = item.cta;
          const offscreen = at !== index;
          return (
            <div key={item.id} className="dashboard-announcement" data-subject-tone={tone} data-kind={item.kind}
              role={carousel.length > 1 ? "group" : undefined} aria-roledescription={carousel.length > 1 ? "slide" : undefined} aria-label={carousel.length > 1 ? `${at + 1} of ${carousel.length}` : undefined}
              aria-hidden={offscreen || undefined} inert={offscreen || undefined}>
              {icon}
              <div className="dashboard-announcement-copy">
                <p className="dashboard-announcement-eyebrow">{item.eyebrow}</p>
                <strong>{item.title}</strong>
                {item.body ? <span>{item.body}</span> : null}
                {item.progress ? <i className="dashboard-announcement-progress" aria-hidden="true"><b style={{ width: `${item.progress.total ? Math.max(item.progress.done ? 2 : 0, Math.round((100 * item.progress.done) / item.progress.total)) : 0}%` }} /></i> : null}
              </div>
              <div className="dashboard-announcement-actions">
                {item.examChoices ? savedMonth ? <span className="dashboard-announcement-saved">Saved: {monthLabel(savedMonth)}</span> : (
                  <span className="dashboard-announcement-exam">
                    <select aria-label="Exam month" value={examMonth} onChange={(event) => setExamMonth(event.target.value)}>
                      {item.examChoices.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
                    </select>
                    <button type="button" className="button primary" onClick={() => void saveExam(item)}>{examSaveFailed ? "Try again" : "Save"}</button>
                    {examSaveFailed ? <span className="dashboard-announcement-error" role="alert">Couldn&apos;t save. Try again.</span> : null}
                  </span>
                ) : "action" in cta
                  ? <button type="button" className="button primary" onClick={(event) => { log("announcement_click", item, "primary"); window.dispatchEvent(new CustomEvent<PepperOpenDetail>(PEPPER_OPEN_EVENT, { detail: { question: null, opener: event.currentTarget } })); }}>{cta.label}</button>
                  : <Link transitionTypes={PAGE_NAVIGATION} className="button primary" href={cta.href} onClick={() => log("announcement_click", item, "primary")}>{cta.label} <ArrowRight weight="bold" aria-hidden="true" /></Link>}
                {item.secondary ? <Link transitionTypes={PAGE_NAVIGATION} className="dashboard-announcement-secondary" href={item.secondary.href} onClick={() => log("announcement_click", item, "secondary")}>{item.secondary.label}</Link> : null}
              </div>
              {item.pinned ? null : <button type="button" className="dashboard-announcement-dismiss" aria-label={item.tip === "exam_ask" ? "Not now" : `Dismiss: ${item.title}`} title={item.tip === "exam_ask" ? "Not now" : undefined} onClick={() => dismiss(item)}><X weight="bold" aria-hidden="true" /></button>}
            </div>
          );
        })}
      </div>
      {line ? (
        // A question (exam month) gets its full label above controls that wrap, and the error below; news stays one line.
        <div className="dashboard-update-line" data-kind={line.kind} data-form={line.examChoices ? "" : undefined}>
          <span className="dashboard-update-eyebrow">{line.eyebrow}</span>
          {line.examChoices
            ? <label className="dashboard-update-label" htmlFor={savedMonth ? undefined : examFieldId}>{line.title}</label>
            : <span className="dashboard-update-title" title={line.title}>{line.title}</span>}
          {line.examChoices ? savedMonth ? <span className="dashboard-announcement-saved dashboard-update-controls">Saved: {monthLabel(savedMonth)}</span> : (
            <span className="dashboard-announcement-exam dashboard-update-controls">
              <select id={examFieldId} value={examMonth} onChange={(event) => setExamMonth(event.target.value)}>
                {line.examChoices.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
              </select>
              <button type="button" className="dashboard-update-cta" onClick={() => void saveExam(line)}>{examSaveFailed ? "Try again" : "Save"}</button>
            </span>
          ) : "action" in line.cta
            ? <button type="button" className="dashboard-update-cta" onClick={(event) => { log("announcement_click", line, "primary"); window.dispatchEvent(new CustomEvent<PepperOpenDetail>(PEPPER_OPEN_EVENT, { detail: { question: null, opener: event.currentTarget } })); }}>{line.cta.label} <ArrowRight weight="bold" aria-hidden="true" /></button>
            : <Link transitionTypes={PAGE_NAVIGATION} className="dashboard-update-cta" href={line.cta.href} onClick={() => log("announcement_click", line, "primary")}>{line.cta.label} <ArrowRight weight="bold" aria-hidden="true" /></Link>}
          <button type="button" className="dashboard-announcement-dismiss" aria-label={line.tip === "exam_ask" ? "Not now" : `Dismiss: ${line.title}`} title={line.tip === "exam_ask" ? "Not now" : undefined} onClick={() => dismiss(line)}><X weight="bold" aria-hidden="true" /></button>
          {examSaveFailed && line.examChoices ? <span className="dashboard-announcement-error" role="alert">Couldn&apos;t save. Try again.</span> : null}
        </div>
      ) : null}
      {carousel.length > 1 ? (
        <div className="dashboard-announcements-nav">
          {carousel.map((item, at) => <button key={item.id} type="button" className="dashboard-announcements-dot" aria-label={`Show update ${at + 1} of ${carousel.length}`} aria-current={at === index || undefined} onClick={() => { takeOver(); goTo(at); }} />)}
          {!reducedMotion ? <button type="button" className="dashboard-announcements-pause" aria-label={auto ? "Pause updates" : "Play updates"} onClick={() => setAuto((on) => !on)}>{auto ? <Pause weight="fill" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}</button> : null}
        </div>
      ) : null}
    </aside>
  );
}

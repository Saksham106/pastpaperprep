"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { BookOpenText, X } from "@phosphor-icons/react";
import { IntentPrefetchLink } from "@/components/IntentPrefetchLink";
import type { CourseTone } from "@/components/CourseIcon";
import type { NotesCardLesson } from "@/lib/course-notes/group-lessons";
import type { NotesCardView } from "@/lib/notes-card";
import { trackProductEvent } from "@/lib/product-analytics";

const hiddenKey = (bank: string) => `ppp-notes-card-hidden:${bank}`;

// Closing the card hides it for the browser session. The server and hydration render it shown; the store then reads sessionStorage.
const hiddenListeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  hiddenListeners.add(listener);
  return () => { hiddenListeners.delete(listener); };
};
const readHidden = (bank: string) => {
  try {
    return window.sessionStorage.getItem(hiddenKey(bank)) === "1";
  } catch {
    return false;
  }
};

/** Whether the student closed the "Revise this topic" card for this bank this session. */
export function useNotesCardHidden(bank: string): boolean {
  return useSyncExternalStore(subscribe, () => readHidden(bank), () => false);
}

/**
 * Ref callback that runs `onSeen` once half the element is on screen, and only once per `key` in `sent` (the page's
 * shared set), so remounts and below-the-fold renders never count as views.
 */
function useSeenOnce(sent: Set<string> | undefined, key: string, onSeen: () => void) {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const onSeenRef = useRef(onSeen);
  useEffect(() => { onSeenRef.current = onSeen; });
  useEffect(() => () => observerRef.current?.disconnect(), []);
  return useCallback((node: Element | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!node || sent?.has(key)) return;
    const send = () => {
      if (sent?.has(key)) return;
      sent?.add(key);
      onSeenRef.current();
    };
    if (typeof IntersectionObserver === "undefined") { send(); return; }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
      observer.disconnect();
      send();
    }, { threshold: 0.5 });
    observer.observe(node);
    observerRef.current = observer;
  }, [sent, key]);
}

/**
 * "Revise this topic": the lessons for the picked subtopic or topic, above the bank's questions, after `frequency` (how
 * often the topic comes up) when there is one. Hidden for the session once closed.
 */
export function NotesTopicCard({ bank, tone, view, courseHref, sentViews, onClosed, frequency }: { bank: string; tone?: CourseTone; view: NotesCardView; courseHref: string; sentViews?: Set<string>; onClosed?: () => void; frequency?: ReactNode }) {
  const hidden = useNotesCardHidden(bank);
  const viewRef = useSeenOnce(sentViews, `notes_card:${view.key}`, () => trackProductEvent("notes_card_view", { bank, kind: view.kind, lessons: view.lessons.length }));
  if (hidden) return null;
  const close = () => {
    trackProductEvent("notes_card_dismiss", { bank, kind: view.kind });
    try {
      window.sessionStorage.setItem(hiddenKey(bank), "1");
    } catch {}
    hiddenListeners.forEach((listener) => listener());
    // The focused × is about to go: hand focus to something that stays.
    onClosed?.();
  };
  return (
    <section ref={viewRef} className={`notes-topic-card${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone} aria-label="Revise this topic">
      <span className="notes-topic-card-icon" aria-hidden="true"><BookOpenText weight="bold" /></span>
      <div>
        <p className="notes-topic-card-kicker">Revise this topic</p>
        {frequency}
        <div className="notes-topic-card-rows">
          {view.lessons.map((lesson) => <LessonRow key={lesson.href} lesson={lesson} onClick={() => trackProductEvent("notes_card_click", { bank, kind: view.kind, lesson: lesson.item })} />)}
          {view.more && <IntentPrefetchLink className="notes-topic-card-more" href={view.moreHref ?? courseHref} onClick={() => trackProductEvent("notes_card_click", { bank, kind: view.kind, lesson: "all" })}>{view.moreHref ? "All topic notes" : "All notes"} →</IntentPrefetchLink>}
        </div>
      </div>
      <button type="button" className="notes-topic-card-close" aria-label="Hide revision notes" onClick={close}><X aria-hidden="true" /></button>
    </section>
  );
}

function LessonRow({ lesson, onClick }: { lesson: NotesCardLesson; onClick: () => void }) {
  return (
    <IntentPrefetchLink className="notes-topic-card-row" href={lesson.href} onClick={onClick}>
      <span className="notes-topic-card-item">{lesson.item}</span>
      <strong>{lesson.title}</strong>
      <span className="notes-topic-card-meta">{lesson.minutes} min · worked examples and checks</span>
    </IntentPrefetchLink>
  );
}

/** "Unsure why? Revise …": the question's lesson, under its revealed answer. */
export function AnswerReviseLink({ bank, tone, href, label, lesson, questionId, sentViews }: { bank: string; tone?: CourseTone; href: string; label: string; lesson?: NotesCardLesson; questionId: string; sentViews?: Set<string> }) {
  const viewRef = useSeenOnce(sentViews, `answer_revise:${questionId}`, () => trackProductEvent("answer_revise_view", { bank, lesson: lesson?.item }));
  return (
    <IntentPrefetchLink ref={viewRef} className={`answer-revise${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone} href={href} onClick={() => trackProductEvent("answer_revise_click", { bank, lesson: lesson?.item })}>
      <span className="notes-topic-card-icon" aria-hidden="true"><BookOpenText weight="bold" /></span>
      <span className="answer-revise-text">Unsure why? <strong>Revise {lesson ? `${lesson.item} ${lesson.title}` : label}</strong>{lesson ? ` · ${lesson.minutes} min` : ""}</span>
      <span className="answer-revise-go">Open notes →</span>
    </IntentPrefetchLink>
  );
}

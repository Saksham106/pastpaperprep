"use client";

import { useEffect, useSyncExternalStore } from "react";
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

/** "Revise this topic": the lessons for the picked subtopic or topic, above the bank's questions. Hidden for the session once closed. */
export function NotesTopicCard({ bank, tone, view, courseHref }: { bank: string; tone?: CourseTone; view: NotesCardView; courseHref: string }) {
  const hidden = useSyncExternalStore(subscribe, () => readHidden(bank), () => false);
  useEffect(() => {
    if (!hidden) trackProductEvent("notes_card_view", { bank, kind: view.kind, lessons: view.lessons.length });
    // Once per filter choice, not per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, view.key, hidden]);
  if (hidden) return null;
  const close = () => {
    trackProductEvent("notes_card_dismiss", { bank, kind: view.kind });
    try {
      window.sessionStorage.setItem(hiddenKey(bank), "1");
    } catch {}
    hiddenListeners.forEach((listener) => listener());
  };
  return (
    <section className={`notes-topic-card${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone} aria-label="Revise this topic">
      <span className="notes-topic-card-icon" aria-hidden="true"><BookOpenText weight="bold" /></span>
      <div>
        <p className="notes-topic-card-kicker">Revise this topic</p>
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
export function AnswerReviseLink({ bank, tone, href, label, lesson }: { bank: string; tone?: CourseTone; href: string; label: string; lesson?: NotesCardLesson }) {
  return (
    <IntentPrefetchLink className={`answer-revise${tone ? ` course-tone-${tone}` : ""}`} data-subject-tone={tone} href={href} onClick={() => trackProductEvent("answer_revise_click", { bank, lesson: lesson?.item })}>
      <span className="notes-topic-card-icon" aria-hidden="true"><BookOpenText weight="bold" /></span>
      <span className="answer-revise-text">Unsure why? <strong>Revise {lesson ? `${lesson.item} ${lesson.title}` : label}</strong>{lesson ? ` · ${lesson.minutes} min` : ""}</span>
      <span className="answer-revise-go">Open notes →</span>
    </IntentPrefetchLink>
  );
}

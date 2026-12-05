"use client";

import { useEffect, useMemo, useState } from "react";
import { routePapers, type CourseRouteSelection } from "@/lib/course-route";
import type { UnifiedQuestion } from "@/lib/questions";
import { frequencyLabel, frequencySentence, measureFrequency, papersInView, type FrequencySentence, type TopicFrequencyData } from "@/lib/topic-frequency";
import { useNotesCardHidden } from "@/components/NotesTopicCard";

const isFrequencyData = (body: unknown): body is TopicFrequencyData =>
  Array.isArray((body as TopicFrequencyData | null)?.papers)
  && (body as TopicFrequencyData).papers.every((paper) => typeof paper?.paper === "string" && Array.isArray(paper.sittings) && paper.sittings.every(Array.isArray));

// One request per bank per page view, shared by every render that asks.
const requests = new Map<string, Promise<TopicFrequencyData | null>>();
function loadFrequency(bank: string): Promise<TopicFrequencyData | null> {
  let request = requests.get(bank);
  if (!request) {
    request = fetch(`/api/topic-frequency/${encodeURIComponent(bank)}`)
      .then((response) => response.ok ? response.json() : null)
      .then((body: unknown) => isFrequencyData(body) ? body : null)
      .catch(() => null);
    requests.set(bank, request);
  }
  return request;
}

/**
 * "On almost every paper. About 6 marks on Paper 2 and 16 on Paper 4." for the one topic or subtopic picked, on the
 * ticked paper or the route's papers. Fetches the bank's paper list only once a single topic is picked. `questions`
 * is null until the bank's full index has loaded: a partial list would undercount, so nothing shows until then.
 */
export function useTopicFrequency(bank: string | undefined, questions: readonly UnifiedQuestion[] | null, filters: { topics?: string[]; subtopics?: string[]; papers?: string[]; components?: string[] }, route: CourseRouteSelection): FrequencySentence | null {
  const label = frequencyLabel(filters);
  const wanted = Boolean(bank && label);
  const [loaded, setLoaded] = useState<{ bank: string; data: TopicFrequencyData | null } | null>(null);
  useEffect(() => {
    if (!wanted || !bank) return;
    let live = true;
    loadFrequency(bank).then((data) => { if (live) setLoaded({ bank, data }); });
    return () => { live = false; };
  }, [bank, wanted]);
  const topic = label && "topic" in label ? label.topic : undefined;
  const subtopic = label && "subtopic" in label ? label.subtopic : undefined;
  const papers = filters.papers;
  const components = filters.components;
  return useMemo(() => {
    const data = loaded?.bank === bank ? loaded?.data : null;
    if (!bank || !questions || !data?.papers.length || (!topic && !subtopic)) return null;
    const inView = papersInView(data, papers, routePapers(bank, route), components);
    return frequencySentence(measureFrequency(data, questions, topic ? { topic } : { subtopic: subtopic! }, inView));
  }, [loaded, bank, questions, topic, subtopic, papers, components, route]);
}

/** The sentence itself; the exact counts show on hover. */
export function TopicFrequencyLine({ sentence, className = "topic-frequency" }: { sentence: FrequencySentence; className?: string }) {
  return <p className={className} title={sentence.detail}><strong>{sentence.lead}</strong>{sentence.marks ? ` ${sentence.marks}` : ""}<span className="sr-only"> {sentence.detail}.</span></p>;
}

/** Under the result count when the "Revise this topic" card can't carry the line: no notes for it, or the card was closed. */
export function TopicFrequencyFallback({ bank, sentence, cardShown }: { bank: string; sentence: FrequencySentence | null; cardShown: boolean }) {
  const hidden = useNotesCardHidden(bank);
  if (!sentence || (cardShown && !hidden)) return null;
  return <TopicFrequencyLine sentence={sentence} className="topic-frequency topic-frequency-plain" />;
}

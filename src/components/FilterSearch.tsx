"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { filterCodes, groupByParent, searchFilterOptions, subtopicParents } from "@/lib/filter-search";
import { getControlledSubtopics } from "@/lib/taxonomy-router";
import { formatMathsPickerLabel, formatPublicLabel } from "@/lib/presentation";

type SearchKey = "topics" | "subtopics" | "years";

/** The label a filter option shows in the panel (the same text as the full list). */
function optionLabel(value: string, bank?: string): string {
  return formatPublicLabel(bank === "igcse" || bank === "igcse-additional" ? formatMathsPickerLabel(bank, value) : value);
}

/**
 * "Search filters" box for the bank page's Filters panel. While it holds a query, the panel shows only
 * the matching topics, subtopics (every one, under its parent topic, even when subtopics are collapsed)
 * and years; otherwise it shows `children`, the normal panel, untouched. Its query lives here so typing
 * only re-renders this panel, not the question list.
 */
export function FilterSearch({ bank, topics, subtopics, earlier, years, selected, onToggle, questions, children }: {
  bank: string;
  topics: readonly string[];
  subtopics: readonly string[];
  earlier: readonly string[];
  years: readonly string[];
  selected: { topics: readonly string[]; subtopics: readonly string[]; years: readonly string[] };
  onToggle: (key: SearchKey, value: string) => void;
  questions: readonly { primaryTopic?: string; subtopics: readonly string[] }[];
  children: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const searching = query.trim().length > 0;

  const matches = useMemo(() => {
    if (!searching) return null;
    const item = (value: string, label: string) => ({ value, texts: [label, ...(value.startsWith("earlier-only:") ? [] : [value]), ...filterCodes(bank, value)] });
    const { topicHits, subtopicHits, earlierHits, yearHits } = searchFilterOptions(query, {
      topicHits: topics.map((value) => item(value, optionLabel(value))),
      subtopicHits: subtopics.map((value) => item(value, optionLabel(value, bank))),
      earlierHits: earlier.map((value) => item(value, optionLabel(value, bank))),
      yearHits: years.map((value) => item(value, value)),
    });
    const parents = subtopicParents(bank, topics, subtopicHits, questions, (topic) => getControlledSubtopics(bank, topic));
    return {
      topics: topicHits,
      subtopicGroups: groupByParent(subtopicHits, parents, topics),
      earlier: earlierHits,
      years: yearHits,
      count: topicHits.length + subtopicHits.length + earlierHits.length + yearHits.length,
    };
  }, [searching, query, bank, topics, subtopics, earlier, years, questions]);

  const clear = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  // One Escape policy for the panel: while the box holds a query, Escape anywhere inside the panel
  // (the box or a result) clears it; only an empty box lets Escape through to close the mobile sheet.
  // It listens on the document in the capture phase, ahead of the sheet's own document listener and of
  // React's (the app's React root is the document, so stopping a React event can't hold the sheet's).
  const hasQuery = query.length > 0;
  useEffect(() => {
    if (!hasQuery) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const panel = boxRef.current?.parentElement;
      if (event.key !== "Escape" || !panel || !(event.target instanceof Node) || !panel.contains(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setQuery("");
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [hasQuery]);

  const row = (groupLabel: string, key: SearchKey, value: string, label: string) => (
    <label key={value}>
      <input aria-label={`${groupLabel}: ${label}`} type="checkbox" checked={selected[key].includes(value)} onChange={() => onToggle(key, value)} />
      <span>{label}</span>
    </label>
  );

  const group = (groupLabel: string, key: SearchKey, values: readonly string[], labelBank?: string) => values.length > 0 && (
    <div className="filter-group" role="group" aria-labelledby={`${id}-${groupLabel.replace(/\W+/g, "-")}`}>
      <h3 id={`${id}-${groupLabel.replace(/\W+/g, "-")}`}>{groupLabel}</h3>
      <div className="filter-options">{values.map((value) => row(groupLabel, key, value, optionLabel(value, labelBank)))}</div>
    </div>
  );

  return <>
    <div ref={boxRef} className="filter-search">
      <MagnifyingGlass aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search filters"
        aria-label="Search filters"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      {query && <button className="filter-search-clear" type="button" aria-label="Clear filter search" onClick={clear}><X aria-hidden="true" /></button>}
    </div>
    <p className="sr-only" role="status" aria-live="polite">{matches ? (matches.count ? `${matches.count} matching filter${matches.count === 1 ? "" : "s"}` : "No matching filters") : ""}</p>
    {matches ? <div className="filter-search-results">
      {group("Topics", "topics", matches.topics)}
      {matches.subtopicGroups.length > 0 && <div className="filter-group" role="group" aria-labelledby={`${id}-subtopics`}>
        <h3 id={`${id}-subtopics`}>Subtopics</h3>
        {matches.subtopicGroups.map(({ topic, values }, index) => {
          const parentId = `${id}-parent-${index}`;
          return <div key={topic ?? "other"} className="filter-search-parent" role="group" aria-labelledby={topic ? parentId : undefined}>
            {topic && <p id={parentId} className="filter-search-parent-name">{optionLabel(topic)}</p>}
            <div className="filter-options">{values.map((value) => row("Subtopics", "subtopics", value, optionLabel(value, bank)))}</div>
          </div>;
        })}
      </div>}
      {group("Earlier syllabus", "subtopics", matches.earlier, bank)}
      {group("Years", "years", matches.years)}
      {matches.count === 0 && <div className="filter-search-empty">
        <p>No filters match “{query.trim()}”.</p>
        <button className="text-button" type="button" onClick={clear}>Clear search</button>
      </div>}
    </div> : children}
  </>;
}

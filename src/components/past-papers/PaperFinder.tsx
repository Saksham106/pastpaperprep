"use client";

import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';
import { matchPapers, paperHref, paperName, parsePaperQuery, shortSession, slashCode, type PaperRef } from '@/lib/past-paper-catalog';
import { trackProductEvent } from '@/lib/product-analytics';
import { searchQuery, useSettledSearch } from '@/lib/search-analytics';
import styles from './PaperFinder.module.css';

export type FinderSubject = { name: string; code: string; href: string };
type Props = { mode: 'papers'; papers: readonly PaperRef[] } | { mode: 'subjects'; subjects: readonly FinderSubject[] };
type Option = { href: string; label: string; detail?: string };

function papersFor(papers: readonly PaperRef[], q: string): Option[] {
  return matchPapers(papers, parsePaperQuery(q), 6).map(p => ({ href: paperHref(p), label: `${paperName(p)} · ${shortSession(p.session)} ${p.year}` }));
}
function subjectsFor(subjects: readonly FinderSubject[], q: string): Option[] {
  const query = parsePaperQuery(q);
  const text = q.trim().toLowerCase();
  const paperDetails = Object.keys(query).some(key => key !== 'code');
  // Every word in any order, against the name and the page slug, so "ai sl" finds Math AI SL and "chem hl" Chemistry HL.
  const words = text.replace(/[-_/]+/g, ' ').split(' ').filter(Boolean);
  const matches = (s: FinderSubject) => {
    const haystack = `${s.name} ${s.href}`.toLowerCase().replace(/[-_/]+/g, ' ');
    return s.name.toLowerCase().includes(text) || (words.length > 0 && words.every(word => haystack.includes(word)));
  };
  return subjects.filter(s => matches(s) || s.code === query.code).slice(0, 6).map(s =>
    s.code === query.code && paperDetails ? { href: `${s.href}?q=${encodeURIComponent(q.trim())}`, label: s.name, detail: `Find ${q.trim()}` } : { href: s.href, label: s.name });
}

/** The example code shown in the box: the subject's own newest May/June Paper 1 for A Level, else the IGCSE classic. */
export function exampleCode(papers: readonly PaperRef[]): string {
  const aLevel = papers.filter(p => p.qualification === 'Cambridge A Level' && p.sessionCode === 's').sort((a, b) => b.year - a.year || a.component.localeCompare(b.component));
  return (aLevel[0] && slashCode(aLevel[0])) ?? '0580/42/M/J/24';
}

/** Search box for a subject or a paper code. Suggestions are plain links; Enter opens the highlighted one. */
export function PaperFinder(props: Props) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const handed = new URLSearchParams(window.location.search).get('q');
    // The hub hands paper codes over in ?q=; read it once after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (handed) { setQ(handed.slice(0, 120)); setOpen(true); }
  }, []);
  const ready = open && q.trim().length >= 2;
  const example = props.mode === 'papers' ? exampleCode(props.papers) : '0580/42/M/J/24';
  const options = !ready ? [] : props.mode === 'papers' ? papersFor(props.papers, q) : subjectsFor(props.subjects, q);
  const current = Math.min(active, Math.max(options.length - 1, 0));
  const optionId = (i: number) => `${id}-option-${i}`;
  const settle = useSettledSearch('past_papers', q, ready ? options.length : null, { mode: props.mode });
  function commit(option: Option | undefined) {
    settle();
    trackProductEvent('past_paper_search', { found: !!option, query: searchQuery(q) });
    if (option) router.push(option.href);
  }
  return <div className={styles.finder}>
    <label className={styles.box}>
      <MagnifyingGlass aria-hidden="true" />
      <input
        role="combobox" aria-label="Find a paper" aria-expanded={options.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={options.length ? optionId(current) : undefined}
        type="search" autoComplete="off" spellCheck={false} maxLength={120} value={q}
        placeholder={props.mode === 'papers' ? `Paper code, e.g. ${example}` : 'Subject or paper code'}
        onChange={event => { setQ(event.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' && options.length) { event.preventDefault(); setActive((current + 1) % options.length); }
          else if (event.key === 'ArrowUp' && options.length) { event.preventDefault(); setActive((current - 1 + options.length) % options.length); }
          else if (event.key === 'Enter' && ready) { event.preventDefault(); commit(options[current]); }
          else if (event.key === 'Escape') { setQ(''); setActive(0); setOpen(false); }
        }}
      />
    </label>
    <div className={styles.popover} hidden={!ready}>
      <div role="listbox" id={`${id}-list`} aria-label="Matching papers">
        {options.map((option, i) => <a key={option.href} id={optionId(i)} role="option" aria-selected={i === current} href={option.href} className={styles.option} onMouseEnter={() => setActive(i)} onMouseDown={event => event.preventDefault()} onClick={event => { event.preventDefault(); commit(option); }}>
          <span>{option.label}</span>{option.detail && <small>{option.detail}</small>}
        </a>)}
      </div>
      {ready && !options.length && <p className={styles.empty}>{props.mode === 'papers' ? `No paper matches. Try ${example}.` : `No match. Try a subject or ${example}.`}</p>}
    </div>
  </div>;
}

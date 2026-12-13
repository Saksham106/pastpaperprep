import Link from 'next/link';
import { IntentPrefetchLink } from '@/components/IntentPrefetchLink';
import { ArrowDown, ArrowLeft, ArrowRight } from '@phosphor-icons/react/dist/ssr';
import { notesTopicLinksForBank } from '@/lib/course-notes/group-lessons';
import { courseToneForBank } from '@/components/CourseIcon';
import { JsonLd } from '@/components/JsonLd';
import type { PaperReaderConfig } from '@/lib/paper-reader-config';
import { chipLabel, paperHref, paperName, paperNumberSlug, paperOption, qualificationOfBank, sessionRank, shortSession, subjectSlugForBank } from '@/lib/past-paper-catalog';
import type { PaperView } from '@/lib/past-paper-pages';
import { archiveQuestions, paperTopicHref, paperTopicSummary, questionPages, type PaperTopic } from '@/lib/paper-question-links';
import { breadcrumbJsonLd, formatDuration, paperCodes, paperCopy, paperCourseTitle, paperJsonLd, subjectSearchName } from '@/lib/past-paper-seo';
import type { WholePaperSummary } from '@/lib/whole-paper-types';
import ExplanationPanel from '@/components/ExplanationPanel';
import { paperThreshold, paperTopicMarks, type ComponentThreshold } from '@/lib/past-paper-insights';
import { STATUS_TOPIC } from '@/lib/question-filter';
import { PaperWorkspace } from './PaperWorkspace';
import { CopyWorkedAnswerLink, WorkedAnswerHashOpener } from './WorkedAnswerLinks';
import { withKeyErrata } from '@/lib/mcq-key-errata';
import shell from './PastPaperPages.module.css';
import styles from './PastPaperPaperPage.module.css';

const QUALIFICATION = { igcse: { name: 'Cambridge IGCSE', path: '/past-papers/igcse' }, ib: { name: 'IB', path: '/past-papers/ib' }, 'a-level': { name: 'Cambridge A Level', path: '/past-papers/a-level' }, cbse: { name: 'CBSE', path: '/past-papers/cbse' } } as const;
const sessionKey = (p: WholePaperSummary) => p.year * 10 + sessionRank(p.session);
/** Short chip text: "42" for IGCSE, "P2 TZ1" for IB. */
const isCambridge = (p: WholePaperSummary) => p.qualification === 'Cambridge IGCSE' || p.qualification === 'Cambridge A Level';
const shortName = (p: WholePaperSummary) => isCambridge(p) ? p.component : paperName(p).replace('Paper ', 'P');

/** The same paper number in the nearest earlier or later session, preferring the same variant. */
function neighbour(all: readonly WholePaperSummary[], p: WholePaperSummary, direction: 1 | -1): WholePaperSummary | undefined {
  const candidates = all.filter(o => o.paper === p.paper && paperOption(o) === paperOption(p) && Math.sign(sessionKey(o) - sessionKey(p)) === direction);
  if (!candidates.length) return undefined;
  const nearest = direction === 1 ? Math.min(...candidates.map(sessionKey)) : Math.max(...candidates.map(sessionKey));
  const session = candidates.filter(o => sessionKey(o) === nearest);
  return session.find(o => o.variant === p.variant) ?? session.sort((a, b) => chipLabel(a).localeCompare(chipLabel(b), undefined, { numeric: true }))[0];
}

function ChipRow({ label, papers, current, text }: { label: string; papers: WholePaperSummary[]; current?: string; text: (p: WholePaperSummary) => string }) {
  return <nav aria-label={label} className={styles.chipRow}><h3>{label}</h3><div className={styles.pill}>{papers.map(p => <IntentPrefetchLink key={p.id} href={paperHref(p)} aria-current={p.id === current ? 'page' : undefined}>{text(p)}</IntentPrefetchLink>)}</div></nav>;
}

function TopicButton({ href, topic }: { href: string; topic: PaperTopic }) {
  const questions = topic.numbers.map(n => `Q${n}`).join(', ');
  return <IntentPrefetchLink className={styles.topic} href={href} title={`Practise ${topic.topic} (${questions} in this paper)`}>{topic.topic}<ArrowRight aria-hidden="true" weight="bold" /></IntentPrefetchLink>;
}

const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

/** One plain sentence: size of the paper and where its marks are. Only for a complete question list
 * (completeInventory), so the counts and shares are of the whole paper, not of a partial import. */
function GlanceSentence({ questions, maxMarks }: { questions: NonNullable<PaperView['questions']>; maxMarks: number }) {
  const { topics } = paperTopicMarks(questions);
  if (!topics.length) return null;
  const top = topics.slice(0, 3).map(t => `${t.topic} (${t.marks} ${t.marks === 1 ? 'mark' : 'marks'}, ${percent(t.marks, maxMarks)})`);
  const lead = `${questions.length} questions, ${maxMarks} marks, across ${topics.length} ${topics.length === 1 ? 'topic' : 'topics'}.`;
  return <p>{lead} Most marks: {top.length > 1 ? `${top.slice(0, -1).join(', ')} and ${top.at(-1)}` : top[0]}.</p>;
}

function ThresholdTable({ threshold }: { threshold: ComponentThreshold }) {
  return <figure className={styles.thresholds}>
    <table>
      <caption>Grade thresholds, {threshold.series} (out of {threshold.maxMark})</caption>
      <thead><tr>{threshold.headings.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody><tr>{threshold.values.map((v, i) => <td key={threshold.headings[i]}>{v ?? '–'}</td>)}</tr></tbody>
    </table>
    <figcaption>Source: <a href={threshold.sourceUrl} rel="noopener">Cambridge grade threshold table</a>. A dash means that grade isn&rsquo;t available on this paper.</figcaption>
  </figure>;
}

export function PastPaperPaperPage({ view }: { view: PaperView }) {
  const { bank, detail, all, practice } = view;
  const questions = view.questions ?? archiveQuestions(detail);
  const topics = practice ? paperTopicSummary(questions) : [];
  const RAIL_TOPICS = 4;
  const p = detail.summary;
  // The paper's own tier, and secondary-topic depth where a cited question is filed under the topic only as a secondary.
  const topicHref = (topic: string, freeTopics?: { main: ReadonlySet<string>; any: ReadonlySet<string> }) => paperTopicHref(bank.slug, topic, questions, { route: p.route, freeTopics });
  const subject = subjectSlugForBank(bank.slug);
  const name = subjectSearchName(bank);
  const insertLabel = detail.documents.insert?.label;
  const copy = paperCopy(bank, p, insertLabel);
  const path = paperHref(p);
  const qualification = QUALIFICATION[qualificationOfBank(bank.slug)];
  const label = paperName(p);
  const crumbs = [{ name: 'Past papers', path: '/past-papers' }, qualification, { name, path: `/past-papers/${subject}` }, { name: String(p.year), path: `/past-papers/${subject}/${p.year}` }, { name: label, path }];
  const sameSitting = all.filter(o => o.year === p.year && o.session === p.session);
  const variants = sameSitting.filter(o => o.paper === p.paper).sort((a, b) => chipLabel(a).localeCompare(chipLabel(b), undefined, { numeric: true }));
  // Suggest the student's own route: a Core paper lists Core and shared papers, an Extended paper Extended and shared.
  const otherRoute = p.route === 'Core' ? 'Extended' : p.route === 'Extended' ? 'Core' : null;
  const session = sameSitting.filter(o => o.paper !== p.paper && (!otherRoute || o.route !== otherRoute)).sort((a, b) => a.component.localeCompare(b.component, undefined, { numeric: true }) || a.variant.localeCompare(b.variant));
  const previous = neighbour(all, p, -1), next = neighbour(all, p, 1);
  const tz = /^tz[1-9]$/i.test(p.variant) ? p.variant.toUpperCase() : null;
  const facts = [p.route === 'Core' || p.route === 'Extended' ? p.route : null, p.durationMinutes !== null ? formatDuration(p.durationMinutes) : null, p.maxMarks !== null ? `${p.maxMarks} marks` : null, isCambridge(p) && /^\d$/.test(p.variant) ? `Variant ${p.variant}` : tz].filter((fact): fact is string => !!fact);
  const codes = paperCodes(bank, p);
  const reader: PaperReaderConfig = { id: p.id, title: copy.h1, subject: p.subject, syllabusCode: p.syllabusCode, qualification: p.qualification, sessionLabel: `${p.session} ${p.year}`, component: p.paper, paperName: label, variant: p.variant, durationMinutes: p.durationMinutes, maxMarks: p.maxMarks, sources: detail.sources, ...(insertLabel && detail.sources.insert ? { insertLabel } : {}), bankSlug: bank.slug, reportAvailable: p.reportAvailable, questionPages: questionPages(questions) };
  const reportTopics = [...new Set(detail.questions.flatMap(q => q.topics))];
  const freeSet = view.freeTopics ? { main: new Set(view.freeTopics.main), any: new Set(view.freeTopics.any) } : { main: new Set(reportTopics), any: new Set(reportTopics) };
  const topicHrefs = Object.fromEntries(reportTopics.map(topic => [topic, topicHref(topic, freeSet)]));
  const marking = p.reportAvailable && p.maxMarks !== null ? { id: p.id, version: detail.version, bankSlug: bank.slug, title: copy.h1, maxMarks: p.maxMarks, topicHrefs, questions: detail.documents?.markscheme ? withKeyErrata(bank.slug, p.id, detail.documents.markscheme.sha256, detail.questions) : detail.questions } : null;
  const paperNumber = p.paper.toUpperCase();
  const threshold = p.qualification === 'Cambridge IGCSE' ? paperThreshold(subject, p) : null;
  const worked = view.workedAnswers ?? [];
  const glance = view.complete && p.maxMarks !== null ? p.maxMarks : null;
  return <article className={`${shell.page} ${styles.page}`} data-subject-tone={courseToneForBank(bank)}>
    <JsonLd data={breadcrumbJsonLd(crumbs)} />
    <JsonLd data={paperJsonLd(bank, p, path, insertLabel)} />
    <nav aria-label="Breadcrumb" className={shell.crumbs}>
      <Link href="/past-papers">Past papers</Link><span aria-hidden="true">/</span>
      <Link href={qualification.path}>{qualification.name}</Link><span aria-hidden="true">/</span>
      <Link href={`/past-papers/${subject}`}>{name}</Link><span aria-hidden="true">/</span>
      <Link href={`/past-papers/${subject}/${p.year}`}>{p.year}</Link><span aria-hidden="true">/</span>
      <span>{label}</span>
    </nav>
    <header className={styles.head}>
      <p className={styles.eyebrow}>{isCambridge(p) ? `${p.qualification} · ${codes[0]}` : `IB Diploma · ${paperCourseTitle(bank, p)}`}</p>
      <h1>{copy.h1}</h1>
      <ul className={styles.facts} aria-label="Paper facts">{facts.map(fact => <li key={fact}>{fact}</li>)}</ul>
    </header>
    <PaperWorkspace reader={reader} marking={marking} bank={bank.slug} practice={practice} notesLinks={notesTopicLinksForBank(bank.slug)}>
      <section className={styles.box} aria-label="Related papers">
        {variants.length > 1 && <ChipRow label="Other variants" papers={variants} current={p.id} text={chipLabel} />}
        {session.length > 0 && <ChipRow label="Same session" papers={session} text={shortName} />}
        {(previous || next) && <nav aria-label={`Paper ${paperNumber} in other sessions`} className={styles.neighbours}>
          <h3>Paper {paperNumber} · other sessions</h3>
          <div>{previous ? <IntentPrefetchLink href={paperHref(previous)} aria-label={`Previous: ${shortSession(previous.session)} ${previous.year} ${paperName(previous)}`}><ArrowLeft aria-hidden="true" weight="bold" /><span><b>{shortSession(previous.session)} {previous.year}</b>{previous.component !== p.component && <small>{paperName(previous)}</small>}</span></IntentPrefetchLink> : <span />}
            {next ? <IntentPrefetchLink eager href={paperHref(next)} className={styles.next} aria-label={`Next: ${shortSession(next.session)} ${next.year} ${paperName(next)}`}><span><b>{shortSession(next.session)} {next.year}</b>{next.component !== p.component && <small>{paperName(next)}</small>}</span><ArrowRight aria-hidden="true" weight="bold" /></IntentPrefetchLink> : <span />}</div>
        </nav>}
        <div className={styles.more}><IntentPrefetchLink href={`/past-papers/${subject}/${p.year}`}>All {p.year} papers</IntentPrefetchLink><IntentPrefetchLink href={`/past-papers/${subject}/${paperNumberSlug(p.paper)}`}>Every Paper {paperNumber}</IntentPrefetchLink></div>
      </section>
      {practice && <section className={styles.box} aria-labelledby="rail-practice">
        <div>
          <h3 id="rail-practice">Practise these topics</h3>
          {topics.length > 0 && <div className={styles.topicList}>{topics.slice(0, RAIL_TOPICS).map(t => <TopicButton key={t.topic} href={topicHref(t.topic)} topic={t} />)}</div>}
        </div>
        <div className={styles.more}>
          {topics.length > RAIL_TOPICS && <a href="#paper-questions">All {topics.length} topics <ArrowDown aria-hidden="true" weight="bold" /></a>}
          <IntentPrefetchLink href={`/banks/${bank.slug}?paper=${encodeURIComponent(String(parseInt(p.paper, 10)))}`}>All Paper {paperNumber} questions by topic</IntentPrefetchLink>
        </div>
      </section>}
    </PaperWorkspace>
    {(glance !== null || threshold) && <section className={styles.questions} aria-labelledby="paper-glance">
      <h2 id="paper-glance">At a glance</h2>
      {glance !== null && <GlanceSentence questions={questions} maxMarks={glance} />}
      {threshold && <ThresholdTable threshold={threshold} />}
    </section>}
    {questions.length > 0 && <section className={styles.questions} aria-labelledby="paper-questions">
      <h2 id="paper-questions">{topics.length ? 'Practise by topic' : 'What\u2019s in this paper'}</h2>
      {topics.length > 0 && <>
        <p>Pick a topic for more questions like it.</p>
        <div className={styles.topicList}>{topics.map(t => <TopicButton key={t.topic} href={topicHref(t.topic)} topic={t} />)}</div>
        <h3>Question by question</h3>
      </>}
      <p className={styles.count}>{view.complete ? `${questions.length} questions${p.maxMarks !== null ? ` · ${p.maxMarks} marks` : ''}` : p.questionCount > questions.length ? `${questions.length} of ${p.questionCount} questions listed` : `${questions.length} questions listed`}</p>
      <ol aria-label="Questions in this paper">{questions.map(q => <li key={q.id}><b>Q{q.number}</b><span>{q.topics.map((topic, i) => <span key={topic}>{i > 0 && ', '}{practice ? <IntentPrefetchLink href={topicHref(topic)}>{topic}</IntentPrefetchLink> : topic}</span>)}</span>{q.marks !== null && <em>{q.marks} {q.marks === 1 ? 'mark' : 'marks'}</em>}</li>)}</ol>
    </section>}
    {worked.length > 0 && <section className={`${styles.questions} ${styles.worked}`} aria-labelledby="worked-answers">
      <h2 id="worked-answers">{view.preview ? 'Worked answers: free preview' : 'Worked answers'}</h2>
      <p>{view.preview
        ? <>Step-by-step solutions to {worked.length} of this paper&rsquo;s questions, with the mark-scheme points each step earns. The rest are worked the same way in the {practice ? <IntentPrefetchLink href={`/banks/${bank.slug}`}>{name} question bank</IntentPrefetchLink> : `${name} question bank`}, with a plan.</>
        : 'Step-by-step solutions, with the mark-scheme points each step earns.'}</p>
      <WorkedAnswerHashOpener />
      {worked.map(w => <details key={w.number} id={`worked-q${w.number}`}>
        <summary><b>Q{w.number}</b><span>{w.topics.filter(t => !STATUS_TOPIC.test(t)).join(', ')}</span><em>{w.marks !== null && `${w.marks} ${w.marks === 1 ? 'mark' : 'marks'}`}</em><CopyWorkedAnswerLink number={w.number} bank={bank.slug} paper={p.id} /></summary>
        <ExplanationPanel explanation={w.explanation} texPayload />
      </details>)}
    </section>}
    <p className={styles.aliases}><span>Also listed as</span>{codes.join(' · ')}</p>
  </article>;
}

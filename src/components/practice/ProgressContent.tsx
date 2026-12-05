import Link from "next/link";
import { AccountPageHeader } from "@/components/AccountPageHeader";
import { getBank } from "@/lib/banks";
import { courseToneForBank } from "@/components/CourseIcon";
import { addDays, daysBetween, examMonthChoices, milestones, nextQuestionHref, weekStart, weeksToExams, WEEK_TARGET, type PracticeSummary } from "@/lib/practice-progress";
import { formatMarks, GRADE_LABELS } from "@/lib/practice-results";
import type { ProgressResults } from "@/lib/practice-results-server";
import { ResultBadge } from "@/components/practice/GradeControl";
import type { BankProgress, PracticePreferences } from "@/lib/practice-progress-server";
import { PracticeHeatMap } from "@/components/practice/PracticeHeatMap";
import { ProgressExamMonth, ProgressMilestonePaper, ProgressSwitches, ProgressView } from "@/components/practice/ProgressControls";
import styles from "@/components/practice/progress.module.css";

export type ProgressContentProps = {
  summary: PracticeSummary;
  preferences: PracticePreferences;
  /** Most recent banks with topic bars. */
  detailed: BankProgress[];
  /** Older banks, count only. */
  others: PracticeSummary["banks"];
  /** Banks in the student's plan; topic links into any other bank open its free questions. */
  includedBanks?: readonly string[];
  /** Results sections (right this week, topics to work on, recent practice); null when they couldn't load. */
  results?: ProgressResults | null;
};

const shortDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const pct = (done: number, total: number) => total > 0 ? Math.max(done > 0 ? 1.5 : 0, (100 * done) / total) : 0;

/** Practice per day from revealed answers only, with a range switch; a few all-time numbers sit beside it. */
function HeatMap({ summary }: { summary: PracticeSummary }) {
  const days = Object.entries(summary.perDay);
  const month = summary.today.slice(0, 7);
  const thisMonth = days.reduce((sum, [day, count]) => day.startsWith(month) ? sum + count : sum, 0);
  return (
    <div className={styles.heat}>
      <PracticeHeatMap perDay={summary.perDay} weekStarts={summary.weeks.map((week) => week.start)} today={summary.today} />
      <dl className={styles.heatStats}>
        <div><dt>Active days</dt><dd>{summary.activeDays}</dd></div>
        <div><dt>This month</dt><dd>{thisMonth}</dd></div>
        {summary.bestDay ? <div><dt>Best day</dt><dd>{summary.bestDay.count}<small> on {shortDate(summary.bestDay.day)}</small></dd></div> : null}
      </dl>
    </div>
  );
}

function BankSection({ progress, open, free }: { progress: BankProgress; open: boolean; free: boolean }) {
  return (
    <details className={styles.bank} data-subject-tone={progress.tone} open={open}>
      <summary>
        <span className={styles.bankName}><strong>{progress.name}</strong><span>{progress.practised} of {progress.questionCount} practised</span></span>
        <span className={styles.bankBar} aria-hidden="true"><i style={{ width: `${pct(progress.practised, progress.questionCount)}%` }} /></span>
      </summary>
      <ul className={styles.topics}>
        {progress.topics.map((row) => (
          <li key={row.topic}>
            <Link href={nextQuestionHref(progress.bank, row.topic, { free })}>{row.topic}</Link>
            <span className={styles.topicBar} aria-hidden="true"><i style={{ width: `${pct(row.done, row.total)}%` }} /></span>
            <span className={row.done === 0 ? styles.none : styles.count}>{row.done === 0 ? "none yet" : `${row.done} / ${row.total}`}</span>
          </li>
        ))}
      </ul>
      <Link className={styles.open} href={`/banks/${progress.bank}`}>Open {progress.name}</Link>
    </details>
  );
}

function relativeDay(day: string, today: string): string {
  const days = daysBetween(day, today);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : shortDate(day);
}

/** The streak tile's second line: freezes held, or that one covered last week. */
function streakNote(summary: PracticeSummary): string {
  if (summary.frozenWeeks.at(-1) === addDays(weekStart(summary.today), -7)) return `Freeze used last week · Best: ${summary.best}`;
  if (summary.freezes > 0) return `❄ ${summary.freezes} ${summary.freezes === 1 ? "freeze" : "freezes"} · Best: ${summary.best}`;
  return `Best: ${summary.best} · ${WEEK_TARGET} a week keeps it`;
}

function ResultsSections({ results, today }: { results: ProgressResults; today: string }) {
  return <>
    {results.weak.length > 0 && <section className={styles.section} aria-labelledby="progress-weak">
      <header><h2 id="progress-weak">Topics to work on</h2></header>
      <ul className={styles.resultList}>
        {results.weak.map((topic) => (
          <li key={`${topic.bank}:${topic.topic}`}>
            <span>{topic.topic} <small>· {topic.bankName}</small></span>
            <span className={styles.resultScore}>{topic.pepper ? `Pepper ${formatMarks(topic.pepper.earned)} / ${topic.pepper.available}` : `${topic.right} of ${topic.graded} right`}</span>
            {topic.retry > 0 ? <Link href={topic.href}>Retry {topic.retry}</Link> : <span aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </section>}
    {results.recent.length > 0 && <section className={styles.section} aria-labelledby="progress-recent">
      <header><h2 id="progress-recent">Recent practice</h2></header>
      <ul className={`${styles.resultList} ${styles.recent}`}>
        {results.recent.map((item) => (
          <li key={`${item.bank}:${item.questionId}`}>
            <Link href={item.href}>{item.topic ? `${item.topic} · ` : ""}{item.label} <small>· {relativeDay(item.day, today)}</small></Link>
            <span title={item.result ? GRADE_LABELS[item.result.grade].badge : "Practised"}><ResultBadge result={item.result} attempted /></span>
          </li>
        ))}
      </ul>
    </section>}
  </>;
}

/** /progress for a student who has practised: stats, a year heat map, banks with topic bars, milestones, switches. */
export function ProgressContent({ summary, preferences, detailed, others: olderBanks, includedBanks, results }: ProgressContentProps) {
  const others = olderBanks.map((bank) => ({ ...bank, info: getBank(bank.bank) })).filter((bank) => bank.info);
  const mostTopics = [...detailed].sort((a, b) => b.topics.filter((row) => row.done > 0).length / Math.max(1, b.topics.length) - a.topics.filter((row) => row.done > 0).length / Math.max(1, a.topics.length))[0];
  const list = milestones(summary, mostTopics ? { bankName: mostTopics.name, done: mostTopics.topics.filter((row) => row.done > 0).length, total: mostTopics.topics.length } : null)
    .filter((item) => preferences.streaksOn || !item.id.startsWith("streak"));
  const weeks = weeksToExams(preferences.examMonth, summary.today);

  return (
    <section className={styles.page}>
      <ProgressView practised />
      <AccountPageHeader title="Your progress" />
      <div className={styles.stats}>
        {preferences.streaksOn && <div><span className={styles.label}>Weekly streak</span><strong>{summary.streak} {summary.streak === 1 ? "week" : "weeks"}</strong><span>{streakNote(summary)}</span></div>}
        <div><span className={styles.label}>This week</span><strong>{summary.thisWeek} <small>/ {WEEK_TARGET}</small></strong><span>{summary.thisWeek >= WEEK_TARGET ? "Counted" : "Ends Sunday"}</span></div>
        {results?.rightThisWeek && <div><span className={styles.label}>Right this week</span><strong>{Math.round(results.rightThisWeek.rate * 100)}%</strong><span>of {results.rightThisWeek.graded} marked</span></div>}
        <div><span className={styles.label}>All time</span><strong>{summary.total.toLocaleString("en-US")}</strong><span>questions practised</span></div>
        <ProgressExamMonth month={preferences.examMonth} weeks={weeks} choices={examMonthChoices(summary.today)} available={preferences.available} />
      </div>

      {results && <ResultsSections results={results} today={summary.today} />}

      <section className={styles.section} aria-labelledby="progress-when">
        <header><h2 id="progress-when">When you practise</h2></header>
        <HeatMap summary={summary} />
      </section>

      <section className={styles.section} aria-labelledby="progress-banks">
        <header><h2 id="progress-banks">Your banks</h2></header>
        {detailed.map((progress, index) => <BankSection key={progress.bank} progress={progress} open={index === 0} free={Boolean(includedBanks && !includedBanks.includes(progress.bank))} />)}
        {others.map((bank) => (
          <Link key={bank.bank} className={styles.bankLink} data-subject-tone={courseToneForBank(bank.info!)} href={`/banks/${bank.bank}`}>
            <strong>{bank.info!.shortName}</strong><span>{bank.count} practised</span>
          </Link>
        ))}
      </section>

      <section className={styles.section} aria-labelledby="progress-milestones">
        <header><h2 id="progress-milestones">Milestones</h2></header>
        <ul className={styles.milestones}>
          {list.map((item) => (
            <li key={item.id} data-reached={item.reached || undefined}>
              <strong>{item.title}</strong>
              <span>{item.reached ? item.day ? shortDate(item.day) : item.detail : item.detail}</span>
            </li>
          ))}
          <ProgressMilestonePaper />
        </ul>
      </section>

      <ProgressSwitches streaksOn={preferences.streaksOn} suggestionsOn={preferences.suggestionsOn} available={preferences.available} />
    </section>
  );
}

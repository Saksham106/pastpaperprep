"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { CourseGroup } from "@/lib/course-notes/config";
import { toneOf } from "@/lib/course-notes/tone";
import { LessonSearch, type HomeItem } from "./LessonSearch";
import { LevelSwitch, useNotesLevel } from "./LevelSwitch";
import { useCourse } from "./notes-context";
import { createPersistedStore } from "./persisted-store";
import { useNotesProgress } from "./useNotesProgress";
import styles from "./course-notes.module.css";

/** `label`: the syllabus's own name for the topic number ("Structure 1"); absent, the page says "Topic n". */
type TopicInfo = { n: number; name: string; label?: string; href: string; cheatSheetHref: string; group?: string; core?: boolean };

function Row({ entry, done, next }: { entry: HomeItem; done: boolean; next: boolean }) {
  const { levels } = useCourse();
  const cls = [entry.level === levels.extension ? styles.ahl : "", next ? styles.next : "", entry.href ? "" : styles.unwritten].filter(Boolean).join(" ");
  const inner = (
    <>
      <span className={styles.n}>{entry.item}</span>
      <span>{entry.name}</span>
      {done ? <span className={styles.tick} aria-label="Understood">✓</span> : <span />}
      {next ? <span className={styles.tag}>Next up</span> : null}
      {entry.href ? null : <span className={styles.tag}>Not written yet</span>}
    </>
  );
  return (
    <li className={cls}>
      {entry.href ? <Link href={entry.href} aria-label={`${entry.item} ${entry.name}${done ? ", understood" : ""}`}>{inner}</Link> : <div className={styles.rowStatic}>{inner}</div>}
    </li>
  );
}

function TopicCard({ topic, items, level, shownIn, understood, next, open, onToggle, grouped }: { topic: TopicInfo; items: HomeItem[]; level: "base" | "extension"; shownIn: (entry: HomeItem) => boolean; understood: Set<string>; next?: HomeItem; open: boolean; onToggle: () => void; grouped: boolean }) {
  const { levels } = useCourse();
  const labels = levels.labels;
  const all = items.filter((entry) => entry.topic === topic.n);
  const shown = all.filter(shownIn);
  const sl = all.filter((entry) => entry.level === levels.base);
  const ahl = all.filter((entry) => entry.level === levels.extension);
  const done = shown.filter((entry) => understood.has(entry.item)).length;
  const headingId = `topic-${topic.n}-heading`;
  const bodyId = `topic-${topic.n}-body`;
  // In a grouped course an extension-only unit (IB History Paper 3) needs no level labels: every row is HL.
  const labelled = level === "extension" && !levels.single && !(grouped && !sl.length);
  return (
    <section className={`${styles.topic} ${open ? styles.open : ""}`} style={{ "--tone": `var(--t${toneOf(topic.n)})`, "--tone-ink": `var(--t${toneOf(topic.n)}-ink)` } as CSSProperties} aria-labelledby={headingId}>
      <div className={styles.head}>
        <div className={styles.tn}>{topic.label ? topic.label.toUpperCase() : <>TOPIC {topic.n}</>}</div>
        <h2 id={headingId}><Link href={topic.href}>{topic.name}</Link></h2>
        <div className={styles.dots} aria-hidden="true">
          {shown.map((entry) => (
            <i key={entry.item} className={`${entry.level === levels.extension ? styles.ahlDot : ""} ${understood.has(entry.item) ? styles.doneDot : entry.item === next?.item ? styles.nextDot : ""}`} />
          ))}
        </div>
        <div className={styles.count}>{done} of {shown.length} understood</div>
        <div className={styles.links}>
          <Link href={topic.href}>Topic page →</Link>
          <Link href={topic.cheatSheetHref}>Cheat sheet</Link>
        </div>
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          <span className={styles.srOnly}>{open ? "Collapse" : "Expand"} {topic.name}</span>
        </button>
      </div>
      <div className={styles.body} id={bodyId}>
        {labelled ? <div className={`${styles.label} ${styles.labelSl}`}>{`● ${labels.base.toUpperCase()} AND ${labels.extension.toUpperCase()}`}</div> : null}
        <ol className={styles.rows}>
          {sl.map((entry) => <Row key={entry.item} entry={entry} done={understood.has(entry.item)} next={entry.item === next?.item} />)}
        </ol>
        {level === "extension" && !levels.single ? (
          <>
            {labelled ? <div className={`${styles.label} ${styles.labelHl}`}>{`◆ ${labels.extensionOnly.toUpperCase()}`}</div> : null}
            <ol className={styles.rows}>
              {ahl.map((entry) => <Row key={entry.item} entry={entry} done={understood.has(entry.item)} next={entry.item === next?.item} />)}
            </ol>
          </>
        ) : ahl.length ? (
          <div className={styles.more}>+{ahl.length}{` ${labels.extensionOnly.replace(/ /g, "-")} lessons`}</div>
        ) : null}
      </div>
    </section>
  );
}

// "My options" for grouped courses: the topic numbers a student studies, comma-separated, per device.
const optionStores = new Map<string, ReturnType<typeof createPersistedStore>>();
function optionStore(slug: string) {
  const key = `notes-options:${slug}`;
  let store = optionStores.get(key);
  if (!store) {
    store = createPersistedStore(key, `${key}-change`);
    optionStores.set(key, store);
  }
  return store;
}

function useOptions(slug: string): [Set<number>, (next: Set<number>) => void] {
  const store = optionStore(slug);
  const raw = useSyncExternalStore(store.subscribe, store.read, () => null);
  const chosen = useMemo(() => new Set((raw ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0)), [raw]);
  const set = useCallback((next: Set<number>) => store.write([...next].sort((a, b) => a - b).join(",")), [store]);
  return [chosen, set];
}

function OptionsPicker({ groups, topics, chosen, onChange, onDone, level }: { groups: CourseGroup[]; topics: TopicInfo[]; chosen: Set<number>; onChange: (next: Set<number>) => void; onDone: () => void; level: "base" | "extension" }) {
  const { levels } = useCourse();
  const toggle = (n: number) => {
    const next = new Set(chosen);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    onChange(next);
  };
  const box = (topic: TopicInfo) => (
    <li key={topic.n}>
      <label className={styles.optionRow}>
        <input type="checkbox" checked={chosen.has(topic.n)} onChange={() => toggle(topic.n)} />
        <span>{topic.label ? <small>{topic.label}</small> : null}{topic.name}</span>
      </label>
    </li>
  );
  return (
    <section className={styles.optionsPicker} aria-labelledby="options-heading">
      <h2 id="options-heading">Choose your options</h2>
      <p className={styles.meta}>Tick what you study. The notes then show only your units and the exam skills. Saved on this device.</p>
      {groups.filter((group) => level === "extension" || group.level !== levels.extension).map((group) => {
        const own = topics.filter((topic) => !topic.core && (topic.group === group.id || group.regions?.some((region) => region.id === topic.group)));
        if (!own.length) return null;
        const picked = own.filter((topic) => chosen.has(topic.n)).length;
        return (
          <fieldset key={group.id} className={styles.optionGroup}>
            <legend>{group.name}{group.pick ? <small>{` ${picked} of ${group.pick} chosen`}</small> : null}</legend>
            {group.note ? <p className={styles.meta}>{group.note}</p> : null}
            {group.regions ? (
              group.regions.map((region) => {
                const inRegion = own.filter((topic) => topic.group === region.id);
                return inRegion.length ? (
                  <div key={region.id}>
                    <h3>{region.name}</h3>
                    <ul className={styles.optionList}>{inRegion.map(box)}</ul>
                  </div>
                ) : null;
              })
            ) : (
              <ul className={styles.optionList}>{own.map(box)}</ul>
            )}
          </fieldset>
        );
      })}
      <button type="button" className={styles.optionsDone} onClick={onDone}>Done</button>
    </section>
  );
}

export function CourseHomeView({ name, base, crumbs, guide, topics, items, groups }: { name: string; base: string; /** After "Notes", e.g. ["IB", "Maths AA"]. */ crumbs: string[]; guide: string; topics: TopicInfo[]; items: HomeItem[]; groups?: CourseGroup[] }) {
  const course = useCourse();
  const { levels } = course;
  const labels = levels.labels;
  const [level, setLevel] = useNotesLevel();
  const { understood } = useNotesProgress();
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const [chosen, setChosen] = useOptions(course.slug);
  const [picking, setPicking] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const grouped = Boolean(groups?.length);

  // Grouped courses: a group with level `extension` (Paper 3) is hidden in the base view; with options chosen, only
  // the core units and the chosen ones show (unless "Show every option").
  const groupOf = (topic: TopicInfo) => groups?.find((group) => group.id === topic.group || group.regions?.some((region) => region.id === topic.group));
  const topicShown = (topic: TopicInfo) => {
    if (!grouped) return true;
    const group = groupOf(topic);
    if (group?.level === levels.extension && level === "base") return false;
    return showAll || !chosen.size || topic.core || chosen.has(topic.n);
  };
  const visibleTopics = topics.filter(topicShown);
  const visibleTopicNs = new Set(visibleTopics.map((topic) => topic.n));
  const shownIn = (entry: HomeItem) => (level === "extension" || entry.level === levels.base) && visibleTopicNs.has(entry.topic);

  const visible = items.filter(shownIn);
  const next = visible.find((entry) => entry.href && !understood.has(entry.item));
  const doneAll = visible.filter((entry) => understood.has(entry.item)).length;
  const currentTopic = next?.topic ?? visibleTopics[0]?.n;
  const card = (topic: TopicInfo) => (
    <TopicCard key={topic.n} topic={topic} items={items} level={level} shownIn={shownIn} understood={understood} next={next} grouped={grouped} open={toggled[topic.n] ?? topic.n === currentTopic} onToggle={() => setToggled((state) => ({ ...state, [topic.n]: !(state[topic.n] ?? topic.n === currentTopic) }))} />
  );

  return (
    <div className={`${styles.home} shell`} data-view={labels[level]}>
      <div className={styles.courseTop}>
        <div className={styles.crumbs}>
          <Link href="/revision-notes">Notes</Link>{crumbs.map((crumb) => ` › ${crumb}`).join("")}
        </div>
        <div className={styles.topRow}>
          <div>
            <h1>{name} notes</h1>
            <p className={styles.meta}>{grouped ? `Grouped by paper. ${guide}` : `The full course, in syllabus order. ${guide}`}</p>
          </div>
          <LevelSwitch level={level} onChange={setLevel} />
        </div>
        <div className={styles.courseTools}>
          <LessonSearch items={visible} />
          {next?.href ? (
            <Link className={styles.continue} href={next.href}>
              <span>
                <small>Continue</small>
                {next.item} {next.name}
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          ) : null}
        </div>
      </div>

      {grouped ? (
        <div className={styles.optionsBar}>
          <span>{chosen.size ? (showAll ? "Showing every option." : "Showing your options and the exam skills.") : "Showing every option. Choose yours to see only what you study."}</span>
          <button type="button" onClick={() => setPicking((open) => !open)} aria-expanded={picking}>{chosen.size ? "Change my options" : "Choose my options"}</button>
          {chosen.size ? <button type="button" onClick={() => setShowAll((all) => !all)} aria-pressed={showAll}>{showAll ? "Show only mine" : "Show every option"}</button> : null}
        </div>
      ) : null}
      {grouped && picking ? <OptionsPicker groups={groups!} topics={topics} chosen={chosen} onChange={setChosen} onDone={() => setPicking(false)} level={level} /> : null}

      <div className={styles.overall}>
        <span className={styles.track} role="progressbar" aria-label="Lessons understood" aria-valuemin={0} aria-valuemax={visible.length} aria-valuenow={doneAll}>
          <i style={{ width: `${visible.length ? (100 * doneAll) / visible.length : 0}%` }} />
        </span>
        <span>{doneAll} of {visible.length} lessons understood</span>
      </div>

      {grouped ? (
        groups!.map((group) => {
          const own = visibleTopics.filter((topic) => groupOf(topic) === group);
          if (!own.length) return null;
          return (
            <section key={group.id} className={styles.paperGroup} aria-labelledby={`group-${group.id}`}>
              <div className={styles.paperHead}>
                <h2 id={`group-${group.id}`}>{group.name}</h2>
                {group.note ? <p className={styles.meta}>{group.note}</p> : null}
              </div>
              {group.regions ? (
                <>
                  <div className={styles.topics}>{own.filter((topic) => topic.group === group.id).map(card)}</div>
                  {group.regions.map((region) => {
                    const inRegion = own.filter((topic) => topic.group === region.id);
                    return inRegion.length ? (
                      <div key={region.id} className={styles.regionGroup}>
                        <h3>{region.name}</h3>
                        <div className={styles.topics}>{inRegion.map(card)}</div>
                      </div>
                    ) : null;
                  })}
                </>
              ) : (
                <div className={styles.topics}>{own.map(card)}</div>
              )}
            </section>
          );
        })
      ) : (
        <div className={styles.topics}>{visibleTopics.map(card)}</div>
      )}

      <div className={styles.sheets}>
        <span className={styles.lbl}>Cheat sheets</span>
        <Link className={styles.sheetMain} href={`${base}/cheat-sheet`}>Whole course</Link>
        {visibleTopics.map((topic) => (
          <Link key={topic.n} href={topic.cheatSheetHref}>{topic.label ?? topic.n} {topic.name}</Link>
        ))}
        <Link href={`${base}/glossary`}>Glossary</Link>
        <Link href={`${base}/command-terms`}>Command terms</Link>
      </div>
    </div>
  );
}

import "katex/dist/katex.min.css";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { isExtension, lessonPath, type Course } from "@/lib/course-notes/course";
import { factCue, factParts, formulaLines, formulaProse, practiseLabel, sheetTex, sheetTopics, splitFormula, type SheetBlock, type SheetRow } from "@/lib/course-notes/cheatsheet";
import { lessonLinks } from "@/lib/course-notes/inline";
import { lessonPractice } from "@/lib/course-notes/practice";
import { CheatSheetFrame } from "./CheatSheetFrame";
import { CheckQuestion } from "./CheckQuestion";
import { MathHtml } from "./MathHtml";
import notes from "./course-notes.module.css";
import styles from "./cheatsheet.module.css";

/**
 * `topic` limits the sheet to one topic; omitted means the whole course. One panel per lesson: formulas, "Term: meaning"
 * facts, the lesson's key figure, its common mistake, an exam tip (full sheet) and, in Test me, a quick check. Test me
 * blurs each `[data-reveal]` answer by CSS; CheatSheetFrame reveals on tap. Maths renders into the HTML on the server
 * (see MathHtml). The course-wide sheet leaves out figures and quick checks to keep the page light.
 */
export function CheatSheet({ course, topic }: { course: Course; topic?: Course["topics"][number] }) {
  const base = `/revision-notes/${course.slug}`;
  const lessonHref = (item: string) => {
    const lesson = course.lessons.find((entry) => entry.item === item);
    return lesson ? lessonPath(course, lesson) : base;
  };
  const text = (value: string) => <MathHtml text={value} links={lessonLinks(value, lessonHref)} />;
  // The inner span holds the answer: CheatSheetFrame hides it from screen readers until it is revealed.
  const reveal = (children: ReactNode) => (
    <span className={styles.reveal} data-reveal="">
      <span data-answer="">{children}</span>
    </span>
  );
  // Formulas that spell out long words read as text with maths, so they wrap instead of running off a column or the page.
  // A gathered block goes line by line, each line wrapping on its own.
  const formula = (tex: string): ReactNode => {
    const lines = formulaLines(tex);
    if (lines) return lines.map((line, i) => <span key={i} className={styles.fxLine}>{formula(line)}</span>);
    const prose = formulaProse(tex);
    return prose ? text(prose) : <MathHtml tex={sheetTex(tex)} />;
  };
  const row = (entry: SheetRow, i: number) => {
    const attrs = { "data-row": entry.kind, "data-ahl": entry.extension ? "" : undefined, "data-keep": entry.short ? "" : undefined, "data-keep-base": entry.shortBase ? "" : undefined };
    if (entry.kind === "formula") {
      const split = entry.tag === "learn" ? splitFormula(entry.value) : null;
      return (
        // A table or matrix can't wrap: print sets it a little smaller so it fits a column (data-table).
        <div key={i} className={`${styles.row} ${styles.fx}`} {...attrs} data-table={/\\begin\{/.test(entry.value) ? "" : undefined}>
          <span className={styles.fxMath}>
            {entry.label ? <span className={styles.lbl}>{entry.label}</span> : null}
            {split ? (
              <>
                {formula(`${split.lhs} =`)} {reveal(formula(split.rhs))}
              </>
            ) : (
              formula(entry.value)
            )}
          </span>
          {entry.tag === "booklet" ? <span className={styles.bk}>Booklet</span> : null}
        </div>
      );
    }
    if (entry.kind === "line") return <div key={i} className={`${styles.row} ${styles.line}`} {...attrs}>{text(entry.value)}</div>;
    return (
      <div key={i} className={`${styles.row} ${styles.fact}`} {...attrs}>
        {factParts(entry.value).map((part, j) => {
          const cue = part.lead ? null : factCue(part.text);
          return (
            <span key={j} className={styles.part}>
              {part.lead ? (
                <>
                  <b>{part.lead}:</b> {reveal(text(part.text))}
                </>
              ) : cue ? (
                <>
                  {cue.cue} {reveal(text(cue.rest))}
                </>
              ) : (
                text(part.text)
              )}
            </span>
          );
        })}
        {entry.tag === "booklet" ? <span className={styles.bk}>Booklet</span> : null}
      </div>
    );
  };
  const practice = (item: string) => {
    const info = lessonPractice(course, item);
    if (!info) return null;
    return (["base", "extension"] as const).map((view) =>
      info.counts[view] > 0 ? (
        <Link key={view} className={styles.practise} href={info.hrefs[view]} data-practice={view} data-practice-group={info.group}>
          {practiseLabel(info.items, info.counts[view])}
        </Link>
      ) : null,
    );
  };
  const panel = (block: SheetBlock, BlockHeading: "h3" | "h4") => {
    const ahl = isExtension(course, block.level);
    const heading = (
      <>
        {block.item ? <span className={styles.n}>{block.item}</span> : null}
        <span className={styles.title}>{block.title}</span>
        {ahl ? <span className={styles.ext}>{course.levels.labels.extension}</span> : null}
      </>
    );
    // Short-sheet visibility, all CSS: a block with no kept rows is full-sheet only; a base block with no row
    // kept for the base view also hides in the short base view.
    const kept = block.rows.filter((entry) => entry.short || entry.shortBase);
    const only = block.only ?? (kept.length ? undefined : "full");
    const shortAhl = !ahl && kept.length > 0 && !block.rows.some((entry) => entry.shortBase);
    const figure = topic && block.figure ? course.figures[block.figure.id] : undefined;
    const check = topic ? block.check : undefined;
    return (
      <div key={block.key} className={styles.blk} data-block={block.item ?? (block.only === "short" ? "booklet" : "method")} data-ahl={ahl ? "" : undefined} data-only={only} data-short-ahl={shortAhl ? "" : undefined}>
        <BlockHeading className={styles.blkH}>{block.href ? <Link href={block.href}>{heading}</Link> : heading}</BlockHeading>
        <div className={styles.blkBody}>
          {block.rows.map(row)}
          {figure ? <div className={styles.fig} role="img" aria-label={block.figure!.alt} dangerouslySetInnerHTML={{ __html: figure }} /> : null}
          {block.watch ? (
            <p className={`${styles.call} ${styles.watch}`}>
              <span className={styles.callTag}>Watch out</span> {text(block.watch)}
            </p>
          ) : null}
          {block.tip ? (
            <p className={`${styles.call} ${styles.tip}`} data-only="full">
              <span className={styles.callTag}>Exam tip</span> {text(block.tip)}
            </p>
          ) : null}
          {check ? (
            <div className={`${styles.quick} ${notes.block}`} data-quick="">
              <CheckQuestion
                id={`sheet-${check.id}`}
                prompt={text(check.prompt)}
                hint={text(check.hint)}
                options={check.options!.map((option) => ({ content: text(option.text), correct: option.correct }))}
                explain={text(check.explain)}
              />
            </div>
          ) : null}
          {block.item ? (
            <div className={styles.pfoot}>
              {practice(block.item)}
              <button type="button" className={styles.got} data-got="" aria-pressed="false">
                Got it
              </button>
            </div>
          ) : null}
        </div>
      </div>
    );
  };
  const topics = sheetTopics(course, topic);
  // Nine topic tones; a tenth topic starts again at the first.
  const tone = (n: number) => ((n - 1) % 9) + 1;
  // The sheet title is an h2. The course sheet adds an h3 per topic, so its blocks are h4; a topic sheet goes straight to h3.
  const BlockHeading = topic ? "h3" : "h4";
  return (
    <CheatSheetFrame
      title={topic ? topic.name : course.name}
      slug={topic ? topic.slug : "course"}
      crumbs={[{ label: `${course.name} notes`, href: base }, ...(topic ? [{ label: topic.name, href: `${base}/${topic.slug}` }] : [])]}
      footer={course.copy.sheetFooter}
    >
      {/* One section per topic, each with its own columns, so the browser can skip painting topics far off screen (content-visibility). */}
      {topics.map((entry) => (
        <section
          key={entry.n}
          className={styles.topic}
          data-topic={entry.n}
          style={{ "--blocks": entry.blocks.length, "--tone": `var(--t${tone(entry.n)})`, "--tone-ink": `var(--t${tone(entry.n)}-ink)` } as CSSProperties}
        >
          {topic ? null : <h3 className={styles.topicH} data-all-ahl={entry.allAhl ? "" : undefined}><Link href={entry.href}>{entry.n} {entry.name}</Link></h3>}
          <div className={styles.cols}>{entry.blocks.map((block) => panel(block, BlockHeading))}</div>
        </section>
      ))}
    </CheatSheetFrame>
  );
}

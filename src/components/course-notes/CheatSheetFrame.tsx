"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { LevelSwitch, useNotesLevel } from "./LevelSwitch";
import { useCourse, useNotesContext } from "./notes-context";
import { trackCheatsheetPrint, trackCheatsheetTest, trackPracticeClick } from "./track";
import styles from "./cheatsheet.module.css";

/** Hides the site chrome and prints the sheet on A4 with no page margin. Global on purpose: the chrome lives in the root layout. */
export const PRINT_CSS = "@media print { @page { size: A4; margin: 12mm; } html, body { background: #fff !important; } .site-header, .site-footer, [data-print-hide] { display: none !important; } }";

type Props = {
  title: string;
  /** Topic slug, or "course" for the whole course. */
  slug: string;
  crumbs: { label: string; href: string }[];
  /** The sheet's last line, e.g. which guide it follows. */
  footer: string;
  children: ReactNode;
};

/** A blurred answer counts towards progress only while its row is on screen (Short/Full and the level hide rows by CSS). */
const visible = (el: Element) => (el as HTMLElement).offsetParent !== null || el.getClientRects().length > 0;

/**
 * Client shell: Short/Full and level switches (CSS-only hiding, the server HTML stays complete), Read/Test me and
 * Save as PDF. Test me blurs every `[data-reveal]` answer by CSS; a tap or Enter reveals one, and "Got it" ticks a panel.
 * Nothing is stored: a reload starts the test again.
 */
export function CheatSheetFrame({ title, slug, crumbs, footer, children }: Props) {
  const course = useCourse();
  const ctx = useNotesContext();
  const [level, setLevel] = useNotesLevel();
  const label = course.levels.labels[level];
  // Short by default: the rows worth memorising. Full adds every row and the Which method when blocks. Print follows the view.
  const [full, setFull] = useState(false);
  const [test, setTest] = useState(false);
  const [progress, setProgress] = useState({ shown: 0, total: 0 });
  const sheet = useRef<HTMLDivElement>(null);

  const count = useCallback(() => {
    const answers = [...(sheet.current?.querySelectorAll("[data-reveal]") ?? [])].filter(visible);
    setProgress({ shown: answers.filter((el) => el.hasAttribute("data-shown")).length, total: answers.length });
  }, []);

  // In Test me a hidden answer is a button labelled "Hidden answer", and its text (and MathML) is hidden from screen
  // readers until revealed, so the blur hides it from everyone. Read shows everything.
  useEffect(() => {
    const answers = sheet.current?.querySelectorAll<HTMLElement>("[data-reveal]") ?? [];
    for (const el of answers) {
      const hidden = test && !el.hasAttribute("data-shown");
      if (hidden) {
        el.setAttribute("role", "button");
        el.setAttribute("tabindex", "0");
        el.setAttribute("aria-label", "Hidden answer, press to reveal");
      } else {
        for (const name of ["role", "aria-label"]) el.removeAttribute(name);
        if (el !== document.activeElement) el.removeAttribute("tabindex");
      }
      const answer = el.querySelector("[data-answer]");
      if (hidden) answer?.setAttribute("aria-hidden", "true");
      else answer?.removeAttribute("aria-hidden");
    }
    if (test) count();
  }, [test, full, level, count]);

  const show = (el: HTMLElement) => {
    el.setAttribute("data-shown", "");
    for (const name of ["role", "aria-label"]) el.removeAttribute(name);
    el.querySelector("[data-answer]")?.removeAttribute("aria-hidden");
    // A revealed answer keeps keyboard focus (tabindex -1: focusable, out of the Tab order), so Enter doesn't drop it on the page.
    if (el === document.activeElement) el.setAttribute("tabindex", "-1");
    else el.removeAttribute("tabindex");
    count();
  };
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const answer = target.closest<HTMLElement>("[data-reveal]");
    if (test && answer && !answer.hasAttribute("data-shown")) {
      event.preventDefault();
      show(answer);
      return;
    }
    const got = target.closest<HTMLElement>("[data-got]");
    if (got) {
      const panel = got.closest<HTMLElement>("[data-block]");
      const done = got.getAttribute("aria-pressed") !== "true";
      got.setAttribute("aria-pressed", String(done));
      panel?.toggleAttribute("data-done", done);
      if (done) {
        panel?.querySelectorAll<HTMLElement>("[data-reveal]").forEach(show);
        trackCheatsheetTest(ctx, slug, "got_it");
      }
      count();
      return;
    }
    const practise = target.closest<HTMLAnchorElement>("[data-practice-group]");
    if (practise) trackPracticeClick(ctx, practise.pathname.split("/")[2] ?? "", practise.dataset.practiceGroup ?? "");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!test || (event.key !== "Enter" && event.key !== " ")) return;
    const answer = (event.target as HTMLElement).closest<HTMLElement>("[data-reveal]");
    if (answer && !answer.hasAttribute("data-shown")) {
      event.preventDefault();
      show(answer);
    }
  };
  const startTest = (on: boolean) => {
    setTest(on);
    if (on) trackCheatsheetTest(ctx, slug, "start");
  };
  const print = () => {
    trackCheatsheetPrint(ctx, slug, full ? "full" : "short");
    window.print();
  };
  return (
    <div className={`${styles.page} shell`} data-cheatsheet={slug}>
      <style data-print-css>{PRINT_CSS}</style>
      <div className={styles.tools} data-print-hide>
        <div className={styles.crumbs}>
          {crumbs.map((crumb) => (
            <span key={crumb.href}><Link href={crumb.href}>{crumb.label}</Link> › </span>
          ))}
          Cheat sheet
        </div>
        <h1>
          {title} <span>cheat sheet</span>
        </h1>
        <div className={styles.actions}>
          <div className={styles.modeSwitch} role="group" aria-label="Sheet length">
            <button type="button" aria-pressed={!full} onClick={() => setFull(false)}>Short</button>
            <button type="button" aria-pressed={full} onClick={() => setFull(true)}>Full sheet</button>
          </div>
          <LevelSwitch level={level} onChange={setLevel} />
          <div className={styles.modeSwitch} role="group" aria-label="Study mode">
            <button type="button" aria-pressed={!test} onClick={() => startTest(false)}>Read</button>
            <button type="button" aria-pressed={test} onClick={() => startTest(true)}>Test me</button>
          </div>
          <button type="button" className={styles.save} onClick={print} aria-label="Save as PDF">
            <span aria-hidden="true">⤓</span> <span className={styles.saveText}>Save as PDF</span>
          </button>
        </div>
      </div>
      {test ? (
        <div className={styles.progress} data-print-hide role="status">
          <span>
            Recalled <b>{progress.shown} of {progress.total}</b>
          </span>
          <span className={styles.bar} aria-hidden="true">
            <i style={{ width: `${progress.total ? (100 * progress.shown) / progress.total : 0}%` }} />
          </span>
          <span className={styles.hint}>Tap a blurred answer to check yourself.</span>
        </div>
      ) : (
        <p className={styles.key} data-print-hide>
          Learn everything here. <span className={styles.bk}>Booklet</span> = given in the exam.
        </p>
      )}
      <div
        ref={sheet}
        className={styles.sheet}
        data-level={label}
        data-base-view={level === "base" ? "" : undefined}
        data-mode={full ? "full" : "short"}
        data-test={test ? "" : undefined}
        data-sheet
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <div className={styles.head}>
          <h2>{title}</h2>
          <span>
            {`${course.name.toUpperCase()} · `}{label}
            <br />
            <i>pastpaperprep.com/revision-notes</i>
          </span>
        </div>
        {children}
        <div className={styles.foot}>{footer}</div>
      </div>
    </div>
  );
}

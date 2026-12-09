"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { LevelSwitch, useNotesLevel } from "./LevelSwitch";
import { useCourse, useNotesContext } from "./notes-context";
import { trackCheatsheetPrint } from "./track";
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

/** Client shell: Short/Full and level switches (CSS-only hiding, the server HTML stays complete) and Save as PDF. */
export function CheatSheetFrame({ title, slug, crumbs, footer, children }: Props) {
  const course = useCourse();
  const ctx = useNotesContext();
  const [level, setLevel] = useNotesLevel();
  const label = course.levels.labels[level];
  // Short by default: the rows worth memorising. Full adds every row and the Which method when blocks. Print follows the view.
  const [full, setFull] = useState(false);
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
        <h1>{title} cheat sheet</h1>
        <div className={styles.actions}>
          <div className={styles.modeSwitch} role="group" aria-label="Sheet length">
            <button type="button" aria-pressed={!full} onClick={() => setFull(false)}>Short</button>
            <button type="button" aria-pressed={full} onClick={() => setFull(true)}>Full sheet</button>
          </div>
          <LevelSwitch level={level} onChange={setLevel} />
          <button type="button" className={styles.save} onClick={print}>Save as PDF</button>
        </div>
      </div>
      <p className={styles.key} data-print-hide>
        <span className={`${styles.tg} ${styles.tgB}`}>BOOKLET</span> given in the exam
        <span className={`${styles.tg} ${styles.tgL}`}>LEARN</span> you must remember it · Each block links to its lesson.
      </p>
      <div className={styles.sheet} data-level={label} data-base-view={level === "base" ? "" : undefined} data-mode={full ? "full" : "short"} data-sheet>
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

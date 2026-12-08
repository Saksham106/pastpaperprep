import type { FormulaTag } from "@/lib/course-notes/types";
import { MathHtml } from "./MathHtml";
import styles from "./course-notes.module.css";

export const FORMULA_TAG_LABEL: Record<FormulaTag, string> = { booklet: "In the formula booklet", learn: "Learn this" };

/** `label` is the booklet's own name for a booklet formula ("Mutually exclusive events"). */
export function FormulaBlock({ tex, tag, label }: { tex: string; tag: FormulaTag; label?: string }) {
  return (
    <div className={styles.formula}>
      <span className={`${styles.fTag} ${tag === "booklet" ? styles.fTagBooklet : styles.fTagLearn}`}>{FORMULA_TAG_LABEL[tag]}</span>
      <MathHtml as="div" tex={tex} display />
      {label ? <p className={styles.fLabel}>{label}</p> : null}
    </div>
  );
}

/** Tag chip alone, for the key-takeaways grid (`short` reads "In booklet"). */
export function FormulaTagLabel({ tag, short = false }: { tag: FormulaTag; short?: boolean }) {
  return <span className={`${styles.fTag} ${tag === "booklet" ? styles.fTagBooklet : styles.fTagLearn}`}>{short && tag === "booklet" ? "In booklet" : FORMULA_TAG_LABEL[tag]}</span>;
}

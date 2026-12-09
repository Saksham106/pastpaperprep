import "katex/dist/katex.min.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { parseInline } from "@/lib/course-notes/inline";
import type { GlossaryTerm as Term } from "@/lib/course-notes/types";
import { GlossaryTerm } from "./GlossaryTerm";
import { MathHtml } from "./MathHtml";
import styles from "./course-notes.module.css";

export type LessonHref = (item: string) => string;

/** Server component: inline text with `$tex$`, `[[term|label]]`, `{{lesson:x}}` and `` `code` `` as a React tree. */
export function Inline({ text, glossary, lessonHref }: { text: string; glossary: Term[]; lessonHref: LessonHref }) {
  const nodes = parseInline(text);
  return (
    <>
      {nodes.map((node, i): ReactNode => {
        switch (node.kind) {
          case "text":
            return node.value;
          case "math":
            return <MathHtml key={i} tex={node.tex} />;
          case "code":
            return <code key={i} className={styles.inlineCode}>{node.value}</code>;
          case "lesson":
            return (
              <Link key={i} href={lessonHref(node.item)}>
                {node.item}
              </Link>
            );
          case "term": {
            const term = glossary.find((t) => t.id === node.id);
            if (!term) return node.label;
            return (
              <GlossaryTerm
                key={i}
                id={term.id}
                label={node.label}
                definition={term.definition}
                lessonItem={term.lesson}
                lessonHref={lessonHref(term.lesson)}
              />
            );
          }
        }
      })}
    </>
  );
}

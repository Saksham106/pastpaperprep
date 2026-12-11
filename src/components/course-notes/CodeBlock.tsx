"use client";
import { useEffect, useState, type ReactNode } from "react";
import styles from "./course-notes.module.css";

/** Where the reader's language choice is kept, shared by every code block on the site. */
export const CODE_LANGUAGE_KEY = "ppp-notes-code-language";
const CHANGE_EVENT = "ppp-notes-code-language";
const LABEL = { pseudocode: "Pseudocode", python: "Python", java: "Java", sql: "SQL" } as const;
type Language = keyof typeof LABEL;

/**
 * A program in the exam's two languages (Python and Java tabs; picking one switches every block on the page and is
 * remembered), in SQL alone, or in Cambridge pseudocode alone or with a Python tab. Starts on the first language so
 * server and client markup match. `numbered` prints line numbers (01, 02, … as exam papers do) in a gutter that copying skips.
 */
export function CodeBlock({ pseudocode, python, java, sql, numbered, caption }: { pseudocode?: string; python?: string; java?: string; sql?: string; numbered?: boolean; caption?: ReactNode }) {
  const languages = (["pseudocode", "python", "java", "sql"] as const).filter((language) => ({ pseudocode, python, java, sql })[language] !== undefined);
  const [language, setLanguage] = useState<Language>(languages[0] ?? "python");

  useEffect(() => {
    const adopt = () => {
      try {
        const saved = window.localStorage.getItem(CODE_LANGUAGE_KEY) as Language | null;
        if (saved && languages.includes(saved)) setLanguage(saved);
      } catch {
        /* storage unavailable: keep the default */
      }
    };
    adopt();
    window.addEventListener(CHANGE_EVENT, adopt);
    return () => window.removeEventListener(CHANGE_EVENT, adopt);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the languages of one block never change
  }, []);

  const choose = (next: Language) => {
    setLanguage(next);
    try {
      window.localStorage.setItem(CODE_LANGUAGE_KEY, next);
    } catch {
      /* private mode: the choice just won't persist */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  const source = { pseudocode, python, java, sql }[language] ?? "";
  return (
    <figure className={styles.code}>
      <div className={styles.codeTabs}>
        {languages.length > 1 ? (
          languages.map((name) => (
            <button key={name} type="button" aria-pressed={language === name} onClick={() => choose(name)}>
              {LABEL[name]}
            </button>
          ))
        ) : (
          <span>{LABEL[languages[0] ?? "python"]}</span>
        )}
      </div>
      <pre tabIndex={0} aria-label={`${LABEL[language]} code`}>
        {numbered ? (
          <code className={styles.codeNumbered}>
            {source.split("\n").map((line, index) => (
              <span key={index} className={styles.codeLine}>
                <span className={styles.codeLineNo}>{String(index + 1).padStart(2, "0")} </span>
                {line}
                {"\n"}
              </span>
            ))}
          </code>
        ) : (
          <code>{source}</code>
        )}
      </pre>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

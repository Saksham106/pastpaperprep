"use client";
import { useEffect, useState, type ReactNode } from "react";
import styles from "./course-notes.module.css";

/** Where the reader's language choice is kept, shared by every code block on the site. */
export const CODE_LANGUAGE_KEY = "ppp-notes-code-language";
const CHANGE_EVENT = "ppp-notes-code-language";
const LABEL = { python: "Python", java: "Java", sql: "SQL" } as const;
type Language = keyof typeof LABEL;

/**
 * A program in the exam's two languages (Python and Java tabs; picking one switches every block on the page and is
 * remembered) or in SQL alone. Starts on the first language so server and client markup match.
 */
export function CodeBlock({ python, java, sql, caption }: { python?: string; java?: string; sql?: string; caption?: ReactNode }) {
  const languages = (["python", "java", "sql"] as const).filter((language) => ({ python, java, sql })[language] !== undefined);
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

  const source = { python, java, sql }[language] ?? "";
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
        <code>{source}</code>
      </pre>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

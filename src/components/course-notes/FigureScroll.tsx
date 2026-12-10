"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./course-notes.module.css";

/**
 * A figure's sideways-scroll area. On a phone a wide diagram keeps its readable size and scrolls (see the CSS); once it
 * overflows, the area becomes a focusable, labelled region (arrow keys scroll it), a fade marks the hidden right-hand
 * side, and a short cue under it says the diagram scrolls. Where the figure fits, it renders as a plain wrapper.
 */
export function FigureScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const hidden = element.scrollWidth - element.clientWidth;
      setOverflow(hidden > 1);
      setAtEnd(element.scrollLeft >= hidden - 2);
    };
    update();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(update);
    observer?.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      observer?.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <>
      <div
        ref={ref}
        className={styles.figureScroll}
        data-fade={overflow && !atEnd ? "" : undefined}
        {...(overflow ? { tabIndex: 0, role: "region", "aria-label": "Diagram: scroll sideways to see all of it" } : {})}
      >
        {children}
      </div>
      {overflow ? (
        <p className={styles.figureCue} aria-hidden="true">
          Scroll sideways to see the whole diagram →
        </p>
      ) : null}
    </>
  );
}

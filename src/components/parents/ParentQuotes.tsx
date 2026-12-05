"use client";

import { useEffect, useState } from "react";
import styles from "@/components/parents/parents.module.css";
import type { Testimonial } from "@/lib/testimonials";

const ROTATE_MS = 6000;

/**
 * Real customer quotes (src/lib/testimonials.ts), one at a time with a slow cross-fade. Every quote sits
 * in the same grid cell, so the box is as tall as the longest one and nothing below it moves. Pauses on
 * hover or focus; with reduced motion it doesn't rotate on its own and the dots still switch quotes.
 */
export function ParentQuotes({ quotes }: { quotes: readonly Testimonial[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || quotes.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % quotes.length), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [paused, quotes.length]);
  if (!quotes.length) return null;
  return <section className={styles.quotes} aria-label="What parents and tutors say" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
    <div className={styles.quoteStack}>
      {quotes.map((quote, index) => <figure key={quote.name} className={styles.quote} data-active={index === active || undefined} aria-hidden={index !== active}>
        <blockquote><p>“{quote.quote}”</p></blockquote>
        <figcaption><strong>{quote.name}</strong> · {quote.detail}</figcaption>
      </figure>)}
    </div>
    {quotes.length > 1 ? <div className={styles.dots}>
      {quotes.map((quote, index) => <button key={quote.name} type="button" aria-label={`Quote ${index + 1} of ${quotes.length}`} aria-pressed={index === active} onClick={() => setActive(index)} />)}
    </div> : null}
  </section>;
}

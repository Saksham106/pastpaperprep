"use client";

import { useEffect, useState } from "react";
import type { Testimonial } from "@/lib/testimonials";

const ROTATE_MS = 7000;

/** One small real quote under the sign-up form, fading to the next every 7 s. Still when motion is reduced. */
export function SignupQuote({ quotes }: { quotes: readonly Testimonial[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (quotes.length < 2 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((current) => (current + 1) % quotes.length);
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [quotes.length]);

  const quote = quotes[index % quotes.length];
  if (!quote) return null;
  return (
    <figure className="auth-quote" key={index}>
      <blockquote>“{quote.quote}”</blockquote>
      <figcaption>{quote.name} · {quote.detail}</figcaption>
    </figure>
  );
}

"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Returning to a long question list (reload, Back, a restored tab) put students in the wrong place,
 * and the jump was the bank pages' worst layout shift (field CLS ~1.0, 2026-12-01). The prerendered
 * page holds one page of cards, so the browser restored the old scroll on a short page, landed on
 * the footer, and then the list grew underneath. Instead, while the list is open we remember which
 * question is at the top of the screen. When the student comes back, the browser's restore stays
 * off, and once the list has re-grown we scroll back to that exact question. Scrolling isn't a
 * layout shift, and it lands on the question even if card heights changed.
 */
export const LIST_ANCHOR_PREFIX = "ppp-list-anchor:";
const ANCHOR_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const RESTORE_WINDOW_MS = 8000;

type Anchor = { id: string; offset: number; y: number; at: number };

let lastPopAt = 0;
let documentRestoreClaimed = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { lastPopAt = Date.now(); });

const anchorKey = () => `${LIST_ANCHOR_PREFIX}${window.location.pathname}${window.location.search}`;

/** A reload or history visit of this document, or a client-side Back/Forward just now. */
function returningToList(): boolean {
  if (Date.now() - lastPopAt < 2000) return true;
  if (documentRestoreClaimed) return false;
  documentRestoreClaimed = true;
  const entry = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  return entry?.type === "reload" || entry?.type === "back_forward";
}

/** The first card still (partly) on screen and how far its top sits from the viewport's top. */
function anchorFor(list: HTMLElement): Anchor | null {
  for (const card of list.querySelectorAll<HTMLElement>("article[data-question-id]")) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom > 0) return rect.top > window.innerHeight ? null : { id: card.dataset.questionId!, offset: Math.round(rect.top), y: Math.round(window.scrollY), at: Date.now() };
  }
  // Past the list (reading the notes below it): the position alone.
  return { id: "", offset: 0, y: Math.round(window.scrollY), at: Date.now() };
}

function readAnchor(): Anchor | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(anchorKey()) ?? "null") as Partial<Anchor> | null;
    if (!value || typeof value.id !== "string" || typeof value.offset !== "number" || typeof value.y !== "number" || typeof value.at !== "number") return null;
    return Date.now() - value.at < ANCHOR_MAX_AGE_MS ? value as Anchor : null;
  } catch { return null; }
}

function writeAnchor(anchor: Anchor | null) {
  try {
    if (anchor) window.sessionStorage.setItem(anchorKey(), JSON.stringify(anchor));
    else window.sessionStorage.removeItem(anchorKey());
  } catch { /* private mode: the browser's own restore is all we have */ }
}

/** `ready`: the list shows the cards it will show (access and URL state applied, deferred filters caught up). */
export function useListScrollAnchor(list: RefObject<HTMLElement | null>, ready: boolean) {
  const pending = useRef<boolean | null>(null);

  // The browser's restore would land on a page shorter than the list will be; this hook restores instead.
  useEffect(() => {
    pending.current ??= returningToList();
    if (!("scrollRestoration" in window.history)) return;
    window.history.scrollRestoration = "manual";
    return () => { window.history.scrollRestoration = "auto"; };
  }, []);

  // Remember where the student is, cheaply: once per frame while scrolling, and on leaving.
  useEffect(() => {
    let frame = 0;
    const save = () => {
      frame = 0;
      if (!list.current || pending.current) return;
      writeAnchor(window.scrollY > 0 ? anchorFor(list.current) : null);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(save); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      save();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
    };
  }, [list]);

  // A student who starts scrolling before the list is ready keeps control.
  useEffect(() => {
    if (!pending.current) return;
    const cancel = () => { pending.current = false; };
    const timer = window.setTimeout(cancel, RESTORE_WINDOW_MS);
    const events = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    for (const name of events) window.addEventListener(name, cancel, { passive: true, once: true });
    return () => { window.clearTimeout(timer); for (const name of events) window.removeEventListener(name, cancel); };
  }, []);

  useEffect(() => {
    if (!ready || !pending.current || !list.current) return;
    pending.current = false;
    const anchor = readAnchor();
    if (!anchor) return;
    const card = anchor.id ? [...list.current.querySelectorAll<HTMLElement>("article[data-question-id]")].find((element) => element.dataset.questionId === anchor.id) : undefined;
    const top = card ? window.scrollY + card.getBoundingClientRect().top - anchor.offset : anchor.y;
    window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: "instant" });
  }, [list, ready]);
}

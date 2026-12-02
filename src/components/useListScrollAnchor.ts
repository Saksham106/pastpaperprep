"use client";

import { useEffect, type RefObject } from "react";

/**
 * Returning to a long question list (reload, Back, a restored tab) put students in the wrong place,
 * and the jump was the bank pages' worst layout shift (field CLS ~1.0, 2026-12-01). The prerendered
 * page holds one page of cards, so the browser restored the old scroll on a short page, landed on
 * the footer, and then the list grew underneath. Instead, while the list is open we remember which
 * question is at the top of the screen. When the student comes back, the page starts at the top, the
 * list re-grows below the screen (nothing visible moves), and we scroll back to that exact question.
 * Scrolling isn't a layout shift, and it lands on the question even if card heights changed.
 */
export const LIST_ANCHOR_PREFIX = "ppp-list-anchor:";
const ANCHOR_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const RESTORE_WINDOW_MS = 8000;
const POP_WINDOW_MS = 2000;

type Anchor = { id: string; offset: number; y: number; at: number };

// One restore per page load (or client-side Back), shared by every explorer instance: the explorer
// remounts when the signed-in account resolves, and the second copy must neither restore again
// nor save the half-loaded position over the student's place.
type Restore = { state: "idle" | "pending" | "done"; startedAt: number };
const restore: Restore = { state: "idle", startedAt: 0 };
let documentChecked = false;
let lastPopAt = 0;
if (typeof window !== "undefined") window.addEventListener("popstate", () => { lastPopAt = Date.now(); });

const anchorKey = () => `${LIST_ANCHOR_PREFIX}${window.location.pathname}${window.location.search}`;

function startRestoreIfReturning() {
  const now = Date.now();
  if (restore.state === "pending" && now - restore.startedAt > RESTORE_WINDOW_MS) restore.state = "done";
  if (now - lastPopAt < POP_WINDOW_MS && restore.startedAt < lastPopAt) { restore.state = "pending"; restore.startedAt = now; return; }
  if (documentChecked) return;
  documentChecked = true;
  const entry = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (entry?.type === "reload" || entry?.type === "back_forward") { restore.state = "pending"; restore.startedAt = now; }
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

function storageWorks(): boolean {
  try {
    const probe = `${LIST_ANCHOR_PREFIX}probe`;
    window.sessionStorage.setItem(probe, "1");
    window.sessionStorage.removeItem(probe);
    return true;
  } catch { return false; }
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
  } catch { /* private mode: nothing to restore later */ }
}

/** `ready`: the list shows the cards it will show (access and URL state applied, deferred filters caught up). */
export function useListScrollAnchor(list: RefObject<HTMLElement | null>, ready: boolean) {
  // The browser's restore would land on a page shorter than the list will be; this hook restores instead.
  useEffect(() => {
    // Without working session storage nothing could be restored: leave the browser's own restore on.
    if (!storageWorks()) return;
    startRestoreIfReturning();
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    // Start a pending restore from the top, so the list grows below the screen instead of under it.
    if (restore.state === "pending" && readAnchor() && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
    return () => { if ("scrollRestoration" in window.history) window.history.scrollRestoration = "auto"; };
  }, []);

  // Remember where the student is, cheaply: once per frame while scrolling, and on leaving.
  useEffect(() => {
    let frame = 0;
    const save = () => {
      frame = 0;
      if (!list.current || restore.state === "pending") return;
      writeAnchor(window.scrollY > 0 ? anchorFor(list.current) : null);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(save); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
    };
  }, [list]);

  // A student who starts scrolling before the list is ready keeps control.
  useEffect(() => {
    if (restore.state !== "pending") return;
    const cancel = () => { if (restore.state === "pending") restore.state = "done"; };
    const events = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    for (const name of events) window.addEventListener(name, cancel, { passive: true });
    return () => { for (const name of events) window.removeEventListener(name, cancel); };
  }, []);

  // Restore as soon as the remembered question is on the page: the list can report ready before the
  // last pages render, so watch for the card itself. A position past the list waits for `ready`.
  useEffect(() => {
    const root = list.current;
    if (restore.state !== "pending" || !root) return;
    const anchor = readAnchor();
    if (!anchor) { restore.state = "done"; return; }
    const place = () => {
      if (restore.state !== "pending") return true;
      if (Date.now() - restore.startedAt > RESTORE_WINDOW_MS) { restore.state = "done"; return true; }
      const card = anchor.id ? root.querySelector<HTMLElement>(`article[data-question-id="${CSS.escape(anchor.id)}"]`) : null;
      // The list must be the one the student left (URL filters applied, whole index in) before anchoring.
      if (!ready) return false;
      if (!card && anchor.id) return false;
      const top = Math.max(0, Math.round(card ? window.scrollY + card.getBoundingClientRect().top - anchor.offset : anchor.y));
      // Not reachable yet (the page below is still growing): scrolling now would stop at the bottom,
      // where the growth would then push things around under the student. Wait for the page to grow.
      if (top > document.documentElement.scrollHeight - window.innerHeight + 1) return false;
      restore.state = "done";
      window.scrollTo({ top, behavior: "instant" });
      return true;
    };
    if (place()) return;
    const check = () => { if (place()) stop(); };
    const mutations = new MutationObserver(check);
    mutations.observe(root, { childList: true, subtree: true });
    const resizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    resizes?.observe(document.documentElement);
    const timer = window.setTimeout(() => { if (restore.state === "pending") restore.state = "done"; stop(); }, RESTORE_WINDOW_MS);
    function stop() { mutations.disconnect(); resizes?.disconnect(); window.clearTimeout(timer); }
    return stop;
  }, [list, ready]);
}

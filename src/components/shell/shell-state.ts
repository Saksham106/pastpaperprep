"use client";

import { useEffect, useSyncExternalStore } from "react";
import { browserAccountId } from "@/lib/product-analytics";
import { isShellState, type ShellState } from "@/lib/shell-subjects";

/**
 * The sidebar's per-student data (subjects, plan, name). One GET /api/shell per full page load at most: the answer is
 * kept in sessionStorage for a few minutes per account, client navigations keep it in memory, and Home seeds it with
 * the subjects it already computed on the server so both agree.
 */

/** Short enough that a new plan shows soon after checkout; account and checkout pages also refresh it (below). */
export const SHELL_CACHE_MS = 3 * 60_000;
const cacheKey = (accountId: string) => `ppp-shell:${accountId}`;

let current: { accountId: string; state: ShellState } | null = null;
let inFlight: { accountId: string; request: Promise<void> } | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function readCache(accountId: string): ShellState | null {
  try {
    const raw = window.sessionStorage.getItem(cacheKey(accountId));
    if (!raw) return null;
    const value = JSON.parse(raw) as { at?: unknown; state?: unknown };
    if (typeof value.at !== "number" || Date.now() - value.at > SHELL_CACHE_MS || !isShellState(value.state)) return null;
    return value.state;
  } catch {
    return null;
  }
}

function writeCache(accountId: string, state: ShellState) {
  try { window.sessionStorage.setItem(cacheKey(accountId), JSON.stringify({ at: Date.now(), state })); } catch { /* private mode: fetch again next load */ }
}

/** Home's server-computed state: shown at once and cached, so the sidebar on the next page matches Home. */
export function seedShellState(state: ShellState) {
  const accountId = browserAccountId();
  if (!accountId) return;
  current = { accountId, state };
  writeCache(accountId, state);
  notify();
}

function load(accountId: string, fresh: boolean) {
  const cached = fresh ? null : readCache(accountId);
  if (cached) {
    current = { accountId, state: cached };
    notify();
    return;
  }
  if (inFlight?.accountId === accountId) return;
  const request = fetch("/api/shell", { cache: "no-store", credentials: "same-origin" })
    .then((response) => response.ok ? response.json() : null)
    .then((value) => {
      // The account may have changed while the request was out; only keep an answer for the one still signed in.
      if (!isShellState(value) || browserAccountId() !== accountId) return;
      current = { accountId, state: value };
      writeCache(accountId, value);
      notify();
    })
    // The sidebar works without subjects; a failed read is tried again on the next page.
    .catch(() => {})
    .finally(() => { if (inFlight?.request === request) inFlight = null; });
  inFlight = { accountId, request };
}

/** Pages where the plan may just have changed: always read it afresh there. */
const PLAN_PAGES = /^\/(account|subscription)(\/|$)/;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * The signed-in student's shell data, or null until it loads (or when signed out). Checked again on each page change:
 * a missing answer (a failed read) is fetched again, and account / checkout pages always read afresh.
 */
export function useShellState(enabled: boolean, pathname = ""): ShellState | null {
  const snapshot = useSyncExternalStore(subscribe, () => current, () => null);
  const accountId = enabled ? browserAccountId() : undefined;
  useEffect(() => {
    if (!accountId) return;
    const fresh = PLAN_PAGES.test(pathname);
    if (fresh || current?.accountId !== accountId) load(accountId, fresh);
  }, [accountId, pathname]);
  return snapshot && snapshot.accountId === accountId ? snapshot.state : null;
}

/** Sign-out: drop the cached name and subjects from this tab. */
export function forgetShellState() {
  current = null;
  try {
    for (const key of Object.keys(window.sessionStorage)) if (key.startsWith("ppp-shell:")) window.sessionStorage.removeItem(key);
  } catch { /* private mode */ }
  notify();
}

/** Test hook: forget everything held in memory. */
export function resetShellStateForTests() {
  current = null;
  inFlight = null;
  listeners.clear();
}

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { browserAccountId } from "@/lib/product-analytics";
import { isShellState, type ShellState } from "@/lib/shell-subjects";

/**
 * The sidebar's per-student data (subjects, plan, name). One GET /api/shell per full page load at most: the answer is
 * kept in sessionStorage for a few minutes per account, client navigations keep it in memory, and Home seeds it with
 * the subjects it already computed on the server so both agree.
 */

export const SHELL_CACHE_MS = 10 * 60_000;
const cacheKey = (accountId: string) => `ppp-shell:${accountId}`;

let current: { accountId: string; state: ShellState } | null = null;
let inFlight: Promise<void> | null = null;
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

function load(accountId: string) {
  const cached = readCache(accountId);
  if (cached) {
    current = { accountId, state: cached };
    notify();
    return;
  }
  if (inFlight) return;
  inFlight = fetch("/api/shell", { cache: "no-store", credentials: "same-origin" })
    .then((response) => response.ok ? response.json() : null)
    .then((value) => {
      // The account may have changed while the request was out; only keep an answer for the one still signed in.
      if (!isShellState(value) || browserAccountId() !== accountId) return;
      current = { accountId, state: value };
      writeCache(accountId, value);
      notify();
    })
    .catch(() => { /* The sidebar works without subjects. */ })
    .finally(() => { inFlight = null; });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The signed-in student's shell data, or null until it loads (or when signed out). */
export function useShellState(enabled: boolean): ShellState | null {
  const snapshot = useSyncExternalStore(subscribe, () => current, () => null);
  const accountId = enabled ? browserAccountId() : undefined;
  useEffect(() => {
    if (!accountId) return;
    if (current?.accountId !== accountId) load(accountId);
  }, [accountId]);
  return snapshot && snapshot.accountId === accountId ? snapshot.state : null;
}

/** Test hook: forget everything held in memory. */
export function resetShellStateForTests() {
  current = null;
  inFlight = null;
  listeners.clear();
}

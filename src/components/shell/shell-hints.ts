"use client";

import { useSyncExternalStore } from "react";
import { RAIL_PREFERENCE_KEY } from "@/lib/app-shell";

/** Watches attributes on <html> that the <head> scripts and the session check set. */
function watchRoot(attribute: string) {
  return (listener: () => void) => {
    const observer = new MutationObserver(listener);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [attribute] });
    return () => observer.disconnect();
  };
}

const subscribeSession = watchRoot("data-session");
const subscribeSidebar = watchRoot("data-sidebar");

/**
 * True once hydrated in a browser holding a session (`html[data-session="1"]`). The server and the first client
 * render say false, so guests and crawlers get no shell markup at all; CSS has already reserved the sidebar's space
 * for signed-in visitors before paint, so mounting it after hydration moves nothing.
 */
export function useSignedInHint(): boolean {
  return useSyncExternalStore(subscribeSession, () => document.documentElement.dataset.session === "1", () => false);
}

/** The student's saved collapse choice, or null for the page's default. */
export function useSidebarPreference(): "rail" | "full" | null {
  return useSyncExternalStore(subscribeSidebar, () => {
    const value = document.documentElement.dataset.sidebar;
    return value === "rail" || value === "full" ? value : null;
  }, () => null);
}

export function saveSidebarPreference(value: "rail" | "full") {
  document.documentElement.dataset.sidebar = value;
  try { window.localStorage.setItem(RAIL_PREFERENCE_KEY, value); } catch { /* private mode: lasts this page only */ }
}

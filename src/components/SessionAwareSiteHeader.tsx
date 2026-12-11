"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { loadBrowserSupabase } from "@/lib/supabase/browser-lazy";
import { documentHasSupabaseAuthCookie, setSessionHint, subscribeToSessionChanges } from "@/lib/supabase/auth-cookie";

export function SessionAwareSiteHeader({ pastPapers = false, paperBoards = [], notes = false }: { pastPapers?: boolean; paperBoards?: readonly string[]; notes?: boolean }) {
  // Right after hydration the session cookie decides the header, so a signed-in student never sees (and taps) "Log in"
  // while the auth client is still loading (ux-review 2026-12-10: 23 signed-in sessions a week went through /login that
  // way). The server render and hydration stay signed out; the auth client's answer then confirms or corrects it.
  const cookieSession = useSyncExternalStore(subscribeToSessionChanges, () => documentHasSupabaseAuthCookie(document.cookie), () => false);
  const [confirmed, setAuthenticated] = useState<boolean | null>(null);
  const authenticated = confirmed ?? cookieSession;

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe(): void } | undefined;
    // Loaded after the page is on screen; the <head> session hint covers the first paint.
    void loadBrowserSupabase().then((supabase) => {
      if (!active) return;
      void supabase.auth.getSession().then(({ data }) => {
        if (!active) return;
        setAuthenticated(Boolean(data.session?.user));
        setSessionHint(Boolean(data.session?.user));
      });
      subscription = supabase.auth.onAuthStateChange((_event, session) => {
        setAuthenticated(Boolean(session?.user));
        setSessionHint(Boolean(session?.user));
      }).data.subscription;
    }).catch(() => { /* No auth client: the header keeps its signed-out links. */ });
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  return <SiteHeader authenticated={authenticated} pastPapers={pastPapers} paperBoards={paperBoards} notes={notes} />;
}
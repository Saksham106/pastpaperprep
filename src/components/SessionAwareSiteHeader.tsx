"use client";

import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { loadBrowserSupabase } from "@/lib/supabase/browser-lazy";
import { setSessionHint } from "@/lib/supabase/auth-cookie";

export function SessionAwareSiteHeader({ pastPapers = false, paperBoards = [], notes = false, predicted = false }: { pastPapers?: boolean; paperBoards?: readonly string[]; notes?: boolean; predicted?: boolean }) {
  const [authenticated, setAuthenticated] = useState(false);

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

  return <SiteHeader authenticated={authenticated} pastPapers={pastPapers} paperBoards={paperBoards} notes={notes} predicted={predicted} />;
}
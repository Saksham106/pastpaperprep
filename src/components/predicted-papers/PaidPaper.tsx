"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BundledPaper } from "@/lib/predicted-papers/catalog";
import { PaperAttempt } from "./PaperAttempt";
import styles from "./predicted-papers.module.css";

type State = { kind: "loading" } | { kind: "signin" } | { kind: "locked" } | { kind: "error" } | { kind: "ready"; paper: BundledPaper; sha: string };

/** Loads a paid paper for a signed-in account whose plan covers the bank; otherwise shows how to get in. */
export function PaidPaper({ subject, slug, bankSlug, subjectName }: { subject: string; slug: string; bankSlug: string; subjectName: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    fetch(`/api/predicted-papers/${subject}/${slug}`, { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!live) return;
        if (response.status === 401) return setState({ kind: "signin" });
        if (response.status === 403) return setState({ kind: "locked" });
        if (!response.ok) return setState({ kind: "error" });
        const body = (await response.json()) as { sha256: string; paper: BundledPaper };
        if (live) setState({ kind: "ready", paper: body.paper, sha: body.sha256 });
      })
      .catch(() => live && setState({ kind: "error" }));
    return () => { live = false; };
  }, [subject, slug]);

  const here = `/predicted-papers/${subject}/${slug}`;
  switch (state.kind) {
    case "loading":
      return <p className={styles.muted} role="status">Loading the paper…</p>;
    case "signin":
      return (
        <div className={styles.locked}>
          <h2>Log in to sit this paper</h2>
          <p>This paper comes with any plan that includes {subjectName}. The free paper needs no account.</p>
          <Link className="button primary" href={`/login?next=${encodeURIComponent(here)}`}>Log in</Link>
        </div>
      );
    case "locked":
      return (
        <div className={styles.locked}>
          <h2>Unlock with your plan</h2>
          <p>All {subjectName} predicted papers come with any plan that includes the {subjectName} bank.</p>
          <Link className="button primary" href="/pricing">See plans</Link>
        </div>
      );
    case "error":
      return <p className={styles.locked} role="alert">The paper couldn&apos;t load just now. Reload the page to try again.</p>;
    case "ready":
      return <PaperAttempt subject={subject} slug={slug} bankSlug={bankSlug} sha={state.sha} free={false} paper={state.paper} />;
  }
}

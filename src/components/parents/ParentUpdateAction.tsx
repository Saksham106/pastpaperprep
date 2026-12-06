"use client";

import { useState } from "react";
import styles from "@/components/parents/parents.module.css";

/** The one button on a parent's confirm or stop page. A POST, so link scanners can't press it. */
export function ParentUpdateAction({ kind, token }: { kind: "confirm" | "stop"; token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  async function go() {
    setState("busy");
    const response = await fetch(kind === "confirm" ? "/api/parent-updates/confirm" : "/api/parent-updates/unsubscribe", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
    }).catch(() => null);
    const body = await response?.json().catch(() => null) as { error?: unknown } | null;
    if (response?.ok) { setState("done"); return; }
    setMessage(typeof body?.error === "string" ? body.error : "That didn't work. Try again in a minute.");
    setState("error");
  }
  if (state === "done") {
    return <div className={styles.done}><div className={styles.tick} aria-hidden="true">✓</div><p className={styles.lede}>{kind === "confirm" ? "You're all set. The first update arrives next Monday." : "Done. You won't get any more weekly updates."}</p></div>;
  }
  return <>
    <button type="button" className={`button primary ${styles.full}`} onClick={go} disabled={state === "busy"}>{kind === "confirm" ? "Yes, send me updates" : "Unsubscribe"}</button>
    {message ? <p className={styles.error} role="alert">{message}</p> : null}
  </>;
}

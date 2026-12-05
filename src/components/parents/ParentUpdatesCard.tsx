"use client";

import { useEffect, useState } from "react";
import styles from "@/components/parents/parents.module.css";
import { trackProductEvent } from "@/lib/product-analytics";

type Update = { status: "pending" | "active" | "paused" | "expired"; parentEmail: string; name: string } | null;

/** "Weekly update for a parent" at the bottom of /progress. The parent confirms by email before anything weekly is sent. */
export function ParentUpdatesCard() {
  const [update, setUpdate] = useState<Update | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsure, setUnsure] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/parent-updates", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((body: { enabled?: boolean; update?: Update } | null) => { if (active) setUpdate(body?.enabled ? body.update ?? null : undefined); })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function call(method: "POST" | "DELETE" | "PATCH", body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/parent-updates", { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const result = await response.json().catch(() => null) as { update?: Update; error?: string; emailed?: "sent" | "unknown" } | null;
      if (!response.ok) { setError(result?.error ?? "That didn't work. Try again in a minute."); return; }
      setUpdate(result?.update ?? null);
      setUnsure(result?.emailed === "unknown");
      trackProductEvent("parent_updates_change", { action: method === "POST" ? "request" : method === "DELETE" ? "stop" : "resume" });
    } catch {
      setError("That didn't work. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  if (update === undefined) return null;
  const request = () => call("POST", { parentEmail: email.trim(), studentName: name.trim(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });

  return <section className={styles.card} aria-labelledby="parent-updates-title">
    <h2 id="parent-updates-title">Weekly update for a parent</h2>
    {update && update.status !== "expired" ? <>
      <p className={styles.lede}>
        {update.status === "active" ? <><span className={styles.pill}>On</span>{update.parentEmail} · Mondays</>
          : update.status === "paused" ? "Paused after 3 quiet weeks."
          : `Waiting for ${update.parentEmail} to confirm.`}
        {update.status === "pending" && unsure ? " We couldn't check the email went out. If it doesn't arrive, cancel and send it again." : ""}
      </p>
      <div className={styles.row}>
        {update.status === "paused" ? <button type="button" onClick={() => call("PATCH")} disabled={busy}>Turn back on</button> : null}
        <button type="button" onClick={() => call("DELETE")} disabled={busy}>{update.status === "pending" ? "Cancel" : "Stop sending"}</button>
      </div>
    </> : <>
      <p className={styles.lede}>One short email each Monday: questions practised, scores, topics to work on, streak.{update?.status === "expired" ? " Your last request expired; send it again." : ""}</p>
      <label className={styles.field}>Parent&apos;s email<input type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} /></label>
      <label className={styles.field}>Your first name (what they&apos;ll see)<input type="text" autoComplete="given-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} /></label>
      <div className={styles.actions}><button type="button" className="button primary" onClick={request} disabled={busy || !email.trim() || !name.trim()}>Send for confirmation</button></div>
    </>}
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
  </section>;
}

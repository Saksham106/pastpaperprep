"use client";

import { useState } from "react";
import styles from "@/components/parents/parents.module.css";

/** The parent's one action. The server decides everything; we only follow its redirect. */
export function ParentPayButton({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/parent-pay/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const body = await response.json().catch(() => null) as { url?: unknown; paid?: unknown; error?: unknown } | null;
      if (response.ok && typeof body?.url === "string" && body.url.startsWith("https://checkout.stripe.com/")) {
        window.location.assign(body.url);
        return;
      }
      if (response.ok && body?.paid === true) { window.location.reload(); return; }
      setError(typeof body?.error === "string" ? body.error : "Checkout isn't available right now. Try again in a minute.");
    } catch {
      setError("Checkout isn't available right now. Try again in a minute.");
    }
    setBusy(false);
  }
  return <>
    <button type="button" className={`button primary ${styles.full}`} onClick={go} disabled={busy}>{busy ? "Opening checkout…" : "Continue to secure checkout"}</button>
    {error ? <p className={styles.error} role="alert">{error}</p> : null}
  </>;
}

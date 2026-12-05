"use client";

import { useState } from "react";

export function EmbedSnippet({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grade-calc-embed-code">
      <pre><code>{code}</code></pre>
      <button type="button" className="button secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); }
      }}>{copied ? "Copied" : "Copy code"}</button>
    </div>
  );
}

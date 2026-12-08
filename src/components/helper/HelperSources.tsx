"use client";

import { ArrowSquareOut } from "@phosphor-icons/react";
import { trackProductEvent } from "@/lib/product-analytics";
import type { HelperSource } from "@/lib/helper/web-search";
import styles from "./helper.module.css";

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** The web pages a reply cited, as small links that open in a new tab. */
export function HelperSources({ sources, analytics }: { sources: readonly HelperSource[]; analytics: Record<string, string | number | boolean | undefined> }) {
  return (
    <div className={styles.sources}>
      <small>Sources</small>
      <ol>
        {sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noopener noreferrer nofollow" onClick={() => trackProductEvent("helper_source_click", { ...analytics, host: hostOf(source.url) })}>
              <span>{source.title}</span>
              <em>{hostOf(source.url)}</em>
              <ArrowSquareOut weight="bold" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

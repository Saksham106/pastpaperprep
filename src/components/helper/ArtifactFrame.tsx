"use client";

import { useEffect, useRef, useState } from "react";
import { renderMermaid } from "@/components/helper/mermaid";
import { HELPER_NAME } from "@/lib/helper/config";
import { ARTIFACT_DEFAULT_HEIGHT, ARTIFACT_LIGHT_THEME, artifactDocument, artifactHeight, artifactToken, type ArtifactTheme, type HelperArtifact } from "@/lib/helper/artifacts";
import styles from "./helper.module.css";

/** The site's colours right now (light or dark), for the visual's frame. */
function pageTheme(): ArtifactTheme {
  if (typeof document === "undefined") return ARTIFACT_LIGHT_THEME;
  const root = document.documentElement;
  const read = (name: string, fallback: string) => getComputedStyle(root).getPropertyValue(name).trim() || fallback;
  return {
    dark: root.dataset.theme === "dark",
    ink: read("--ink", ARTIFACT_LIGHT_THEME.ink),
    muted: read("--muted", ARTIFACT_LIGHT_THEME.muted),
    surface: read("--surface", ARTIFACT_LIGHT_THEME.surface),
    line: read("--line", ARTIFACT_LIGHT_THEME.line),
    accent: read("--cobalt", ARTIFACT_LIGHT_THEME.accent),
    accentSoft: read("--cobalt-soft", ARTIFACT_LIGHT_THEME.accentSoft),
    success: read("--success", ARTIFACT_LIGHT_THEME.success),
    danger: read("--danger", ARTIFACT_LIGHT_THEME.danger),
    font: ARTIFACT_LIGHT_THEME.font,
  };
}

/**
 * One visual under a Pepper reply, in a sandboxed frame (scripts only, opaque origin, no network). The frame reports its
 * height through a token-gated message; anything else it sends is ignored.
 */
export function ArtifactFrame({ artifact }: { artifact: HelperArtifact }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [token] = useState(artifactToken);
  const [height, setHeight] = useState(ARTIFACT_DEFAULT_HEIGHT);
  const [document_, setDocument] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const theme = pageTheme();
    const build = (svg?: string | null) => {
      if (!live) return;
      setDocument(artifactDocument(artifact, { origin: window.location.origin, token, theme, svg }));
    };
    if (artifact.kind === "mermaid") void renderMermaid(artifact.content, theme).then(build);
    else build();
    return () => { live = false; };
  }, [artifact, token]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const next = artifactHeight(event.data, token);
      if (next !== null) setHeight(next);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token]);

  return (
    <figure className={styles.artifact}>
      <figcaption>{artifact.title}</figcaption>
      {document_ === null
        ? <div className={styles.artifactLoading} style={{ height: ARTIFACT_DEFAULT_HEIGHT / 2 }} aria-hidden="true" />
        : <iframe ref={frame} title={artifact.title} sandbox="allow-scripts" srcDoc={document_} referrerPolicy="no-referrer" style={{ height }} />}
    </figure>
  );
}

/** A visual from an earlier visit: only its title is kept, so the student can ask for it again. */
export function ArtifactGone({ title }: { title: string }) {
  return (
    <figure className={`${styles.artifact} ${styles.artifactGone}`}>
      <figcaption>{title}</figcaption>
      <p>This visual isn&apos;t kept after a reload. Ask {HELPER_NAME} to draw it again.</p>
    </figure>
  );
}

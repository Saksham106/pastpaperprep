"use client";

import { useEffect, useRef, useState } from "react";
import { renderMermaid } from "@/components/helper/mermaid";
import { HELPER_NAME } from "@/lib/helper/config";
import { ARTIFACT_DEFAULT_HEIGHT, ARTIFACT_LIGHT_THEME, artifactDocument, artifactHeight, artifactThemeMessage, artifactToken, type ArtifactTheme, type HelperArtifact } from "@/lib/helper/artifacts";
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

const themeKey = (theme: ArtifactTheme) => JSON.stringify(theme);

/** The site's colours, kept current: the theme switch sets data-theme on <html>, and "system" follows the OS. */
function usePageTheme(): ArtifactTheme {
  const [theme, setTheme] = useState(pageTheme);
  useEffect(() => {
    const update = () => setTheme((current) => {
      const next = pageTheme();
      return themeKey(next) === themeKey(current) ? current : next;
    });
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener("change", update);
    update();
    return () => { observer.disconnect(); media?.removeEventListener("change", update); };
  }, []);
  return theme;
}

/**
 * One visual under a Pepper reply, in a sandboxed frame (scripts only, opaque origin, no network). The frame reports its
 * height through a token-gated message; anything else it sends is ignored. When the site's theme changes, an SVG or HTML
 * visual gets the new colours as a message (a demo keeps its state); a Mermaid diagram is drawn again.
 */
export function ArtifactFrame({ artifact }: { artifact: HelperArtifact }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [token] = useState(artifactToken);
  const [height, setHeight] = useState(ARTIFACT_DEFAULT_HEIGHT);
  const [document_, setDocument] = useState<string | null>(null);
  const theme = usePageTheme();
  const latestTheme = useRef(theme);
  const mermaid = artifact.kind === "mermaid";
  // SVG and HTML visuals are built once, with the theme of the moment; Mermaid rebuilds with each theme.
  const buildTheme = mermaid ? theme : null;

  useEffect(() => {
    let live = true;
    const current = buildTheme ?? latestTheme.current;
    const build = (svg?: string | null) => {
      if (!live) return;
      setDocument(artifactDocument(artifact, { origin: window.location.origin, token, theme: current, svg }));
    };
    if (artifact.kind === "mermaid") void renderMermaid(artifact.content, current).then(build);
    else build();
    return () => { live = false; };
  }, [artifact, token, buildTheme]);

  const postTheme = () => {
    if (!mermaid) frame.current?.contentWindow?.postMessage(artifactThemeMessage(latestTheme.current, token), "*");
  };
  useEffect(() => {
    latestTheme.current = theme;
    // The frame's origin is opaque, so it can only be addressed as "*"; it checks the token and that we sent it.
    if (!mermaid) frame.current?.contentWindow?.postMessage(artifactThemeMessage(theme, token), "*");
  }, [theme, token, mermaid]);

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
        // onLoad: a theme change while the frame was still loading.
        : <iframe ref={frame} title={artifact.title} sandbox="allow-scripts" srcDoc={document_} referrerPolicy="no-referrer" style={{ height }} onLoad={postTheme} />}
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

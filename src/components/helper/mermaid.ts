"use client";

import { MERMAID_SCRIPT, mermaidConfig, type ArtifactTheme } from "@/lib/helper/artifacts";

// Draws a Mermaid diagram on the page, in Mermaid's strict mode (labels sanitised, no click handlers), and returns the
// SVG for the visual's sandboxed frame. The library loads once, and only when a reply has a diagram.

type MermaidApi = {
  initialize: (config: ReturnType<typeof mermaidConfig>) => void;
  render: (id: string, text: string) => Promise<{ svg: string }>;
};

let library: Promise<MermaidApi> | null = null;

function loadMermaid(): Promise<MermaidApi> {
  library ??= new Promise<MermaidApi>((resolve, reject) => {
    const ready = () => (window as unknown as { mermaid?: MermaidApi }).mermaid;
    if (ready()) return resolve(ready()!);
    const script = document.createElement("script");
    script.src = MERMAID_SCRIPT;
    script.async = true;
    script.onload = () => (ready() ? resolve(ready()!) : reject(new Error("Mermaid didn't load")));
    script.onerror = () => reject(new Error("Mermaid didn't load"));
    document.head.append(script);
  });
  // A failed load (offline for a moment) can be tried again by the next diagram.
  library.catch(() => { library = null; });
  return library;
}

let queue: Promise<unknown> = Promise.resolve();
let count = 0;

/** The diagram as SVG markup, or null when it can't be drawn (bad syntax, or the library didn't load). */
export function renderMermaid(source: string, theme: ArtifactTheme): Promise<string | null> {
  // One at a time: the theme is set globally before each render.
  const next = queue.then(async () => {
    try {
      const mermaid = await loadMermaid();
      mermaid.initialize(mermaidConfig(theme));
      count += 1;
      const { svg } = await mermaid.render(`pepper-diagram-${count}`, source);
      return svg;
    } catch {
      // Mermaid leaves its error graphic behind on a syntax error.
      document.getElementById(`dpepper-diagram-${count}`)?.remove();
      return null;
    }
  });
  queue = next;
  return next;
}

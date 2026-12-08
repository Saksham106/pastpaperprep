"use client";

import { artifactToken, MERMAID_SCRIPT, mermaidConfig, mermaidRendererDocument, parseRendered, type ArtifactTheme } from "@/lib/helper/artifacts";

// Draws Mermaid diagrams in one hidden, sandboxed renderer frame (opaque origin, no network, Mermaid's strict mode), so
// the model's diagram text is never parsed on the site's own page. The frame is made, and the library fetched, only
// when a reply first has a diagram; the visual's own frame then shows the SVG it returns.

/** How long a diagram may take, including loading the library the first time. */
const RENDER_MS = 20_000;

type Renderer = { frame: HTMLIFrameElement; token: string };
let renderer: Promise<Renderer> | null = null;

function startRenderer(): Promise<Renderer> {
  renderer ??= (async () => {
    // A same-origin fetch, cached for a year: the frame itself can't load scripts (opaque origin, no network).
    const response = await fetch(MERMAID_SCRIPT);
    if (!response.ok) throw new Error("Mermaid didn't load");
    const library = await response.text();
    const token = artifactToken();
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.title = "Diagram renderer";
    // Laid out (Mermaid measures text) but out of sight and out of the way.
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:720px;height:600px;border:0;visibility:hidden;pointer-events:none";
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { removeEventListener("message", onMessage); reject(new Error("Mermaid didn't start")); }, RENDER_MS);
      function onMessage(event: MessageEvent) {
        if (event.source !== frame.contentWindow) return;
        const message = parseRendered(event.data, token);
        if (!message || !("ready" in message)) return;
        clearTimeout(timer);
        removeEventListener("message", onMessage);
        resolve();
      }
      addEventListener("message", onMessage);
      frame.srcdoc = mermaidRendererDocument(library, { origin: window.location.origin, token });
      document.body.append(frame);
    });
    return { frame, token };
  })();
  // A failed start (offline for a moment) can be tried again by the next diagram.
  renderer.catch(() => {
    document.querySelectorAll("iframe[title='Diagram renderer']").forEach((frame) => frame.remove());
    renderer = null;
  });
  return renderer;
}

let count = 0;

/** The diagram as SVG markup, or null when it can't be drawn (bad syntax, or the renderer didn't start). */
export async function renderMermaid(source: string, theme: ArtifactTheme): Promise<string | null> {
  try {
    const { frame, token } = await startRenderer();
    count += 1;
    const id = `p${count}`;
    return await new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => finish(null), RENDER_MS);
      function finish(svg: string | null) {
        clearTimeout(timer);
        removeEventListener("message", onMessage);
        resolve(svg);
      }
      function onMessage(event: MessageEvent) {
        if (event.source !== frame.contentWindow) return;
        const message = parseRendered(event.data, token);
        if (message && "id" in message && message.id === id) finish(message.svg);
      }
      addEventListener("message", onMessage);
      // The frame's origin is opaque, so it can only be addressed as "*"; it checks the token and that we sent it.
      frame.contentWindow?.postMessage({ pepperRender: token, id, source, config: mermaidConfig(theme) }, "*");
    });
  } catch {
    return null;
  }
}

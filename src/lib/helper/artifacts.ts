// Visuals Pepper draws under a reply: a static SVG diagram or graph, a Mermaid flowchart, or a small interactive HTML
// demo. Browser-safe and shared: the server checks what the model wrote, the browser checks the stream again and builds
// the sandboxed page each one runs in.
//
// Every visual runs in an <iframe sandbox="allow-scripts"> (never allow-same-origin), so its scripts get an opaque
// origin: no cookies, storage, session or access to the page around it. A Content-Security-Policy inside the frame also
// blocks every network request (fetch, images, fonts, forms), so a visual can't send anything anywhere. SVG and Mermaid
// visuals run no script of their own at all: only ours, by nonce. Mermaid diagrams are drawn inside a separate sandboxed
// renderer frame (mermaidRendererDocument), in Mermaid's strict mode, so the model's diagram text is never parsed on the
// site's own page; the visual's frame then shows the finished SVG. Theme changes reach open frames as messages, so a
// demo keeps the student's slider positions when the site switches between light and dark.

export type HelperArtifactKind = "svg" | "mermaid" | "html";
export type HelperArtifact = { kind: HelperArtifactKind; title: string; content: string };

/** Most visuals under one reply. */
export const HELPER_MAX_ARTIFACTS = 2;
/**
 * Longest content per kind, in characters. A visual is written as a tool input, which counts toward the reply's
 * 8,000-token cap, so these stay well under it (about 4 characters a token).
 */
export const HELPER_ARTIFACT_LIMITS: Readonly<Record<HelperArtifactKind, number>> = { svg: 20_000, mermaid: 6_000, html: 24_000 };
export const HELPER_ARTIFACT_TITLE = 80;
/** Frame height bounds, in CSS pixels. */
export const ARTIFACT_MIN_HEIGHT = 120;
export const ARTIFACT_MAX_HEIGHT = 1200;
export const ARTIFACT_DEFAULT_HEIGHT = 280;

/**
 * Self-hosted Mermaid (public/helper-libs, MIT), loaded on the page only when a reply has a diagram. The version is in
 * the name, so it can be cached for good.
 */
export const MERMAID_SCRIPT = "/helper-libs/mermaid-12.4.1.min.js";

const KINDS: readonly HelperArtifactKind[] = ["svg", "mermaid", "html"];
const isKind = (value: unknown): value is HelperArtifactKind => KINDS.includes(value as HelperArtifactKind);

/** A refresh would navigate the frame away by itself; nothing a diagram needs. */
const META_REFRESH = /<meta[^>]+http-equiv\s*=\s*["']?\s*refresh/i;

/** A checked visual, or a reason it was refused (said back to Pepper as the tool's error). */
export function checkArtifact(value: unknown): { artifact: HelperArtifact } | { error: string } {
  const input = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  if (!input || !isKind(input.kind)) return { error: "kind must be \"svg\", \"mermaid\" or \"html\"." };
  const kind = input.kind;
  const title = typeof input.title === "string" ? input.title.replace(/\s+/g, " ").trim().slice(0, HELPER_ARTIFACT_TITLE) : "";
  const content = typeof input.content === "string" ? input.content.trim() : "";
  if (!title) return { error: "Give the visual a short title." };
  if (!content) return { error: "The visual is empty." };
  if (content.length > HELPER_ARTIFACT_LIMITS[kind]) {
    return { error: `That ${kind} is too long (${content.length} characters; the limit is ${HELPER_ARTIFACT_LIMITS[kind]}). Make it simpler.` };
  }
  if (kind === "svg" && !/^(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(content)) return { error: "An svg visual must be a single <svg> element (with a viewBox)." };
  if (kind === "svg" && !/<\/svg>$/i.test(content)) return { error: "The <svg> element isn't closed." };
  if (META_REFRESH.test(content)) return { error: "Visuals can't use a meta refresh." };
  return { artifact: { kind, title, content } };
}

/** The same check, for the browser reading the stream: null for anything it refuses. */
export function parseArtifact(value: unknown): HelperArtifact | null {
  const checked = checkArtifact(value);
  return "artifact" in checked ? checked.artifact : null;
}

/** Added to an earlier reply that showed visuals: the history sends their titles, not their contents. */
export function helperArtifactsNote(artifacts: readonly Pick<HelperArtifact, "kind" | "title">[]): string {
  return `[Showed ${artifacts.map((artifact) => `a ${artifact.kind} visual "${artifact.title}"`).join(", ")}]`;
}

/** The site's colours, read from the page so a visual matches light or dark mode. */
export type ArtifactTheme = { dark: boolean; ink: string; muted: string; surface: string; line: string; accent: string; accentSoft: string; success: string; danger: string; font: string };

export const ARTIFACT_LIGHT_THEME: ArtifactTheme = {
  dark: false, ink: "#191917", muted: "#66645f", surface: "#fafaf7", line: "#d8d8d1", accent: "#2f5bea", accentSoft: "#e3eaff", success: "#2f7052", danger: "#a3312c",
  font: "system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif",
};

/** Only plain colour and font values reach the frame's stylesheet. */
const SAFE_CSS_VALUE = /^[#a-z0-9(),.%\s/'"-]{1,120}$/i;
const css = (value: string, fallback: string) => (SAFE_CSS_VALUE.test(value) && !/[;{}<>\\]/.test(value) ? value : fallback);

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A random token for the frame's height messages, and the nonce for our own scripts. */
export function artifactToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Theme colours for Mermaid, which the renderer frame draws before the visual's frame shows it (see renderMermaid). */
export function mermaidConfig(theme: ArtifactTheme = ARTIFACT_LIGHT_THEME) {
  const vars = themeVars(theme);
  return {
    startOnLoad: false, securityLevel: "strict" as const, theme: "base" as const, fontFamily: vars.font,
    themeVariables: {
      darkMode: theme.dark, background: "transparent", fontFamily: vars.font, primaryColor: vars.accentSoft, primaryTextColor: vars.ink,
      primaryBorderColor: vars.accent, lineColor: vars.muted, secondaryColor: vars.surface, tertiaryColor: vars.surface, textColor: vars.ink,
    },
  };
}

function themeVars(theme: ArtifactTheme) {
  const fallback = theme.dark ? { ...ARTIFACT_LIGHT_THEME, ink: "#f0efe9", muted: "#aaa79e", surface: "#1b1c18", line: "#34352f", accent: "#7da2ff", accentSoft: "#202d50" } : ARTIFACT_LIGHT_THEME;
  return {
    ink: css(theme.ink, fallback.ink), muted: css(theme.muted, fallback.muted), surface: css(theme.surface, fallback.surface),
    line: css(theme.line, fallback.line), accent: css(theme.accent, fallback.accent), accentSoft: css(theme.accentSoft, fallback.accentSoft),
    success: css(theme.success, fallback.success), danger: css(theme.danger, fallback.danger), font: css(theme.font, fallback.font),
  };
}

export const ARTIFACT_FAILED = "This diagram didn't draw. Ask Pepper to try again.";

/**
 * The frame's document. `origin` is the site's, where height messages go; `token` gates those messages and is the nonce
 * our own script carries. A Mermaid visual arrives already drawn as `svg` (null when it failed to draw).
 */
export function artifactDocument(artifact: HelperArtifact, options: { origin: string; token: string; theme?: ArtifactTheme; svg?: string | null }): string {
  const { origin, token } = options;
  const theme = options.theme ?? ARTIFACT_LIGHT_THEME;
  const vars = themeVars(theme);
  // HTML visuals run their own inline scripts; SVG and Mermaid run only ours (a nonce turns every other script off).
  const html = artifact.kind === "html";
  const policy = [
    "default-src 'none'", `script-src ${html ? "'unsafe-inline'" : `'nonce-${token}'`}`, "style-src 'unsafe-inline'", "img-src data: blob:", "font-src data:",
    "connect-src 'none'", "media-src 'none'", "object-src 'none'", "frame-src 'none'", "worker-src 'none'", "form-action 'none'", "base-uri 'none'",
  ].join("; ");
  const nonce = html ? "" : ` nonce="${token}"`;
  const style = `:root{color-scheme:${theme.dark ? "dark" : "light"};${Object.entries(frameVars(theme)).map(([name, value]) => `${name}:${value}`).join(";")}}`
    + `html,body{margin:0;background:transparent}body{padding:12px;color:var(--ink);font:15px/1.5 ${vars.font};overflow-x:auto}`
    + "svg{max-width:100%;height:auto}.pp-svg{display:flex;justify-content:center}.pp-fail{margin:0;color:var(--muted);font-size:14px}"
    + "input,button,select{font:inherit;color:inherit}button{cursor:pointer}input[type=range]{accent-color:var(--accent)}";
  // Reports the body's height (the document's never shrinks below the frame; ResizeObserver catches a slider that
  // grows it) and keeps links from moving the frame away.
  const measure = `(function(){var t=${JSON.stringify(token)},o=${JSON.stringify(origin)},l=0;function r(){var b=document.body;if(!b)return;var h=Math.ceil(b.getBoundingClientRect().height);if(h!==l){l=h;parent.postMessage({pepperArtifact:t,height:h},o)}}`
    + "addEventListener('load',r);if(window.ResizeObserver)new ResizeObserver(r).observe(document.body);setTimeout(r,0);"
    + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(a)e.preventDefault()},true);"
    // The site switched between light and dark: new colours, same page (a demo keeps its slider positions).
    + "addEventListener('message',function(e){var d=e.data;if(e.source!==parent||!d||d.pepperTheme!==t||!d.vars)return;var s=document.documentElement.style;"
    + "for(var k in d.vars)if(/^--[a-z-]+$/.test(k)&&typeof d.vars[k]==='string')s.setProperty(k,d.vars[k]);s.colorScheme=d.dark?'dark':'light'})})();";
  const drawn = artifact.kind === "svg" ? artifact.content : artifact.kind === "mermaid" ? options.svg : null;
  const body = html ? artifact.content : drawn ? `<div class="pp-svg">${drawn}</div>` : `<p class="pp-fail">${escapeHtml(ARTIFACT_FAILED)}</p>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1"><style>${style}</style></head>`
    + `<body>${body}<script${nonce}>${measure}</script></body></html>`;
}

/** The CSS variables a visual draws with, as the frame's stylesheet and theme messages set them. */
function frameVars(theme: ArtifactTheme): Record<string, string> {
  const vars = themeVars(theme);
  return {
    "--ink": vars.ink, "--muted": vars.muted, "--surface": vars.surface, "--line": vars.line, "--accent": vars.accent,
    "--accent-soft": vars.accentSoft, "--success": vars.success, "--danger": vars.danger,
  };
}

/** Posted to an open SVG or HTML visual when the site's theme changes; the frame checks the token and the sender. */
export function artifactThemeMessage(theme: ArtifactTheme, token: string) {
  return { pepperTheme: token, dark: theme.dark, vars: frameVars(theme) };
}

/** Longest SVG the Mermaid renderer may hand back. */
export const MERMAID_MAX_SVG = 400_000;

/**
 * The hidden page Mermaid draws in: the library and our glue inline (by nonce), no network, sandboxed like a visual.
 * The site posts `{ pepperRender: token, id, source, config }`; the renderer posts back `{ pepperRendered: token, id,
 * svg }` (svg null when the diagram can't be drawn), and `{ pepperRendered: token, ready: true }` once it's loaded.
 * `library` is Mermaid's bundle, which contains no "</script" or "<script" (checked by a test).
 */
export function mermaidRendererDocument(library: string, options: { origin: string; token: string }): string {
  const { origin, token } = options;
  const policy = [
    "default-src 'none'", `script-src 'nonce-${token}'`, "style-src 'unsafe-inline'", "img-src data:", "font-src data:",
    "connect-src 'none'", "media-src 'none'", "object-src 'none'", "frame-src 'none'", "worker-src 'none'", "form-action 'none'", "base-uri 'none'",
  ].join("; ");
  const glue = `(function(){var t=${JSON.stringify(token)},o=${JSON.stringify(origin)};function send(m){m.pepperRendered=t;parent.postMessage(m,o)}`
    + "function tidy(id){['','d','i'].forEach(function(p){var e=document.getElementById(p+id);if(e)e.remove()})}"
    + "addEventListener('message',function(e){var d=e.data;if(e.source!==parent||!d||d.pepperRender!==t||typeof d.id!=='string'||!/^[a-z0-9]{1,24}$/.test(d.id))return;var id=d.id;"
    // A drawing whose box came out empty (labels measured as zero while the page wasn't laid out yet, as in a background
    // tab) is drawn again, up to three tries, then reported as not drawn.
    + "function draw(n){var r='m'+id+'x'+n;window.mermaid.render(r,String(d.source)).then(function(o){tidy(r);var s=o&&typeof o.svg==='string'?o.svg:null;"
    + "var v=s&&/viewBox=\"[-0-9.]+ [-0-9.]+ ([0-9.]+) ([0-9.]+)\"/.exec(s);if(v&&+v[1]<=16&&+v[2]<=16){if(n<3)return void setTimeout(function(){draw(n+1)},150);s=null}"
    + "send({id:id,svg:s})},function(){tidy(r);send({id:id,svg:null})})}"
    + "try{window.mermaid.initialize(d.config);draw(1)}catch(x){send({id:id,svg:null})}});"
    // Ready once the page is laid out: Mermaid measures text, and an unlaid page measures every label as zero.
    + "function ready(){setTimeout(function(){send({ready:true})},0)}if(document.readyState==='complete')ready();else addEventListener('load',ready)})();";
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"></head>`
    + `<body><script nonce="${token}">${library}</script><script nonce="${token}">${glue}</script></body></html>`;
}

/** A renderer reply: `ready`, or the SVG (null: couldn't draw) for diagram `id`. Anything else is null. */
export function parseRendered(data: unknown, token: string): { ready: true } | { id: string; svg: string | null } | null {
  const message = data && typeof data === "object" ? data as { pepperRendered?: unknown; ready?: unknown; id?: unknown; svg?: unknown } : null;
  if (!message || message.pepperRendered !== token) return null;
  if (message.ready === true) return { ready: true };
  if (typeof message.id !== "string") return null;
  const svg = typeof message.svg === "string" && message.svg.length <= MERMAID_MAX_SVG && /^<svg[\s>]/.test(message.svg.trimStart()) ? message.svg : null;
  return { id: message.id, svg };
}

/** The height a frame reported, clamped, or null for any other message. */
export function artifactHeight(data: unknown, token: string): number | null {
  const message = data && typeof data === "object" ? data as { pepperArtifact?: unknown; height?: unknown } : null;
  if (!message || message.pepperArtifact !== token || typeof message.height !== "number" || !Number.isFinite(message.height)) return null;
  return Math.min(ARTIFACT_MAX_HEIGHT, Math.max(ARTIFACT_MIN_HEIGHT, Math.ceil(message.height)));
}

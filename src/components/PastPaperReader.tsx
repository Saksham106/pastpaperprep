"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { ArrowsOut, CaretLeft, CaretRight, DownloadSimple, MagnifyingGlassMinus, MagnifyingGlassPlus, SlidersHorizontal } from "@phosphor-icons/react/dist/ssr";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PaperAttemptTimer } from "./PaperAttemptTimer";
import { PastPaperPdfPage } from "./PastPaperPdfPage";
import { loadPaperPdfLibrary } from "../lib/paper-pdf-library";
import { PDFJS_WORKER_URL } from "../lib/pdfjs-assets";
import { trackProductEvent } from "../lib/product-analytics";
import styles from "./PastPaperReader.module.css";

export type { PaperReaderConfig } from "../lib/paper-reader-config";
import { DEFAULT_PAPER_READER_CONFIG, paperDocumentKinds, type PaperDocumentKind, type PaperReaderConfig } from "../lib/paper-reader-config";

export type { PaperDocumentKind } from "../lib/paper-reader-config";
const documentTitle = (paper: PaperReaderConfig, kind: PaperDocumentKind) => kind === "question" ? "Question paper" : kind === "markscheme" ? "Mark scheme" : paper.insertLabel ?? "Insert";
const downloadSuffix = (paper: PaperReaderConfig, kind: PaperDocumentKind) => kind === "question" ? "qp" : kind === "markscheme" ? "ms" : (paper.insertLabel ?? "insert").toLowerCase().replace(/ /g, "-");
/** Zoom is relative to the fit width (at most 820 px): half of it up to 3×, in steps of 1.25×. */
export const PAPER_ZOOM = { min: 0.5, max: 3, step: 1.25 } as const;
/** Snapping to fit width suits the buttons and keys; a trackpad or pinch moves in small steps and must not snap back. */
export const clampPaperZoom = (scale: number, snap = true) => Math.min(PAPER_ZOOM.max, Math.max(PAPER_ZOOM.min, snap && Math.abs(scale - 1) < 0.04 ? 1 : scale));
/** The page width at zoom 1: the stage less the page's padding, never above 820 px, on an 8 px grid. */
export const paperFitWidth = (stageWidth: number) => Math.max(100, Math.round(Math.min(stageWidth - 32, 820) / 8) * 8);
/** True at most once per 1.5 s (and records the time), so a pinch or wheel burst sends one zoom event. */
function zoomEventDue(last: { current: number }): boolean {
  const now = Date.now();
  if (now - last.current <= 1500) return false;
  last.current = now;
  return true;
}
const spread = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

type ReaderProps = { paper?: PaperReaderConfig; kind?: PaperDocumentKind; onKindChange?: (kind: PaperDocumentKind) => void; analyticsBank?: string };

/** The PDF viewer: one toolbar row and the page stage. Page identity, facts and links live in the page around it.
 * Pass `kind` + `onKindChange` to let a parent (the marking workspace) choose the document. */
export function PastPaperReader({ paper = DEFAULT_PAPER_READER_CONFIG, ...rest }: ReaderProps) {
  return <PastPaperReaderSession key={paper.id} paper={paper} {...rest} />;
}

function PastPaperReaderSession({ paper, kind: controlledKind, onKindChange, analyticsBank }: ReaderProps & { paper: PaperReaderConfig }) {
  const [focused, setFocused] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const focusButton = useRef<HTMLButtonElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const wasFocused = useRef(false);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!focused) {
      if (dialog.open) dialog.close();
      dialog.setAttribute("open", "");
      if (wasFocused.current) focusButton.current?.focus();
      wasFocused.current = false;
      return;
    }
    wasFocused.current = true;
    dialog.close(); dialog.showModal(); exitButton.current?.focus();
    const previous = window.document.body.style.overflow;
    window.document.body.style.overflow = "hidden";
    return () => { window.document.body.style.overflow = previous; };
  }, [focused]);
  // Loaded documents are kept per source, so switching tabs back and forth never re-fetches or re-parses a PDF.
  const [loaded, setLoaded] = useState<Record<string, { retry: number; pdf: PDFDocumentProxy | null; error: boolean }>>({});
  const documents = useRef(new Map<string, PDFDocumentProxy>());
  const scrollFrame = useRef(0);
  const pendingAnchor = useRef<(() => void) | null>(null);
  const [retry, setRetry] = useState(0);
  const [ownKind, setOwnKind] = useState<PaperDocumentKind>("question");
  const kinds = paperDocumentKinds(paper);
  const kind = kinds.includes(controlledKind ?? ownKind) ? controlledKind ?? ownKind : "question";
  const title = documentTitle(paper, kind);
  const src = paper.sources[kind] ?? paper.sources.question;
  const entry = loaded[src];
  const current = entry && (entry.pdf || entry.retry === retry) ? entry : null;
  const pdf = current?.pdf ?? null;
  const error = current?.error ?? false;
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef({ question: 0, markscheme: 0, insert: 0 });
  const scrollAnchors = useRef({ question: { page: 1, fraction: 0 }, markscheme: { page: 1, fraction: 0 }, insert: { page: 1, fraction: 0 } });
  const [mode, setMode] = useState<"scroll" | "single">("scroll");
  const [scale, setScale] = useState(1);
  const [stageWidth, setStageWidth] = useState(0);
  const renderWidth = Math.round(paperFitWidth(stageWidth) * scale);
  // Where the middle of the stage was before a zoom, as shares of the content, so zooming keeps it in place.
  const zoomAnchor = useRef<{ x: number; y: number } | null>(null);
  const pinch = useRef<{ spread: number; scale: number } | null>(null);
  const liveScale = useRef(1);
  const lastZoomEvent = useRef(0);
  const [positions, setPositions] = useState({ question: 1, markscheme: 1, insert: 1 });
  const [editing, setEditing] = useState({ kind, page: 1, value: "1" });
  const pageNumber = Math.min(positions[kind], pdf?.numPages || positions[kind]);
  const draft = editing.kind === kind && editing.page === pageNumber ? editing.value : String(pageNumber);
  // Record where the reader is in the current geometry now, rather than in a frame that may run
  // after Focus view, zoom, mode or the document has already changed the layout.
  function flushScrollAnchor() {
    cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = 0;
    const capture = pendingAnchor.current;
    pendingAnchor.current = null;
    capture?.();
  }
  function zoomTo(next: number, via: "button" | "key" | "wheel" | "pinch" | "double_click") {
    const target = clampPaperZoom(next, via !== "wheel" && via !== "pinch");
    // Many wheel or pinch events arrive before the next render: each builds on the last one, not on a stale state.
    if (target === liveScale.current) return;
    liveScale.current = target;
    const stage = stageRef.current;
    if (stage && stage.scrollWidth && stage.scrollHeight) {
      zoomAnchor.current = { x: (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth, y: (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight };
    }
    flushScrollAnchor();
    setScale(target);
    // One event per burst: a pinch or wheel fires dozens of steps.
    if (zoomEventDue(lastZoomEvent)) trackProductEvent("past_paper_zoom", { bank: analyticsBank ?? "unknown", via, percent: Math.round(target * 100) });
  }
  function selectDocument(next: PaperDocumentKind) {
    flushScrollAnchor();
    if (next === kind) return;
    if (onKindChange) onKindChange(next); else setOwnKind(next);
  }
  function goTo(value: number) {
    const next = Math.max(1, Math.min(pdf?.numPages || 1, Number.isFinite(value) ? Math.trunc(value) : pageNumber));
    scrollAnchors.current[kind] = { page: next, fraction: 0 };
    if (mode === "scroll" && stageRef.current) {
      const target = stageRef.current.querySelector<HTMLElement>(`[data-paper-page="${next}"]`);
      if (target) { stageRef.current.scrollTop = target.offsetTop; scrollPositions.current[kind] = target.offsetTop; }
    } else if (stageRef.current) stageRef.current.scrollTop = 0;
    setPositions(previous => ({ ...previous, [kind]: next })); setEditing({ kind, page: next, value: String(next) });
  }
  // A question card links to "#q<number>": the stage opens the question paper at that question's page once the PDF loads.
  useEffect(() => {
    const number = /^#q(\d{1,3})$/.exec(window.location.hash)?.[1];
    const page = number ? paper.questionPages?.[Number(number)] : undefined;
    if (page) scrollAnchors.current.question = { page, fraction: 0 };
  }, [paper.questionPages]);
  useEffect(() => {
    if (documents.current.has(src)) return;
    let disposed = false;
    let finished = false;
    let task: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined;
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch(src, { signal: abort.signal, credentials: "same-origin" });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) throw new Error("PDF unavailable");
        const data = new Uint8Array(await response.arrayBuffer());
        if (disposed) return;
        const pdfjs = await loadPaperPdfLibrary();
        if (disposed) return;
        pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
        task = pdfjs.getDocument({ data });
        const document = await task.promise;
        if (disposed) return;
        finished = true;
        documents.current.set(src, document);
        setLoaded(previous => ({ ...previous, [src]: { retry, pdf: document, error: false } }));
      } catch { if (!disposed) setLoaded(previous => ({ ...previous, [src]: { retry, pdf: null, error: true } })); }
    }
    void load();
    return () => { disposed = true; abort.abort(); if (!finished) void task?.destroy(); };
  }, [src, retry]);
  useEffect(() => {
    const cache = documents.current;
    return () => { for (const document of cache.values()) void document.destroy(); cache.clear(); };
  }, []);
  useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !pdf) return;
    // A read still queued from before this layout change would measure the new geometry; drop it.
    cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = 0;
    pendingAnchor.current = null;
    const anchor = scrollAnchors.current[kind];
    const target = stage.querySelector<HTMLElement>(`[data-paper-page="${anchor.page}"]`);
    stage.scrollTop = mode === "scroll" ? target && target.offsetHeight > 0 ? target.offsetTop + anchor.fraction * target.offsetHeight : scrollPositions.current[kind] : 0;
  }, [pdf, kind, mode, focused, renderWidth]);
  // After a zoom: keep the point that was in the middle of the stage there (across, and down in single-page mode;
  // scroll mode restores the page position above).
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const point = zoomAnchor.current;
    if (!stage || !point) return;
    zoomAnchor.current = null;
    stage.scrollLeft = point.x * stage.scrollWidth - stage.clientWidth / 2;
    if (mode === "single") stage.scrollTop = point.y * stage.scrollHeight - stage.clientHeight / 2;
  }, [renderWidth, mode]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => setStageWidth(stage.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);
  // A trackpad pinch arrives as ctrl+wheel and a touch pinch as two fingers: both zoom the paper, not the page.
  // Non-passive listeners so the browser doesn't zoom the whole site; one finger still scrolls natively.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    zoomTo(liveScale.current * Math.exp(-event.deltaY / 200), "wheel");
  });
  const onTouch = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 2) { pinch.current = null; return; }
    event.preventDefault();
    if (!pinch.current || event.type === "touchstart") { pinch.current = { spread: spread(event.touches), scale: liveScale.current }; return; }
    zoomTo(pinch.current.scale * (spread(event.touches) / pinch.current.spread), "pinch");
  });
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const wheel = (event: WheelEvent) => onWheel(event);
    const touch = (event: TouchEvent) => onTouch(event);
    stage.addEventListener("wheel", wheel, { passive: false });
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) stage.addEventListener(type, touch as EventListener, { passive: false });
    return () => {
      stage.removeEventListener("wheel", wheel);
      for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) stage.removeEventListener(type, touch as EventListener);
    };
  }, []);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !pdf || mode !== "scroll" || typeof IntersectionObserver === "undefined") return;
    const visible = new Map<Element, IntersectionObserverEntry>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.set(entry.target, entry); else visible.delete(entry.target);
      }
      const nearest = [...visible.values()].sort((a, b) => b.intersectionRect.height - a.intersectionRect.height)[0];
      const number = Number((nearest?.target as HTMLElement | undefined)?.dataset.paperPage);
      if (number) setPositions(previous => previous[kind] === number ? previous : { ...previous, [kind]: number });
    }, { root: stage, threshold: [0, .25, .5, .75] });
    stage.querySelectorAll("[data-paper-page]").forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [pdf, kind, mode]);
  // Double-clicking a page enlarges it (2×), and again goes back to fit width.
  const toggleZoom = () => zoomTo(scale > 1 ? 1 : 2, "double_click");
  return <article className={styles.reader}>
    <dialog ref={dialogRef} open aria-label={focused ? `${paper.title} · Focus view` : "Paper reader"} aria-modal={focused ? true : undefined} className={`${styles.viewer} ${focused ? styles.focused : ""}`} onCancel={event => { event.preventDefault(); flushScrollAnchor(); setFocused(false); }} onKeyDown={event => { if (event.key === "Escape" && focused) { event.preventDefault(); flushScrollAnchor(); setFocused(false); } }}>
      {focused && <div className={styles.focusHeading}><span>{paper.title}</span><button type="button" ref={exitButton} onClick={() => { flushScrollAnchor(); setFocused(false); }}>Exit focus view</button></div>}
      <div className={styles.toolbar} aria-label="Paper tools">
        <div role="tablist" aria-label="Document" className={styles.tabs}>{kinds.map((type, index) => <button key={type} id={`paper-tab-${type}`} role="tab" aria-selected={kind === type} aria-controls="paper-panel" tabIndex={kind === type ? 0 : -1} onClick={() => selectDocument(type)} onKeyDown={event => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
            event.preventDefault(); const next = event.key === "Home" ? kinds[0] : event.key === "End" ? kinds[kinds.length - 1] : kinds[(index + (event.key === "ArrowLeft" ? kinds.length - 1 : 1)) % kinds.length];
            selectDocument(next); window.document.getElementById(`paper-tab-${next}`)?.focus();
          }
        }}>{documentTitle(paper, type)}</button>)}</div>
        {paper.durationMinutes !== null && <PaperAttemptTimer durationMinutes={paper.durationMinutes} analyticsBank={analyticsBank} />}
        <div className={styles.pagination} aria-label="Page controls">
          <button type="button" aria-label="Previous page" disabled={!pdf || pageNumber === 1} onClick={() => goTo(pageNumber - 1)}><CaretLeft aria-hidden="true" weight="bold" /></button>
          <label><span className={styles.visuallyHidden}>Page</span><input aria-label="Page number" type="number" inputMode="numeric" min={1} max={pdf?.numPages || 1} disabled={!pdf} value={draft} onChange={event => setEditing({ kind, page: pageNumber, value: event.target.value })} onBlur={() => goTo(Number(draft))} onKeyDown={event => { if (event.key === "Enter") goTo(Number(draft)); }} /></label><span>/ {pdf?.numPages ?? "…"}</span>
          <button type="button" aria-label="Next page" disabled={!pdf || pageNumber === pdf.numPages} onClick={() => goTo(pageNumber + 1)}><CaretRight aria-hidden="true" weight="bold" /></button>
        </div>
        <div className={styles.zoom} role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom out" title="Zoom out" disabled={scale <= PAPER_ZOOM.min + 1e-6} onClick={() => zoomTo(scale / PAPER_ZOOM.step, "button")}><MagnifyingGlassMinus aria-hidden="true" weight="bold" /></button>
          <button type="button" className={styles.zoomLevel} aria-label={`Zoom ${Math.round(scale * 100)}%, reset to fit width`} title="Fit width" disabled={scale === 1} onClick={() => zoomTo(1, "button")}>{Math.round(scale * 100)}%</button>
          <button type="button" aria-label="Zoom in" title="Zoom in" disabled={scale >= PAPER_ZOOM.max - 1e-6} onClick={() => zoomTo(scale * PAPER_ZOOM.step, "button")}><MagnifyingGlassPlus aria-hidden="true" weight="bold" /></button>
        </div>
        <details className={styles.view}><summary aria-label="View options"><SlidersHorizontal aria-hidden="true" /><span>View</span></summary><div className={styles.viewMenu}>
          <label>Pages<select aria-label="Reading mode" value={mode} onChange={event => { flushScrollAnchor(); setMode(event.target.value as "scroll" | "single"); }}><option value="scroll">Scroll pages</option><option value="single">Single page</option></select></label>
        </div></details>
        <a className={styles.iconButton} href={src} rel="nofollow" download={`${paper.id}_${downloadSuffix(paper, kind)}.pdf`} aria-label={`Download ${title.toLowerCase()} PDF`} title={`Download ${title.toLowerCase()}`}><DownloadSimple aria-hidden="true" weight="bold" /></a>
        <button className={styles.iconButton} type="button" ref={focusButton} hidden={focused} aria-label="Focus view" title="Focus view" onClick={() => { flushScrollAnchor(); setFocused(true); }}><ArrowsOut aria-hidden="true" weight="bold" /></button>
      </div>
      <div ref={stageRef} onScroll={() => {
        const stage = stageRef.current;
        if (mode !== "scroll" || !stage || !pdf) return;
        scrollPositions.current[kind] = stage.scrollTop;
        // Layout reads run at most once per frame; the cheap scrollTop read above stays per-event.
        // flushScrollAnchor() takes a pending read early, before anything changes the page geometry.
        if (scrollFrame.current) return;
        pendingAnchor.current = () => {
          const top = stage.scrollTop;
          const node = [...stage.querySelectorAll<HTMLElement>("[data-paper-page]")].find(page => page.offsetHeight > 0 && page.offsetTop <= top && page.offsetTop + page.offsetHeight > top);
          if (node) scrollAnchors.current[kind] = { page: Number(node.dataset.paperPage), fraction: (top - node.offsetTop) / node.offsetHeight };
        };
        scrollFrame.current = requestAnimationFrame(flushScrollAnchor);
      }} onKeyDown={event => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const next = event.key === "+" || event.key === "=" ? scale * PAPER_ZOOM.step : event.key === "-" ? scale / PAPER_ZOOM.step : event.key === "0" ? 1 : null;
        if (next === null) return;
        event.preventDefault();
        zoomTo(next, "key");
      }} className={styles.stage} id="paper-panel" role="tabpanel" tabIndex={0} aria-labelledby={`paper-tab-${kind}`}>
        {error ? <div className={styles.error} role="alert">The PDF could not be loaded. Please try again.<button type="button" onClick={() => setRetry(value => value + 1)}>Retry PDF</button></div> : pdf ? mode === "single" ? <PastPaperPdfPage key={src} pdf={pdf} number={pageNumber} title={title} width={renderWidth} onDoubleClick={toggleZoom} /> : <div className={styles.pageStack}>{Array.from({ length: pdf.numPages }, (_, index) => index + 1).map(number => <div key={`${src}-${number}`} data-paper-page={number} className={styles.scrollPage} style={{ width: renderWidth + 32 }} aria-label={`${title}, page ${number}`}>
          {Math.abs(number - pageNumber) <= 1 ? <PastPaperPdfPage pdf={pdf} number={number} title={title} width={renderWidth} onDoubleClick={toggleZoom} /> : <span className={styles.pagePlaceholder}>Page {number}</span>}
        </div>)}</div> : <div className={styles.skeleton} role="status">Loading original PDF…</div>}
      </div>
    </dialog>
  </article>;
}

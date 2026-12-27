"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import styles from "./PastPaperReader.module.css";

/** iOS Safari refuses canvases above 16,777,216 pixels; stay under it so a zoomed page still draws. */
const MAX_CANVAS_PIXELS = 16_000_000;

/**
 * A zoom redraws once its steps stop. A lone step (button, key, double-click) starts after the short wait, which is
 * just long enough to see whether a wheel or pinch step follows it; the steps of a burst each restart the long one.
 * A drawing stretched past the limit looks blurry, so a long zoom in also redraws on the way, once per long wait at most.
 */
const ZOOM_STEP_WAIT_MS = 40;
const ZOOM_BURST_WAIT_MS = 120;
const ZOOM_STRETCH_LIMIT = 1.5;

/** The device-pixel ratio a page of this CSS size can use: up to 2, lowered for very large zoomed pages. */
export function canvasRatio(cssWidth: number, cssHeight: number, devicePixelRatio = 1): number {
  const wanted = Math.min(devicePixelRatio || 1, 2);
  const area = cssWidth * cssHeight;
  return area > 0 ? Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / area)) : wanted;
}

/**
 * One PDF page drawn at `width` CSS pixels (the reader's fit width × its zoom). While a new zoom renders, the
 * previous drawing stays on screen, stretched to the new size, so zooming never blanks the page.
 */
export function PastPaperPdfPage({ pdf, number, title, width, onDoubleClick }: { pdf: PDFDocumentProxy; number: number; title: string; width: number; onDoubleClick?: (event: MouseEvent<HTMLDivElement>) => void }) {
  const slot = useRef<HTMLDivElement>(null);
  // What the canvas in the slot shows. Only a page that is already on screen can wait for its sharper drawing.
  const drawn = useRef<{ pdf: PDFDocumentProxy; number: number; width: number } | null>(null);
  const lastStep = useRef(-Infinity);
  const lastDraw = useRef(-Infinity);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ number: number; width: number; retry: number; status: "ready" | "error" } | null>(null);
  const samePage = result?.number === number && result.retry === retry;
  const status = samePage ? result.width === width || result.status === "ready" ? result.status : "loading" : "loading";
  useEffect(() => {
    let disposed = false;
    let task: RenderTask | undefined;
    async function draw() {
      lastDraw.current = performance.now();
      try {
        const page = await pdf.getPage(number);
        if (disposed) return;
        // Each render owns its canvas: cancelled tasks can never write into a newer page.
        const canvas = window.document.createElement("canvas");
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `${title}, page ${number} of ${pdf.numPages}`);
        const natural = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: width / natural.width });
        const ratio = canvasRatio(viewport.width, viewport.height, window.devicePixelRatio);
        canvas.width = Math.round(viewport.width * ratio);
        canvas.height = Math.round(viewport.height * ratio);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        task = page.render({ canvas, canvasContext: context, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
        await task.promise;
        if (!disposed) { slot.current?.replaceChildren(canvas); drawn.current = { pdf, number, width }; canvas.dataset.rendered = "true"; setResult({ number, width, retry, status: "ready" }); }
      } catch { if (!disposed) { drawn.current = null; setResult({ number, width, retry, status: "error" }); } }
    }
    const now = performance.now();
    const old = drawn.current?.pdf === pdf && drawn.current.number === number ? drawn.current : null;
    const blurry = old !== null && width > old.width * ZOOM_STRETCH_LIMIT && now - lastDraw.current >= ZOOM_BURST_WAIT_MS;
    const wait = now - lastStep.current < ZOOM_BURST_WAIT_MS ? ZOOM_BURST_WAIT_MS : ZOOM_STEP_WAIT_MS;
    lastStep.current = now;
    let timer: number | undefined;
    if (old && !blurry) timer = window.setTimeout(() => void draw(), wait);
    else void draw();
    return () => { disposed = true; window.clearTimeout(timer); task?.cancel(); };
  }, [pdf, number, title, width, retry]);
  return <div className={styles.pageArea}>
    {status === "loading" && <div className={styles.skeleton} role="status">Rendering page {number}…</div>}
    {status === "error" && <div className={styles.error} role="alert">This page could not be rendered. <button onClick={() => setRetry(value => value + 1)}>Retry page</button></div>}
    <div ref={slot} className={styles.canvasSlot} onDoubleClick={onDoubleClick} style={{ width: width + 32, visibility: status === "ready" ? "visible" : "hidden" }} />
  </div>;
}

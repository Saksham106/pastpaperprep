"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { CornersOut, Minus, Plus, X } from "@phosphor-icons/react";
import { SourceCropImage } from "@/components/SourceCropImage";
import type { BankSlug } from "@/lib/banks";
import { isImageSize, type ImageSize } from "@/lib/image-sizes";
import type { VisibleImageCrop } from "@/lib/reviewed-blank-tails";
import { trimmedSize } from "@/lib/question-trims";

/** An empty `src` is a page still being signed again (its link failed): a blank box of the same size. */
/** visibleHeight: a multiple-choice crop shown without its blank tail (src/lib/question-trims.ts). */
export type ZoomImage = { src: string; alt: string; size?: ImageSize | null; crop?: VisibleImageCrop | null; visibleHeight?: number | null };

/** Never more than this many times the size the question has on the page: scans blur past it. */
export const ZOOM_MAX_OF_PAGE = 3;
const STEP = 1.25;
const WIDEST = 1400;

/** Space the sheet may use: room for the close button above and the zoom bar below. */
function frame(viewport: { width: number; height: number }) {
  const phone = viewport.width < 600;
  return { width: viewport.width - (phone ? 20 : 128), height: viewport.height - (phone ? 172 : 204) };
}

/**
 * The opening width: the whole question on screen when it fits, never smaller than it is on the
 * page (a long multi-page question would shrink otherwise), never wider than the screen.
 */
export function fitWidth(sizes: readonly (ImageSize | null | undefined)[], viewport: { width: number; height: number }, pageWidth: number): number {
  const room = frame(viewport);
  const known = sizes.filter(isImageSize);
  const heightPerWidth = known.length ? known.reduce((sum, [width, height]) => sum + height / width, 0) : 0.7;
  const fitsScreen = room.height / heightPerWidth;
  return Math.round(Math.max(1, Math.min(room.width, WIDEST, Math.max(pageWidth, fitsScreen))));
}

/** Zoom factors relative to the opening width: down to the page size, up to 3× the page size. */
export function zoomLimits(fit: number, pageWidth: number): { min: number; max: number } {
  const page = pageWidth > 0 ? pageWidth / fit : 1;
  return { min: Math.min(1, page), max: Math.max(1, page * ZOOM_MAX_OF_PAGE) };
}

export const clampZoom = (scale: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, scale));
export const stepZoom = (scale: number, direction: 1 | -1, limits: { min: number; max: number }) => clampZoom(scale * STEP ** direction, limits);

const spread = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

/**
 * A question's images, large, over a dimmed page. − / + / fit, a two-finger pinch, ctrl+wheel (trackpad pinch)
 * and + / - / 0 keys zoom; the ✕, Escape or a click on the dimmed area close it.
 */
export function QuestionImageZoom({ images, bankSlug, questionId, label, pageWidth, startPage = 0, onClose }: {
  images: readonly ZoomImage[];
  bankSlug: BankSlug;
  questionId: string;
  label: string;
  /** The question's width on the page, so the % reads "how much bigger than on the page". */
  pageWidth: number;
  /** The page the student tapped, scrolled to on opening. */
  startPage?: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [scale, setScale] = useState(1);
  const fit = fitWidth(images.map((image) => trimmedSize(image.size, image.visibleHeight)), viewport, pageWidth);
  const limits = zoomLimits(fit, pageWidth);
  const width = Math.round(fit * scale);
  const percent = Math.round((width / (pageWidth > 0 ? pageWidth : fit)) * 100);
  // The point in the middle of the screen, as a share of the sheet, so zooming keeps it there.
  const anchor = useRef<{ x: number; y: number } | null>(null);
  const pinch = useRef<{ spread: number; scale: number } | null>(null);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === "function") node.showModal();
    else node.setAttribute("open", "");
    const page = startPage > 0 ? scroller.current?.querySelector(".question-zoom-sheet")?.children[startPage] : null;
    if (page instanceof HTMLElement && scroller.current) scroller.current.scrollTop = page.offsetTop - 16;
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
    // Opening only: later page changes (a re-signed link) keep the student's place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoomTo = (next: number) => {
    const area = scroller.current;
    if (area && area.scrollWidth && area.scrollHeight) {
      anchor.current = { x: (area.scrollLeft + area.clientWidth / 2) / area.scrollWidth, y: (area.scrollTop + area.clientHeight / 2) / area.scrollHeight };
    }
    setScale(clampZoom(next, limits));
  };

  useLayoutEffect(() => {
    const area = scroller.current;
    const point = anchor.current;
    if (!area || !point) return;
    anchor.current = null;
    area.scrollLeft = point.x * area.scrollWidth - area.clientWidth / 2;
    area.scrollTop = point.y * area.scrollHeight - area.clientHeight / 2;
  }, [width]);

  // A trackpad pinch arrives as ctrl+wheel and a touch pinch as two-finger touches. Both need
  // non-passive listeners so the page itself doesn't zoom; one finger still scrolls natively.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    zoomTo(scale * Math.exp(-event.deltaY / 120));
  });
  const onTouch = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 2) { pinch.current = null; return; }
    event.preventDefault();
    if (!pinch.current || event.type === "touchstart") { pinch.current = { spread: spread(event.touches), scale }; return; }
    zoomTo(pinch.current.scale * (spread(event.touches) / pinch.current.spread));
  });
  useEffect(() => {
    const area = scroller.current;
    if (!area) return;
    const wheel = (event: WheelEvent) => onWheel(event);
    const touch = (event: TouchEvent) => onTouch(event);
    area.addEventListener("wheel", wheel, { passive: false });
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) area.addEventListener(type, touch as EventListener, { passive: false });
    return () => {
      area.removeEventListener("wheel", wheel);
      for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) area.removeEventListener(type, touch as EventListener);
    };
  }, []);

  const close = () => {
    const node = dialog.current;
    if (node?.open && typeof node.close === "function") node.close();
    else onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const next = event.key === "+" || event.key === "=" ? stepZoom(scale, 1, limits) : event.key === "-" ? stepZoom(scale, -1, limits) : event.key === "0" ? 1 : null;
    if (next === null) return;
    event.preventDefault();
    zoomTo(next);
  };

  return (
    <dialog ref={dialog} className="question-zoom" aria-label={label} onClose={onClose} onKeyDown={onKeyDown}>
      {/* Only a press and release both on the dimmed area close it, so panning out of the sheet doesn't. */}
      <div ref={scroller} className="question-zoom-scroll" data-zoomed={scale > 1 || undefined}
        onPointerDown={(event) => { pressedBackdrop.current = event.target === event.currentTarget; }}
        onClick={(event) => { if (pressedBackdrop.current && event.target === event.currentTarget) close(); }}>
        <div className="question-zoom-sheet" style={{ width }}>
          {images.map((image, index) => image.src
            ? <SourceCropImage key={image.src} bankSlug={bankSlug} questionId={questionId} src={image.src} alt={image.alt} crop={image.crop} size={image.size} visibleHeight={image.visibleHeight} />
            : <span key={`loading-${index}`} className="question-zoom-loading" role="img" aria-label={`${image.alt}, loading`} style={{ aspectRatio: image.size ? `${image.size[0]} / ${trimmedSize(image.size, image.visibleHeight)![1]}` : "1 / 0.7" }} />)}
        </div>
      </div>
      <button type="button" className="question-zoom-close" aria-label="Close" onClick={close}><X weight="bold" aria-hidden="true" /></button>
      <div className="question-zoom-bar" role="toolbar" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" disabled={scale <= limits.min + 1e-6} onClick={() => zoomTo(stepZoom(scale, -1, limits))}><Minus weight="bold" aria-hidden="true" /></button>
        <output aria-live="polite">{percent}%</output>
        <button type="button" aria-label="Zoom in" disabled={scale >= limits.max - 1e-6} onClick={() => zoomTo(stepZoom(scale, 1, limits))}><Plus weight="bold" aria-hidden="true" /></button>
        <span className="question-zoom-divider" aria-hidden="true" />
        <button type="button" className="question-zoom-fit" aria-label="Fit to screen" title="Fit to screen" aria-pressed={Math.abs(scale - 1) < 1e-6} onClick={() => zoomTo(1)}><CornersOut weight="bold" aria-hidden="true" /><span aria-hidden="true">Fit</span></button>
      </div>
    </dialog>
  );
}

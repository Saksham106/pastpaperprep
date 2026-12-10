/**
 * Blank tail of a multiple-choice crop. Crops run down to the bottom of their exam page, so the last question on a
 * page carries the page's leftover whitespace, often with the "Turn over" / "© UCLES …" footer at the very bottom.
 * Only that tail is removed: nothing above the last line of the question, and the print scale never changes.
 */

/** A pixel darker than this in any channel is ink, so faint grid lines and light diagram strokes count as content. */
export const TRIM_INK_LEVEL = 235;
/** Rows of ink this close together (mm) are one band (a line of text, a diagram). */
const BAND_JOIN_MM = 1;
/** Footer furniture: one short band, well clear of the question, at the very bottom edge of the crop. */
const FOOTER_MAX_MM = 6;
const FOOTER_MIN_GAP_MM = 12;
const FOOTER_EDGE_MM = 4;
/** White kept below the question's last line. */
export const TRIM_MARGIN_MM = 4;
/** Trims smaller than this are not worth changing the image for. */
const MIN_SAVING_MM = 3;

export type TailTrim = { keepHeightPx: number; droppedFooter: boolean };

/**
 * Plans the trim for an RGBA raster drawn on white. Returns null when nothing should change: no ink at all, or a
 * saving under 3 mm. `pxPerMm` is the crop's print resolution, so every threshold is a physical distance.
 */
export function planBlankTailTrim(pixels: Uint8ClampedArray, widthPx: number, heightPx: number, pxPerMm: number): TailTrim | null {
  if (!Number.isSafeInteger(widthPx) || widthPx < 1 || !Number.isSafeInteger(heightPx) || heightPx < 1 ||
    pixels.length < widthPx * heightPx * 4 || !Number.isFinite(pxPerMm) || pxPerMm <= 0) return null;
  const px = (mm: number) => Math.round(mm * pxPerMm);
  const inkRow = (y: number) => {
    for (let offset = y * widthPx * 4, end = offset + widthPx * 4; offset < end; offset += 4) {
      if (pixels[offset] < TRIM_INK_LEVEL || pixels[offset + 1] < TRIM_INK_LEVEL || pixels[offset + 2] < TRIM_INK_LEVEL) return true;
    }
    return false;
  };
  const lastInkAtOrAbove = (y: number) => { while (y >= 0 && !inkRow(y)) y -= 1; return y; };
  // The band that ends at `end`: walk up through ink, bridging gaps of at most BAND_JOIN_MM.
  const bandStart = (end: number) => {
    let start = end;
    for (let y = end - 1; y >= 0 && start - y <= px(BAND_JOIN_MM) + 1; y -= 1) if (inkRow(y)) start = y;
    return start;
  };

  const lastEnd = lastInkAtOrAbove(heightPx - 1);
  if (lastEnd < 0) return null;
  const lastStart = bandStart(lastEnd);
  const previousEnd = lastInkAtOrAbove(lastStart - 1);
  const isFooter = previousEnd >= 0 &&
    lastEnd - lastStart <= px(FOOTER_MAX_MM) &&
    lastStart - previousEnd >= px(FOOTER_MIN_GAP_MM) &&
    heightPx - 1 - lastEnd <= px(FOOTER_EDGE_MM);
  const contentEnd = isFooter ? previousEnd : lastEnd;
  const keepHeightPx = Math.min(heightPx, contentEnd + 1 + px(TRIM_MARGIN_MM));
  if (heightPx - keepHeightPx < px(MIN_SAVING_MM)) return null;
  return { keepHeightPx, droppedFooter: isFooter };
}

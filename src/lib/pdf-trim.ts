/**
 * Blank tail of a multiple-choice crop. Crops run down to the bottom of their exam page, so the last question on a
 * page carries the page's leftover whitespace, often with the "Turn over" / "© UCLES …" footer at the very bottom.
 * Only that tail is removed: nothing above the last line of the question, and the print scale never changes.
 * Mark-scheme crops get the same cut without the footer rule. Side trim (below) lets a slightly-too-wide crop print upright.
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
 * With `dropFooter: false` every line is kept and only the white below the last one goes.
 */
export function planBlankTailTrim(
  pixels: Uint8ClampedArray, widthPx: number, heightPx: number, pxPerMm: number, { dropFooter = true }: { dropFooter?: boolean } = {},
): TailTrim | null {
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
  const isFooter = dropFooter && previousEnd >= 0 &&
    lastEnd - lastStart <= px(FOOTER_MAX_MM) &&
    lastStart - previousEnd >= px(FOOTER_MIN_GAP_MM) &&
    heightPx - 1 - lastEnd <= px(FOOTER_EDGE_MM);
  const contentEnd = isFooter ? previousEnd : lastEnd;
  const keepHeightPx = Math.min(heightPx, contentEnd + 1 + px(TRIM_MARGIN_MM));
  if (heightPx - keepHeightPx < px(MIN_SAVING_MM)) return null;
  return { keepHeightPx, droppedFooter: isFooter };
}

/** White kept beside the outermost ink when blank side columns are cut. */
export const SIDE_MARGIN_MM = 3;

export type SideTrim = { sourceX: number; widthPx: number };

/**
 * Blank side columns, cut only so an image that is slightly too wide can print upright at its own size
 * (e.g. a 197 mm crop whose ink spans 180 mm). Returns null when there is no ink, when nothing would be cut,
 * or when even the ink alone is wider than `maxWidthMm`.
 */
export function planSideTrim(pixels: Uint8ClampedArray, widthPx: number, heightPx: number, pxPerMm: number, maxWidthMm: number): SideTrim | null {
  if (!Number.isFinite(pxPerMm) || pxPerMm <= 0) return null;
  const ink = inkColumns(pixels, widthPx, heightPx);
  if (!ink) return null;
  const margin = Math.round(SIDE_MARGIN_MM * pxPerMm);
  const sourceX = Math.max(0, ink.left - margin);
  const end = Math.min(widthPx, ink.right + 1 + margin);
  const width = end - sourceX;
  if (width >= widthPx || width / pxPerMm > maxWidthMm) return null;
  return { sourceX, widthPx: width };
}

/**
 * A page-wide window centred on the ink, for a full exam page rendered on a canvas wider than its paper (the
 * same print scale with extra blank margin). Cutting it back to `windowPx` lets it print like the paper's other
 * pages. Returns null unless the image is wider than the window and its ink, plus `SIDE_MARGIN_MM` either side, fits.
 */
export function planPageWindow(pixels: Uint8ClampedArray, widthPx: number, heightPx: number, pxPerMm: number, windowPx: number): SideTrim | null {
  if (!Number.isFinite(pxPerMm) || pxPerMm <= 0 || !Number.isSafeInteger(windowPx) || windowPx < 1 || widthPx <= windowPx) return null;
  const ink = inkColumns(pixels, widthPx, heightPx);
  if (!ink) return null;
  const margin = Math.round(SIDE_MARGIN_MM * pxPerMm);
  if (ink.right + 1 - ink.left + 2 * margin > windowPx) return null;
  const centred = Math.round((ink.left + ink.right + 1 - windowPx) / 2);
  return { sourceX: Math.min(widthPx - windowPx, Math.max(0, centred)), widthPx: windowPx };
}

function inkColumns(pixels: Uint8ClampedArray, widthPx: number, heightPx: number): { left: number; right: number } | null {
  if (!Number.isSafeInteger(widthPx) || widthPx < 1 || !Number.isSafeInteger(heightPx) || heightPx < 1 ||
    pixels.length < widthPx * heightPx * 4) return null;
  let left = widthPx, right = -1;
  for (let y = 0; y < heightPx; y += 1) {
    const row = y * widthPx * 4;
    for (let x = 0; x < left; x += 1) {
      const offset = row + x * 4;
      if (pixels[offset] < TRIM_INK_LEVEL || pixels[offset + 1] < TRIM_INK_LEVEL || pixels[offset + 2] < TRIM_INK_LEVEL) { left = x; break; }
    }
    for (let x = widthPx - 1; x > right; x -= 1) {
      const offset = row + x * 4;
      if (pixels[offset] < TRIM_INK_LEVEL || pixels[offset + 1] < TRIM_INK_LEVEL || pixels[offset + 2] < TRIM_INK_LEVEL) { right = x; break; }
    }
  }
  return right < left ? null : { left, right };
}

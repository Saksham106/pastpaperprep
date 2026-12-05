import type { DiagramSpec } from './diagram-spec';

/** Exam-style diagrams drawn from a spec: black on white, 13px labels, math coordinates (y up). */
type Pt = [number, number];
const W = 420;
const H = 320;
const PAD = 44;
const FONT = 'font-family="Helvetica, Arial, sans-serif" font-size="13"';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (n: number) => (Math.round(n * 10) / 10).toString();
const text = (x: number, y: number, label: string, extra = '') => `<text x="${f(x)}" y="${f(y)}" ${FONT} text-anchor="middle" dominant-baseline="middle"${extra}>${esc(label)}</text>`;
const svg = (body: string[], width = W, height = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${body.join('')}</svg>\n`;

/** Maps math coordinates into the drawing box, same scale on both axes. */
function fitter(points: Pt[]) {
  const xs = points.map(p => p[0]); const ys = points.map(p => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((W - 2 * PAD) / (maxX - minX || 1), (H - 2 * PAD) / (maxY - minY || 1));
  const offX = (W - (maxX - minX) * scale) / 2; const offY = (H - (maxY - minY) * scale) / 2;
  return { scale, map: ([x, y]: Pt): Pt => [offX + (x - minX) * scale, H - (offY + (y - minY) * scale)] };
}
const unit = ([x, y]: Pt): Pt => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const add = (a: Pt, b: Pt, k = 1): Pt => [a[0] + b[0] * k, a[1] + b[1] * k];

/** An arc of radius r at p from direction u to direction v, sweeping through the side `through` points to.
 * Drawn when a segment splits an angle, so the label clearly means the whole angle, as on Cambridge diagrams. */
function arc(p: Pt, u: Pt, v: Pt, through: Pt, r: number): string {
  const TAU = 2 * Math.PI;
  const norm = (t: number) => ((t % TAU) + TAU) % TAU;
  const a = Math.atan2(u[1], u[0]); const b = Math.atan2(v[1], v[0]); const m = Math.atan2(through[1], through[0]);
  const ccw = norm(b - a); const viaCcw = norm(m - a) <= ccw;
  const span = viaCcw ? ccw : -(TAU - ccw);
  const points = Array.from({ length: 17 }, (_, k) => { const t = a + (span * k) / 16; return `${f(p[0] + r * Math.cos(t))},${f(p[1] + r * Math.sin(t))}`; });
  return `<polyline class="arc" points="${points.join(' ')}" fill="none" stroke="#000" stroke-width="1"/>`;
}

function polygon(spec: Extract<DiagramSpec, { type: 'polygon' }>): string {
  const extent: Pt[] = [...spec.points];
  if (spec.circle) { const [cx, cy] = spec.circle.centre; const r = spec.circle.radius; extent.push([cx - r, cy - r], [cx + r, cy + r]); }
  const { scale, map } = fitter(extent);
  const pts = spec.points.map(map);
  const n = pts.length;
  const centroid: Pt = [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  const body: string[] = [];
  if (spec.circle) {
    const [cx, cy] = map(spec.circle.centre);
    body.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(spec.circle.radius * scale)}" fill="none" stroke="#000" stroke-width="1.5"/>`);
    if (spec.circle.centreLabel) body.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="2.5" fill="#000"/>`, text(cx + 13, cy + 9, spec.circle.centreLabel));
  }
  body.push(`<polygon points="${pts.map(p => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="none" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/>`);
  for (const [i, j] of spec.hiddenSegments ?? []) body.push(`<line x1="${f(pts[i][0])}" y1="${f(pts[i][1])}" x2="${f(pts[j][0])}" y2="${f(pts[j][1])}" stroke="#000" stroke-width="1.2" stroke-dasharray="5 4"/>`);
  for (const [i, j] of spec.segments ?? []) body.push(`<line x1="${f(pts[i][0])}" y1="${f(pts[i][1])}" x2="${f(pts[j][0])}" y2="${f(pts[j][1])}" stroke="#000" stroke-width="1.5"/>`);
  pts.forEach((p, i) => {
    const prev = pts[(i - 1 + n) % n]; const next = pts[(i + 1) % n];
    const inward = unit(add(unit(sub(prev, p)), unit(sub(next, p))));
    const into = Math.hypot(...inward) < 0.01 ? unit(sub(centroid, p)) : inward;
    const label = spec.vertexLabels?.[i];
    if (label) { const [x, y] = add(p, into, -16); body.push(text(x, y, label, ' font-weight="bold"')); }
    const angle = spec.angleLabels?.[i];
    if (angle) {
      const split = (spec.segments ?? []).some(([a, b]) => a === i || b === i);
      if (split) body.push(arc(p, sub(prev, p), sub(next, p), into, 22));
      const [x, y] = add(p, into, split ? 36 : 30); body.push(text(x, y, angle));
    }
    if (spec.rightAngles?.includes(i)) {
      const a = add(p, unit(sub(prev, p)), 10); const b = add(p, unit(sub(next, p)), 10); const c = add(a, unit(sub(next, p)), 10);
      body.push(`<polyline points="${f(a[0])},${f(a[1])} ${f(c[0])},${f(c[1])} ${f(b[0])},${f(b[1])}" fill="none" stroke="#000" stroke-width="1"/>`);
    }
    const side = spec.sideLabels?.[i];
    if (side) {
      const mid: Pt = [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2];
      const d = unit(sub(next, p)); let normal: Pt = [-d[1], d[0]];
      if ((mid[0] + normal[0] - centroid[0]) ** 2 + (mid[1] + normal[1] - centroid[1]) ** 2 < (mid[0] - centroid[0]) ** 2 + (mid[1] - centroid[1]) ** 2) normal = [d[1], -d[0]];
      const [x, y] = add(mid, normal, 16); body.push(text(x, y, side));
    }
  });
  if (spec.notToScale) body.push(`<text x="${W - 10}" y="${H - 10}" ${FONT} font-weight="bold" text-anchor="end">NOT TO SCALE</text>`);
  return svg(body);
}

function axes(spec: Extract<DiagramSpec, { type: 'axes' }>): string {
  const [x0, x1] = spec.x; const [y0, y1] = spec.y;
  // Graph paper (minorGrid) fills a larger box with separate x and y scales, as exam graph grids do; otherwise one scale.
  const minor = typeof spec.minorGrid === 'number' ? { x: spec.minorGrid, y: spec.minorGrid } : spec.minorGrid;
  // Gridded axes get exam-sized squares (~1 cm) so every unit can carry its label.
  const [boxW, boxH] = minor ? [560, 520] : spec.grid ? [560, 440] : [W, H];
  const fit = Math.min((boxW - 2 * PAD) / (x1 - x0), (boxH - 2 * PAD) / (y1 - y0));
  const sx = minor ? (boxW - 2 * PAD) / (x1 - x0) : fit; const sy = minor ? (boxH - 2 * PAD) / (y1 - y0) : fit;
  const width = Math.round((x1 - x0) * sx + 2 * PAD); const height = Math.round((y1 - y0) * sy + 2 * PAD);
  const map = ([x, y]: Pt): Pt => [PAD + (x - x0) * sx, height - PAD - (y - y0) * sy];
  // Label every unit when there is room (≥18 px apart), else every 2, 5 or 10.
  const stepFor = (pxPerUnit: number) => [1, 2, 5, 10].find(k => k * pxPerUnit >= 18) ?? 10;
  const xStep = stepFor(sx); const yStep = stepFor(sy);
  const body: string[] = [];
  if (spec.grid) {
    const line = (a: Pt, b: Pt, major: boolean) => `<line class="${major ? 'major' : 'minor'}" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${major ? '#b4b4b4' : '#e0e0e0'}" stroke-width="${major ? 0.8 : 0.5}"/>`;
    const nx = minor?.x ?? 1; const ny = minor?.y ?? 1;
    // Integer steps k/n avoid floating drift; whole units are the major lines.
    for (let k = Math.ceil(x0 * nx); k <= Math.floor(x1 * nx); k++) body.push(line(map([k / nx, y0]), map([k / nx, y1]), k % nx === 0));
    for (let k = Math.ceil(y0 * ny); k <= Math.floor(y1 * ny); k++) body.push(line(map([x0, k / ny]), map([x1, k / ny]), k % ny === 0));
  }
  for (const region of spec.shaded ?? []) body.push(`<polygon class="shaded" points="${region.map(map).map(p => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="#d9d9d9" stroke="none"/>`);
  const ax = Math.min(Math.max(0, y0), y1); const ay = Math.min(Math.max(0, x0), x1);
  const [lx, ly] = map([x0, ax]); const [rx] = map([x1, ax]); const [bx, by] = map([ay, y0]); const [, ty] = map([ay, y1]);
  body.push(`<line x1="${f(lx)}" y1="${f(ly)}" x2="${f(rx)}" y2="${f(ly)}" stroke="#000" stroke-width="1.3"/>`, `<line x1="${f(bx)}" y1="${f(by)}" x2="${f(bx)}" y2="${f(ty)}" stroke="#000" stroke-width="1.3"/>`);
  // Tick labels keep clear of the other axis and the origin's 0 (a −2 beside 0 reads as −20); y labels end left of the axis.
  for (let x = Math.ceil(x0 / xStep) * xStep; x <= x1; x += xStep) {
    const [px, py] = map([x, ax]);
    if (px > bx - 26 && px < bx + 12) continue;
    body.push(text(px, py + 13, String(x)));
  }
  for (let y = Math.ceil(y0 / yStep) * yStep; y <= y1; y += yStep) {
    const [px, py] = map([ay, y]);
    if (py > ly - 10 && py < ly + 28) continue;
    body.push(`<text x="${f(px - 6)}" y="${f(py)}" ${FONT} text-anchor="end" dominant-baseline="middle">${y}</text>`);
  }
  if (x0 < 0 && y0 < 0) { const [px, py] = map([ay, ax]); body.push(text(px - 9, py + 12, '0')); }
  if (spec.xLabel) body.push(text(rx + 12, ly, spec.xLabel, ' font-style="italic"'));
  if (spec.yLabel) body.push(text(bx, ty - 12, spec.yLabel, ' font-style="italic"'));
  for (const curve of spec.curves ?? []) {
    const pts = curve.points.map(map);
    body.push(`<polyline points="${pts.map(p => `${f(p[0])},${f(p[1])}`).join(' ')}" fill="none" stroke="#000" stroke-width="1.8" stroke-linejoin="round"${curve.dashed ? ' stroke-dasharray="6 4"' : ''}/>`);
    if (curve.label) {
      const closed = curve.points.length > 2 && curve.points[0][0] === curve.points.at(-1)![0] && curve.points[0][1] === curve.points.at(-1)![1];
      const ring = closed ? curve.points.slice(0, -1) : curve.points;
      const at: Pt = closed ? map([ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]) : add(pts.at(-1)!, [8, -8]);
      body.push(text(at[0], at[1], curve.label, ' font-weight="bold"'));
    }
  }
  for (const point of spec.points ?? []) { const [px, py] = map(point.at); body.push(`<circle cx="${f(px)}" cy="${f(py)}" r="3" fill="#000"/>`, text(px + 10, py - 10, point.label, ' font-weight="bold"')); }
  return svg(body, width, height);
}

/** Region keys: a set name alone means only that set ("A"), joined names mean the overlap ("AB", "ABC"), "outside" means none. */
function venn(spec: Extract<DiagramSpec, { type: 'venn' }>): string {
  const r = 78; const two = spec.sets.length === 2;
  const centres: Pt[] = two ? [[165, 165], [255, 165]] : [[170, 135], [250, 135], [210, 205]];
  const body = [`<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="#000" stroke-width="1.5"/>`];
  if (spec.universal) body.push(text(38, 38, spec.universal));
  spec.sets.forEach((name, i) => {
    const [cx, cy] = centres[i];
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#000" stroke-width="1.5"/>`);
    const [lx, ly] = two ? [cx + (i === 0 ? -r : r) * 0.8, cy - r * 0.95] : [cx + (i - 1) * r * 1.2, i === 2 ? cy + r + 14 : cy - r - 10];
    body.push(text(lx, ly, name, ' font-weight="bold"'));
  });
  const [a, b, c] = spec.sets;
  const spots: Record<string, Pt> = two
    ? { [a]: [125, 165], [b]: [295, 165], [a + b]: [210, 165], outside: [W - 50, H - 45] }
    : { [a]: [140, 115], [b]: [280, 115], [c]: [210, 245], [a + b]: [210, 100], [a + c]: [168, 190], [b + c]: [252, 190], [a + b + c]: [210, 160], outside: [W - 50, H - 45] };
  for (const [key, label] of Object.entries(spec.regions)) { const at = spots[key]; if (at) body.push(text(at[0], at[1], label)); }
  return svg(body);
}

/** Bar chart: equal-width bars. Histogram: categories[i] is the lower class boundary, widths[i] the class width, values the frequency density. */
function bars(spec: Extract<DiagramSpec, { type: 'bars' }>): string {
  const maxV = Math.max(...spec.values);
  const yStep = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].find(s => maxV / s <= 10) ?? 100;
  const yTop = Math.ceil(maxV / yStep) * yStep;
  const left = 64; const right = W - 24; const top = 28; const bottom = H - 56;
  const y = (v: number) => bottom - (v / yTop) * (bottom - top);
  const body = [`<line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="#000" stroke-width="1.3"/>`, `<line x1="${left}" y1="${bottom}" x2="${left}" y2="${top}" stroke="#000" stroke-width="1.3"/>`];
  for (let v = 0; v <= yTop + 1e-9; v += yStep) { const label = f(v); body.push(`<line x1="${left - 4}" y1="${f(y(v))}" x2="${left}" y2="${f(y(v))}" stroke="#000"/>`, text(left - 18, y(v), label)); }
  if (spec.kind === 'bar') {
    const slot = (right - left) / spec.categories.length;
    spec.categories.forEach((name, i) => {
      const x = left + slot * i + slot * 0.2;
      body.push(`<rect x="${f(x)}" y="${f(y(spec.values[i]))}" width="${f(slot * 0.6)}" height="${f(bottom - y(spec.values[i]))}" fill="#fff" stroke="#000" stroke-width="1.3"/>`, text(x + slot * 0.3, bottom + 14, name));
    });
  } else {
    const starts = spec.categories.map(Number); const widths = spec.widths ?? spec.categories.map(() => 1);
    const lo = starts[0]; const hi = starts.at(-1)! + widths.at(-1)!;
    const x = (v: number) => left + ((v - lo) / (hi - lo)) * (right - left);
    starts.forEach((s, i) => body.push(`<rect x="${f(x(s))}" y="${f(y(spec.values[i]))}" width="${f(x(s + widths[i]) - x(s))}" height="${f(bottom - y(spec.values[i]))}" fill="#fff" stroke="#000" stroke-width="1.3"/>`));
    for (const v of [...new Set([...starts, hi])]) body.push(text(x(v), bottom + 14, String(v)));
  }
  body.push(text((left + right) / 2, H - 18, spec.xLabel), `<text x="18" y="${(top + bottom) / 2}" ${FONT} text-anchor="middle" transform="rotate(-90 18 ${(top + bottom) / 2})">${esc(spec.yLabel)}</text>`);
  return svg(body);
}

export function renderDiagram(spec: DiagramSpec): string {
  switch (spec.type) {
    case 'polygon': return polygon(spec);
    case 'axes': return axes(spec);
    case 'venn': return venn(spec);
    case 'bars': return bars(spec);
  }
}

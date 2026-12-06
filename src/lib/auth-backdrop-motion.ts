/**
 * Slow random drift for the sign-in page backdrop. Each item has its own speed and heading,
 * the heading wanders, items wrap at the edges, and overlapping items are nudged apart.
 * Pure functions so the motion can be tested without a DOM.
 */

export type Drifter = {
  x: number;
  y: number;
  w: number;
  h: number;
  heading: number;
  turn: number;
  speed: number;
  rotation: number;
  spin: number;
};

export type Bounds = { width: number; height: number };

type Random = () => number;

/** Pixels per second. */
export const MIN_SPEED = 5;
export const MAX_SPEED = 16;
const MAX_TURN = 0.35;
const EDGE = 20;
const GAP = 24;

const between = (random: Random, min: number, max: number) => min + random() * (max - min);

export function createDrifters(sizes: { w: number; h: number; spins: boolean }[], bounds: Bounds, random: Random = Math.random): Drifter[] {
  return sizes.map(({ w, h, spins }) => ({
    x: between(random, -w, bounds.width),
    y: between(random, 0, bounds.height),
    w,
    h,
    heading: between(random, 0, Math.PI * 2),
    turn: between(random, -0.25, 0.25),
    speed: between(random, MIN_SPEED, MAX_SPEED),
    rotation: spins ? between(random, -20, 20) : 0,
    spin: spins ? between(random, -6, 6) : 0,
  }));
}

/** Pushes overlapping items apart along the axis that overlaps least. */
export function separate(drifters: Drifter[], dt: number) {
  const k = Math.min(1, 1.5 * dt);
  for (let i = 0; i < drifters.length; i++) {
    for (let j = i + 1; j < drifters.length; j++) {
      const a = drifters[i];
      const b = drifters[j];
      const ax = a.x + a.w / 2;
      const ay = a.y + a.h / 2;
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      const overlapX = (a.w + b.w) / 2 + GAP - Math.abs(ax - bx);
      const overlapY = (a.h + b.h) / 2 + GAP - Math.abs(ay - by);
      if (overlapX <= 0 || overlapY <= 0) continue;
      if (overlapX < overlapY) {
        const d = ((ax < bx ? -1 : 1) * overlapX * k) / 2;
        a.x += d;
        b.x -= d;
      } else {
        const d = ((ay < by ? -1 : 1) * overlapY * k) / 2;
        a.y += d;
        b.y -= d;
      }
    }
  }
}

/** Spreads freshly placed items out before the first frame. */
export function settle(drifters: Drifter[], rounds = 120) {
  for (let n = 0; n < rounds; n++) separate(drifters, 1);
}

export function step(drifters: Drifter[], dt: number, bounds: Bounds, random: Random = Math.random) {
  separate(drifters, dt);
  for (const d of drifters) {
    d.turn = Math.max(-MAX_TURN, Math.min(MAX_TURN, d.turn + between(random, -0.4, 0.4) * dt));
    d.heading += d.turn * dt;
    d.x += Math.cos(d.heading) * d.speed * dt;
    d.y += Math.sin(d.heading) * d.speed * dt;
    d.rotation += d.spin * dt;
    if (d.x > bounds.width + EDGE) d.x = -d.w - EDGE;
    else if (d.x < -d.w - EDGE) d.x = bounds.width + EDGE;
    if (d.y > bounds.height + EDGE) d.y = -d.h - EDGE;
    else if (d.y < -d.h - EDGE) d.y = bounds.height + EDGE;
  }
}

/**
 * After the field resizes, brings items that ended up wholly outside it back inside,
 * leaving every item that is still on screen exactly where it was.
 */
export function contain(drifters: Drifter[], bounds: Bounds) {
  const wrap = (value: number, size: number, span: number) => {
    if (value >= -size && value <= span) return value;
    const range = span + size;
    return ((((value + size) % range) + range) % range) - size;
  };
  for (const d of drifters) {
    d.x = wrap(d.x, d.w, bounds.width);
    d.y = wrap(d.y, d.h, bounds.height);
  }
}

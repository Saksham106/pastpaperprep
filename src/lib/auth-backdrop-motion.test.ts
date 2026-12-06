import { describe, expect, it } from "vitest";
import { MAX_SPEED, MIN_SPEED, contain, createDrifters, separate, settle, step, type Drifter } from "@/lib/auth-backdrop-motion";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const bounds = { width: 1200, height: 800 };
const sizes = Array.from({ length: 40 }, (_, i) => ({ w: i % 2 ? 40 : 160, h: i % 2 ? 40 : 24, spins: i % 2 === 1 }));

function overlapCount(drifters: Drifter[]) {
  let count = 0;
  for (let i = 0; i < drifters.length; i++) {
    for (let j = i + 1; j < drifters.length; j++) {
      const a = drifters[i];
      const b = drifters[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) count++;
    }
  }
  return count;
}

describe("auth backdrop motion", () => {
  it("gives every item its own slow speed and heading", () => {
    const drifters = createDrifters(sizes, bounds, seeded(1));
    for (const d of drifters) {
      expect(d.speed).toBeGreaterThanOrEqual(MIN_SPEED);
      expect(d.speed).toBeLessThanOrEqual(MAX_SPEED);
    }
    expect(new Set(drifters.map((d) => d.heading.toFixed(2))).size).toBeGreaterThan(drifters.length - 5);
    expect(drifters.filter((d, i) => !sizes[i].spins).every((d) => d.rotation === 0 && d.spin === 0)).toBe(true);
  });

  it("settles items apart before the first frame", () => {
    const random = seeded(2);
    const drifters = createDrifters(sizes, bounds, random);
    const before = overlapCount(drifters);
    settle(drifters);
    expect(overlapCount(drifters)).toBeLessThan(before);
    expect(overlapCount(drifters)).toBeLessThanOrEqual(2);
  });

  it("separates two stacked items", () => {
    const [a, b] = createDrifters([{ w: 50, h: 50, spins: false }, { w: 50, h: 50, spins: false }], bounds, seeded(3));
    b.x = a.x + 5;
    b.y = a.y;
    for (let n = 0; n < 50; n++) separate([a, b], 1);
    expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(50);
  });

  it("moves slowly and wraps around the edges instead of leaving", () => {
    const random = seeded(4);
    const drifters = createDrifters(sizes, bounds, random);
    const start = drifters.map((d) => ({ x: d.x, y: d.y }));
    step(drifters, 1, bounds, random);
    drifters.forEach((d, i) => {
      // One second of drift plus at most a small separation nudge.
      expect(Math.hypot(d.x - start[i].x, d.y - start[i].y)).toBeLessThan(MAX_SPEED + 200);
    });
    for (let n = 0; n < 3000; n++) step(drifters, 0.1, bounds, random);
    for (const d of drifters) {
      expect(d.x).toBeGreaterThanOrEqual(-d.w - 60);
      expect(d.x).toBeLessThanOrEqual(bounds.width + 60);
      expect(d.y).toBeGreaterThanOrEqual(-d.h - 60);
      expect(d.y).toBeLessThanOrEqual(bounds.height + 60);
    }
  });

  it("wraps only items that are wholly outside a resized field", () => {
    const drifters = createDrifters(sizes, bounds, seeded(5));
    drifters[0].x = 300;
    drifters[0].y = 200;
    drifters[1].x = 1150;
    drifters[1].y = 790;
    contain(drifters, { width: 600, height: 500 });
    expect([drifters[0].x, drifters[0].y]).toEqual([300, 200]);
    for (const d of drifters) {
      expect(d.x).toBeGreaterThanOrEqual(-d.w);
      expect(d.x).toBeLessThanOrEqual(600);
      expect(d.y).toBeGreaterThanOrEqual(-d.h);
      expect(d.y).toBeLessThanOrEqual(500);
    }
  });
});

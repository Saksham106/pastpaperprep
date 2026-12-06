"use client";

import { useEffect, useRef } from "react";
import type { Icon } from "@phosphor-icons/react";
import {
  AtomIcon,
  BugBeetleIcon,
  CalculatorIcon,
  ChartBarIcon,
  CodeIcon,
  CoinsIcon,
  CpuIcon,
  DnaIcon,
  FlaskIcon,
  FunctionIcon,
  GlobeHemisphereWestIcon,
  HeartbeatIcon,
  InfinityIcon,
  LeafIcon,
  LightningIcon,
  MagnetIcon,
  MathOperationsIcon,
  MicroscopeIcon,
  PercentIcon,
  PiIcon,
  PlantIcon,
  ScalesIcon,
  SigmaIcon,
  TestTubeIcon,
  TrendUpIcon,
  TriangleIcon,
  WaveSineIcon,
} from "@phosphor-icons/react/dist/ssr";
import { contain, createDrifters, settle, step, type Bounds, type Drifter } from "@/lib/auth-backdrop-motion";

type Tone = "math" | "physics" | "chemistry" | "biology" | "economics" | "computer-science";

type Item = { tone: Tone; word: string; icon?: never } | { tone: Tone; icon: Icon; word?: never };

const ITEMS: Item[] = [
  { tone: "math", icon: PiIcon },
  { tone: "physics", word: "Kinematics" },
  { tone: "chemistry", icon: FlaskIcon },
  { tone: "biology", word: "Enzymes" },
  { tone: "economics", icon: TrendUpIcon },
  { tone: "math", word: "Poisson distribution" },
  { tone: "physics", icon: AtomIcon },
  { tone: "chemistry", word: "Electrolysis" },
  { tone: "biology", icon: DnaIcon },
  { tone: "economics", word: "Supply and demand" },
  { tone: "math", icon: SigmaIcon },
  { tone: "computer-science", icon: CodeIcon },
  { tone: "physics", word: "Waves" },
  { tone: "biology", icon: LeafIcon },
  { tone: "math", word: "Vectors" },
  { tone: "economics", icon: CoinsIcon },
  { tone: "chemistry", word: "Moles" },
  { tone: "physics", icon: MagnetIcon },
  { tone: "biology", word: "Photosynthesis" },
  { tone: "math", icon: FunctionIcon },
  { tone: "economics", word: "Elasticity" },
  { tone: "chemistry", icon: TestTubeIcon },
  { tone: "math", word: "Chi-squared tests" },
  { tone: "biology", icon: MicroscopeIcon },
  { tone: "physics", word: "Momentum" },
  { tone: "math", icon: InfinityIcon },
  { tone: "chemistry", word: "Rates of reaction" },
  { tone: "economics", icon: ScalesIcon },
  { tone: "biology", word: "Inheritance" },
  { tone: "physics", icon: LightningIcon },
  { tone: "economics", word: "Inflation" },
  { tone: "math", icon: TriangleIcon },
  { tone: "computer-science", word: "Sorting algorithms" },
  { tone: "biology", icon: HeartbeatIcon },
  { tone: "math", word: "Integration" },
  { tone: "computer-science", icon: CpuIcon },
  { tone: "physics", word: "Circular motion" },
  { tone: "math", icon: PercentIcon },
  { tone: "chemistry", word: "Acids and bases" },
  { tone: "physics", icon: WaveSineIcon },
  { tone: "biology", word: "Homeostasis" },
  { tone: "economics", icon: GlobeHemisphereWestIcon },
  { tone: "economics", word: "Market failure" },
  { tone: "biology", icon: PlantIcon },
  { tone: "math", word: "Voronoi diagrams" },
  { tone: "math", icon: MathOperationsIcon },
  { tone: "biology", icon: BugBeetleIcon },
  { tone: "math", icon: ChartBarIcon },
  { tone: "math", icon: CalculatorIcon },
];

// Fixed per-item sizes so server and client markup match; only positions are random.
const WORD_SIZES = [18, 30, 22, 16, 34, 20, 26, 17, 28, 24];
const ICON_SIZES = [32, 50, 28, 42, 56, 36, 30, 46, 38, 26];
const SIZES = (() => {
  let words = 0;
  let icons = 0;
  return ITEMS.map((item) => (item.icon ? ICON_SIZES[icons++ % ICON_SIZES.length] : WORD_SIZES[words++ % WORD_SIZES.length]));
})();

/**
 * Faint subject words and icons drifting slowly in random directions behind the sign-in card.
 * Decorative only: hidden from assistive tech, still under reduced motion, paused when the tab is hidden.
 */
export function AuthBackdrop() {
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const nodes = Array.from(field.children) as HTMLElement[];
    const measure = (): Bounds => ({ width: field.clientWidth, height: field.clientHeight });
    const sizeOf = (node: HTMLElement) => ({ w: node.offsetWidth, h: node.offsetHeight, spins: node.dataset.kind === "icon" });
    let bounds = measure();
    const drifters = new Map<HTMLElement, Drifter>();
    let visible: { node: HTMLElement; drifter: Drifter }[] = [];

    // First placement: random spots, spread apart.
    const shown = nodes.filter((node) => node.offsetWidth > 0);
    const placed = createDrifters(shown.map(sizeOf), bounds);
    settle(placed);
    shown.forEach((node, index) => drifters.set(node, placed[index]));

    // The field is sized to the screen, not the form, so this only runs when the window resizes.
    // Items keep their positions; only newly shown ones get a spot, and off-screen ones wrap back in.
    const sync = () => {
      visible = [];
      for (const node of nodes) {
        if (node.offsetWidth === 0) continue;
        let drifter = drifters.get(node);
        if (drifter) {
          drifter.w = node.offsetWidth;
          drifter.h = node.offsetHeight;
        } else {
          [drifter] = createDrifters([sizeOf(node)], bounds);
          drifters.set(node, drifter);
        }
        visible.push({ node, drifter });
      }
      contain(
        visible.map((item) => item.drifter),
        bounds,
      );
    };

    const paint = () => {
      for (const { node, drifter } of visible) {
        node.style.transform = `translate3d(${drifter.x.toFixed(1)}px, ${drifter.y.toFixed(1)}px, 0)${drifter.rotation ? ` rotate(${drifter.rotation.toFixed(1)}deg)` : ""}`;
      }
    };

    sync();
    paint();
    field.dataset.ready = "true";

    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      if (dt > 0) {
        step(
          visible.map((item) => item.drifter),
          dt,
          bounds,
        );
        paint();
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (still || frame || document.hidden) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        bounds = measure();
        sync();
        paint();
      }, 150);
    });

    start();
    document.addEventListener("visibilitychange", onVisibility);
    resize?.observe(field);
    return () => {
      stop();
      clearTimeout(resizeTimer);
      resize?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div className="auth-backdrop" aria-hidden="true">
      <div ref={fieldRef} className="auth-backdrop-field">
        {ITEMS.map((item, index) => {
          if (item.icon) {
            const size = SIZES[index];
            const ItemIcon = item.icon;
            return (
              <span key={index} className="auth-backdrop-item" data-kind="icon" data-subject-tone={item.tone} style={{ width: size, height: size }}>
                <ItemIcon size={size} />
              </span>
            );
          }
          const size = SIZES[index];
          return (
            <span key={index} className="auth-backdrop-item" data-kind="word" style={{ fontSize: size }}>
              {item.word}
            </span>
          );
        })}
      </div>
    </div>
  );
}

import { describe, expect, it } from "vitest";
import { planBlankTailTrim, planPageWindow, planSideTrim, SIDE_MARGIN_MM, TRIM_MARGIN_MM } from "@/lib/pdf-trim";

// 5 px per mm (127 dpi), 100 px wide. Bands are [startMm, endMm) with optional grey level and x range.
const PX_PER_MM = 5;
type Band = { from: number; to: number; level?: number; x0?: number; x1?: number };
function raster(heightMm: number, bands: Band[]) {
  const width = 100, height = heightMm * PX_PER_MM;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const { from, to, level = 0, x0 = 10, x1 = 90 } of bands) {
    for (let y = from * PX_PER_MM; y < to * PX_PER_MM; y += 1) {
      for (let x = x0; x < x1; x += 1) pixels.fill(level, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  }
  return { pixels, width, height };
}
const plan = (heightMm: number, bands: Band[]) => {
  const { pixels, width, height } = raster(heightMm, bands);
  return planBlankTailTrim(pixels, width, height, PX_PER_MM);
};
const keptMm = (result: ReturnType<typeof plan>) => result && result.keepHeightPx / PX_PER_MM;

describe("blank tail of a multiple-choice crop", () => {
  it("cuts the white below the last option, keeping a small margin", () => {
    // Question text, then options A–D 2 mm apart, then 150 mm of the exam page's leftover white.
    const options = [12, 20, 28, 36].map((at) => ({ from: at, to: at + 4 }));
    expect(keptMm(plan(190, [{ from: 0, to: 8 }, ...options]))).toBe(40 + TRIM_MARGIN_MM);
  });

  it("drops a 'Turn over' footer sitting at the bottom edge below the blank", () => {
    const result = plan(200, [{ from: 0, to: 40 }, { from: 194, to: 198, x0: 80, x1: 95 }]);
    expect(result).toEqual({ keepHeightPx: (40 + TRIM_MARGIN_MM) * PX_PER_MM, droppedFooter: true });
  });

  it("drops a footer clipped by the crop's bottom edge (© UCLES line)", () => {
    expect(plan(120, [{ from: 0, to: 30 }, { from: 117, to: 120, x0: 5, x1: 60 }])?.droppedFooter).toBe(true);
  });

  it("keeps a final answer line that sits close to the options above it", () => {
    // Option D 6 mm below option C, ending at the crop edge: part of the question, not furniture.
    const result = plan(60, [{ from: 0, to: 44 }, { from: 50, to: 54 }]);
    expect(result).toBeNull();
  });

  it("keeps a short last line that is not at the very bottom of the crop", () => {
    // Far below the question but 20 mm above the bottom edge: content (e.g. a lone option), never a footer.
    expect(keptMm(plan(150, [{ from: 0, to: 40 }, { from: 100, to: 104 }]))).toBe(104 + TRIM_MARGIN_MM);
  });

  it("keeps a tall diagram at the bottom, however far below the text it sits", () => {
    expect(plan(150, [{ from: 0, to: 20 }, { from: 120, to: 148 }])).toBeNull();
  });

  it("counts faint grid lines as ink but ignores near-white compression noise", () => {
    expect(keptMm(plan(150, [{ from: 0, to: 20 }, { from: 20, to: 70, level: 220 }]))).toBe(70 + TRIM_MARGIN_MM);
    expect(keptMm(plan(150, [{ from: 0, to: 20 }, { from: 20, to: 140, level: 245 }]))).toBe(20 + TRIM_MARGIN_MM);
  });

  it("never touches an all-white image or one with almost nothing to save", () => {
    expect(plan(100, [])).toBeNull();
    expect(plan(50, [{ from: 0, to: 44 }])).toBeNull();
  });

  it("never treats the only ink in an image as a footer", () => {
    // A crop holding just a page-header line still prints that line.
    expect(keptMm(plan(60, [{ from: 2, to: 6 }]))).toBe(6 + TRIM_MARGIN_MM);
  });

  it("rejects malformed input instead of guessing", () => {
    expect(planBlankTailTrim(new Uint8ClampedArray(4), 10, 10, PX_PER_MM)).toBeNull();
    const { pixels, width, height } = raster(50, [{ from: 0, to: 5 }]);
    expect(planBlankTailTrim(pixels, width, height, 0)).toBeNull();
  });

  it("keeps every line when footers are not to be dropped (mark schemes)", () => {
    const { pixels, width, height } = raster(200, [{ from: 0, to: 40 }, { from: 194, to: 198, x0: 10, x1: 60 }]);
    expect(planBlankTailTrim(pixels, width, height, PX_PER_MM, { dropFooter: false })).toBeNull();
    const blank = raster(200, [{ from: 0, to: 40 }]);
    expect(planBlankTailTrim(blank.pixels, blank.width, blank.height, PX_PER_MM, { dropFooter: false }))
      .toEqual({ keepHeightPx: (40 + TRIM_MARGIN_MM) * PX_PER_MM, droppedFooter: false });
  });
});

describe("blank side columns", () => {
  // 5 px per mm, 200 mm wide.
  const sideRaster = (x0: number, x1: number, width = 1000) => {
    const height = 20;
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 5; y < 15; y += 1) for (let x = x0; x < x1; x += 1) pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    return { pixels, width, height };
  };
  const side = (x0: number, x1: number, maxMm = 194) => {
    const { pixels, width, height } = sideRaster(x0, x1);
    return planSideTrim(pixels, width, height, PX_PER_MM, maxMm);
  };

  it("cuts to the ink plus a small margin when that makes the image fit", () => {
    // Ink from 20 mm to 190 mm of a 200 mm crop.
    expect(side(100, 950)).toEqual({ sourceX: 100 - SIDE_MARGIN_MM * PX_PER_MM, widthPx: 850 + 2 * SIDE_MARGIN_MM * PX_PER_MM });
  });

  it("never cuts past the image edge", () => {
    expect(side(5, 900)).toEqual({ sourceX: 0, widthPx: 900 + SIDE_MARGIN_MM * PX_PER_MM });
  });

  it("does nothing when the ink alone is still too wide, when nothing would be cut, or when there is no ink", () => {
    expect(side(10, 990)).toBeNull(); // 196 mm of ink
    expect(side(0, 1000, 250)).toBeNull();
    expect(side(0, 0)).toBeNull();
    expect(planSideTrim(new Uint8ClampedArray(4), 10, 10, PX_PER_MM, 194)).toBeNull();
  });

  // A 210 mm page is 1050 px at 5 px/mm; these canvases are 226 mm (1130 px) wide, like the 2020 November IB papers.
  const window = (x0: number, x1: number, width = 1130) => {
    const { pixels, height } = sideRaster(x0, x1, width);
    return planPageWindow(pixels, width, height, PX_PER_MM, 1050);
  };

  it("keeps a page-wide window centred on 200 mm of ink on a wider canvas", () => {
    expect(window(90, 1090)).toEqual({ sourceX: 65, widthPx: 1050 });
  });

  it("keeps the window inside the image when the ink sits near an edge", () => {
    expect(window(15, 1000)).toEqual({ sourceX: 0, widthPx: 1050 });
    expect(window(130, 1125)).toEqual({ sourceX: 80, widthPx: 1050 });
  });

  it("does nothing when the ink and margins exceed a page, the image is no wider than a page, or there is no ink", () => {
    expect(window(50, 1080)).toBeNull(); // 206 mm of ink + 6 mm of margin
    expect(window(20, 1000, 1050)).toBeNull();
    expect(window(0, 0)).toBeNull();
  });
});

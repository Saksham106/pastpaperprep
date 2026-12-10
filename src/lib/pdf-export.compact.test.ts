import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UnifiedQuestion } from "@/lib/questions";
import { downloadQuestionPdf } from "@/lib/pdf-export";

const { addImage, addPage, text } = vi.hoisted(() => ({ addImage: vi.fn(), addPage: vi.fn(), text: vi.fn() }));
vi.mock("jspdf", () => ({ jsPDF: class {
  addImage = addImage; addPage = addPage; text = text;
  deletePage() {} save() {} roundedRect() {} setProperties() {} setFont() {} setFontSize() {} setTextColor() {}
  setPage() {} setDrawColor() {} setFillColor() {} setLineWidth() {} line() {} textWithLink() {}
  getTextWidth(value: string) { return value.length * 1.5; }
  splitTextToSize(value: string) { return [value]; }
} }));

// IB sciences crops print at 126 dpi.
const DPI = 126;
const mm = (px: number) => px * 25.4 / DPI;
type Crop = { width: number; height: number; ink: (y: number, x: number) => boolean };
const CROPS: Record<string, Crop> = {
  // A multiple-choice question: 250 px of question, the exam page's white, then "Turn over" on the bottom rows.
  mcq: { width: 1042, height: 1000, ink: (y, x) => (y < 250 && x > 100 && x < 900) || (y >= 985 && y < 995 && x > 870 && x < 960) },
  // CBSE (108 dpi, 188 mm wide): the same shape of multiple-choice crop.
  "cbse-mcq": { width: 800, height: 1000, ink: (y, x) => (y < 250 && x > 50 && x < 750) || (y >= 985 && y < 995 && x > 600 && x < 700) },
  // A mark-scheme table, then white.
  "ms-table": { width: 1042, height: 1000, ink: (y, x) => y < 300 && x > 50 && x < 1000 },
  // A mark-scheme table whose closing instruction line sits on the crop's bottom edge.
  "ms-note": { width: 1042, height: 1000, ink: (y, x) => (y < 300 && x > 50 && x < 1000) || (y >= 980 && y < 995 && x > 60 && x < 600) },
  // 202 mm wide (too wide for an upright page) but the ink spans only 162 mm.
  wide: { width: 1000, height: 300, ink: (y, x) => x >= 100 && x < 900 && y < 280 },
  // 278 mm of ink edge to edge: only a landscape page holds it.
  landscape: { width: 1380, height: 300, ink: (y) => y < 280 },
};
const SIDE_MARGIN_PX = Math.round(3 * DPI / 25.4);
const TAIL_MARGIN_PX = Math.round(4 * DPI / 25.4);

const question = (number: number, component: string, marks: number, crop = "mcq", answer?: string) => ({
  id: `2023-may-tz1-hl-${component.toLowerCase()}-q${number}`, bankSlug: "ib-chemistry-hl", year: 2023, session: "May",
  paper: Number(component.slice(1, 2)), number, component, marks, zone: "TZ1", primaryTopic: "Acids and bases", subtopics: [],
  // Set at load time from the raw row (see mcq-flag.test.ts); here, IB Paper 1 one-markers.
  ...(component === "P1" && marks === 1 ? { multipleChoice: true } : {}),
  questionImages: [`https://signed.test/${crop}.webp?q=${number}`],
  markschemeImages: answer ? [`https://signed.test/${answer}.webp?q=${number}`] : [], solution: null,
}) as unknown as UnifiedQuestion;

const images = () => addImage.mock.calls.filter((call) => call[1] === "JPEG");

describe("compact worksheets", () => {
  let originalImage: typeof window.Image;
  beforeEach(() => {
    vi.clearAllMocks();
    originalImage = window.Image;
    window.Image = class {
      naturalWidth = 0; naturalHeight = 0; crossOrigin = ""; crop: Crop | null = null;
      onload: ((event: Event) => void) | null = null;
      set src(value: string) {
        if (value.startsWith("data:image/svg")) { this.naturalWidth = 256; this.naturalHeight = 256; }
        else {
          this.crop = CROPS[new URL(value).pathname.slice(1).replace(/\.webp$/, "")];
          this.naturalWidth = this.crop.width; this.naturalHeight = this.crop.height;
        }
        queueMicrotask(() => this.onload?.(new Event("load")));
      }
    } as unknown as typeof window.Image;
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((name: string) => {
      if (name !== "canvas") return createElement(name);
      let drawn: Crop | null = null;
      const canvas = { width: 0, height: 0, toDataURL: () => "data:image/jpeg;base64,AA==" };
      return Object.assign(canvas, { getContext: () => ({
        fillStyle: "#fff", fillRect() {}, putImageData() {},
        drawImage(image: { crop?: Crop | null }) { drawn = image.crop ?? null; },
        getImageData: (_x: number, _y: number, width: number, height: number) => {
          const data = new Uint8ClampedArray(width * height * 4).fill(255);
          if (drawn && width === drawn.width) for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
            if (drawn.ink(y, x)) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
          }
          return { data };
        },
      }) }) as unknown as HTMLCanvasElement;
    }) as typeof document.createElement);
  });
  afterEach(() => { window.Image = originalImage; vi.restoreAllMocks(); });

  it("trims each multiple-choice crop below its question and packs them onto one page at print size", async () => {
    await downloadQuestionPdf([question(1, "P1", 1), question(2, "P1", 1), question(3, "P1", 1)], "questions");
    expect(images()).toHaveLength(3);
    // The "Turn over" line and the white above it are gone; the question keeps its exact width and scale.
    for (const image of images()) {
      expect(image[4]).toBeCloseTo(210, 4); // a full-page-wide crop prints at A4 width, as before
      expect(image[5]).toBeCloseTo(mm(250 + TAIL_MARGIN_PX), 4);
    }
    expect(addPage).not.toHaveBeenCalled();
  });

  it("leaves written-answer crops whole, writing space included", async () => {
    await downloadQuestionPdf([question(1, "P2", 6), question(2, "P2", 6)], "questions");
    for (const image of images()) expect(image[5]).toBeCloseTo(mm(1000), 4);
    expect(addPage).toHaveBeenCalledTimes(1);
  });

  it("trims a CBSE multiple-choice crop, which only its load-time flag marks as multiple choice", async () => {
    // A CBSE "component" is a set code, so nothing but the flag can say this one-mark question is multiple choice.
    const cbse = (flag: boolean) => ({ ...question(1, "P1", 1, "cbse-mcq"), id: "cbse12c-2023-m-111-q1", bankSlug: "cbse-12-chemistry",
      component: "56/1/1", multipleChoice: flag || undefined }) as unknown as UnifiedQuestion;
    await downloadQuestionPdf([cbse(true)], "questions");
    const cbseMm = (px: number) => px * 25.4 / 108;
    expect(images()[0][5]).toBeCloseTo(cbseMm(250 + Math.round(4 * 108 / 25.4)), 4);
    addImage.mockClear();
    await downloadQuestionPdf([cbse(false)], "questions");
    expect(images()[0][5]).toBeCloseTo(cbseMm(1000), 4);
  });

  it("leaves one-mark questions on written papers alone", async () => {
    await downloadQuestionPdf([question(1, "P2", 1)], "questions");
    expect(images()[0][5]).toBeCloseTo(mm(1000), 4);
  });

  it("cuts the white below a mark scheme but keeps a closing line on its bottom edge", async () => {
    await downloadQuestionPdf([question(1, "P2", 6, "mcq", "ms-table"), question(2, "P2", 6, "mcq", "ms-note")], "answers");
    const [table, note] = images();
    expect(table[5]).toBeCloseTo(mm(300 + TAIL_MARGIN_PX), 4);
    expect(note[5]).toBeCloseTo(mm(1000), 4); // a multiple-choice question crop would lose that line; a mark scheme never does
  });

  it("prints a slightly-too-wide crop upright at its own size by cutting blank side columns", async () => {
    await downloadQuestionPdf([question(1, "P2", 4, "wide")], "questions");
    const [image] = images();
    const width = mm(800 + 2 * SIDE_MARGIN_PX);
    expect(image[4]).toBeCloseTo(width, 4);
    expect(image[5]).toBeCloseTo(mm(300), 4);
    expect(image[2]).toBeCloseTo((210 - width) / 2, 4); // centred on an upright A4 page
    expect(addPage.mock.calls.some((call) => call.includes("landscape"))).toBe(false);
  });

  it("keeps an upright-able crop on a landscape page that already has room, instead of turning the paper", async () => {
    await downloadQuestionPdf([question(1, "P2", 4, "landscape"), question(2, "P2", 4, "wide")], "questions");
    const [wide, narrow] = images();
    expect(wide[4]).toBeCloseTo(mm(1380), 4);
    expect(narrow[4]).toBeCloseTo(mm(800 + 2 * SIDE_MARGIN_PX), 4);
    expect(narrow[2]).toBeCloseTo((297 - narrow[4]) / 2, 4); // centred on the same landscape page
    expect(narrow[3]).toBeGreaterThan(wide[3] + wide[5]); // below it, on the same page
    expect(addPage.mock.calls.filter((call) => call.includes("portrait"))).toHaveLength(0);
  });
});

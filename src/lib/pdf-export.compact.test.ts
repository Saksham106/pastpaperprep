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

// IB sciences crops print at 126 dpi. Each crop is 1042 × 1000 px (≈ 202 mm): 250 px of question, then the
// exam page's white, then a "Turn over" line on the bottom rows.
const DPI = 126;
const WIDTH = 1042, HEIGHT = 1000, INK_ROWS = 250;
const inkAt = (y: number, x: number) => (y < INK_ROWS && x > 100 && x < 900) || (y >= 985 && y < 995 && x > 870 && x < 960);
const mm = (px: number) => px * 25.4 / DPI;

const question = (number: number, component: string, marks: number) => ({
  id: `2023-may-tz1-hl-${component.toLowerCase()}-q${number}`, bankSlug: "ib-chemistry-hl", year: 2023, session: "May",
  paper: Number(component.slice(1, 2)), number, component, marks, zone: "TZ1", primaryTopic: "Acids and bases", subtopics: [],
  questionImages: [`https://signed.test/crop-${component}-${number}.webp`], markschemeImages: [], solution: null,
}) as unknown as UnifiedQuestion;

const images = () => addImage.mock.calls.filter((call) => call[1] === "JPEG");

describe("compact multiple-choice worksheets", () => {
  let originalImage: typeof window.Image;
  beforeEach(() => {
    vi.clearAllMocks();
    originalImage = window.Image;
    window.Image = class {
      naturalWidth = WIDTH; naturalHeight = HEIGHT; crossOrigin = "";
      onload: ((event: Event) => void) | null = null;
      set src(value: string) {
        if (value.startsWith("data:image/svg")) { this.naturalWidth = 256; this.naturalHeight = 256; }
        queueMicrotask(() => this.onload?.(new Event("load")));
      }
    } as unknown as typeof window.Image;
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((name: string) => {
      if (name !== "canvas") return createElement(name);
      const canvas = { width: 0, height: 0, toDataURL: () => "data:image/jpeg;base64,AA==" };
      return Object.assign(canvas, { getContext: () => ({
        fillStyle: "#fff", fillRect() {}, drawImage() {}, putImageData() {},
        getImageData: (_x: number, _y: number, width: number, height: number) => {
          const data = new Uint8ClampedArray(width * height * 4).fill(255);
          if (width === WIDTH) for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
            if (inkAt(y, x)) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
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
    const kept = INK_ROWS + Math.round(4 * DPI / 25.4);
    for (const image of images()) {
      expect(image[4]).toBeCloseTo(210, 4); // a full-page-wide crop prints at A4 width, as before
      expect(image[5]).toBeCloseTo(mm(kept), 4);
    }
    expect(addPage).not.toHaveBeenCalled();
  });

  it("leaves written-answer crops whole, writing space included", async () => {
    await downloadQuestionPdf([question(1, "P2", 6), question(2, "P2", 6)], "questions");
    for (const image of images()) expect(image[5]).toBeCloseTo(mm(HEIGHT), 4);
    expect(addPage).toHaveBeenCalledTimes(1);
  });

  it("leaves one-mark questions on written papers alone", async () => {
    await downloadQuestionPdf([question(1, "P2", 1)], "questions");
    expect(images()[0][5]).toBeCloseTo(mm(HEIGHT), 4);
  });
});

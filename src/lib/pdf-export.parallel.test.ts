import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assetRelayPreferred, RELAY_PREFERENCE_MS, relayedAssetUrl, resetAssetRelayForTests } from "@/lib/asset-relay";
import { downloadQuestionPdf, type PdfExportQuestion } from "@/lib/pdf-export";

const { addImage, save, track } = vi.hoisted(() => ({ addImage: vi.fn(), save: vi.fn(), track: vi.fn() }));
vi.mock("@/lib/product-analytics", () => ({ trackProductEvent: track }));
vi.mock("jspdf", () => ({ jsPDF: class {
  addImage = addImage; save = save;
  addPage() {} deletePage() {} roundedRect() {} setProperties() {} setFont() {} setFontSize() {} setTextColor() {} text() {}
  setPage() {} setDrawColor() {} setFillColor() {} setLineWidth() {} line() {} textWithLink() {}
  getTextWidth(value: string) { return value.length * 1.5; }
  splitTextToSize(value: string) { return [value]; }
} }));

/** What the network does with a request: an image, a dropped connection, or an HTTP refusal. */
type Answer = "ok" | "drop" | 403 | 404;
let network: (url: string) => Answer;
let requested: string[];
let drawn: string[];
let inFlight: number;
let peak: number;
let canvases: Array<{ width: number; height: number; url: string }>;
let bytes: (url: string) => string;
const blobs = new Map<string, string>();
const DELAY = 20;

class FakeImage {
  naturalWidth = 500; naturalHeight = 300; crossOrigin = ""; url = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    if (!value) { inFlight -= 1; return; }
    if (value.startsWith("data:")) { queueMicrotask(() => this.onload?.()); return; }
    if (value.startsWith("blob:")) { this.url = blobs.get(value)!; queueMicrotask(() => this.onload?.()); return; }
    this.url = value;
    requested.push(value);
    const answer = network(value);
    peak = Math.max(peak, ++inFlight);
    setTimeout(() => {
      if (!this.onload) return;
      inFlight -= 1;
      if (answer === "ok") this.onload(); else this.onerror?.();
    }, DELAY);
  }
}

const question = (number: number, extra: Partial<PdfExportQuestion> = {}) => ({
  id: `q${number}`, bankSlug: "ib-hl", year: 2024, session: "May", paper: 1, number, marks: 2, primaryTopic: "Algebra",
  subtopics: [], secondaryTopics: [], solution: null, questionImages: [`https://s.test/q${number}`], markschemeImages: [`https://s.test/a${number}`], ...extra,
}) as unknown as PdfExportQuestion;
const paper = (count: number) => Array.from({ length: count }, (_, index) => question(index + 1));
const imageRequests = () => requested.filter((url) => !url.includes("fonts"));

/** Runs an export on fake time and returns how it ended. */
async function run(...args: Parameters<typeof downloadQuestionPdf>) {
  const done = downloadQuestionPdf(...args).then(() => null, (error: Error) => error);
  let ended: Error | null | undefined;
  void done.then((value) => { ended = value; });
  for (let step = 0; step < 6000 && ended === undefined; step += 1) await vi.advanceTimersByTimeAsync(10);
  return done;
}

describe("worksheet PDF images loading ahead", () => {
  let createElement: typeof document.createElement;
  const unhandled = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    // Dynamic imports need real time: only the timers this test drives are faked.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    window.localStorage.clear();
    resetAssetRelayForTests();
    process.on("unhandledRejection", unhandled);
    network = () => "ok"; bytes = (url) => `bytes of ${url}`;
    requested = []; drawn = []; inFlight = 0; peak = 0; blobs.clear(); canvases = [];
    vi.stubGlobal("Image", FakeImage);
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      requested.push(url);
      init?.signal?.throwIfAborted();
      await new Promise((resolve) => setTimeout(resolve, DELAY));
      init?.signal?.throwIfAborted();
      const answer = network(url);
      if (answer === "drop") throw new TypeError("Failed to fetch");
      if (answer !== "ok") return new Response(null, { status: answer });
      return { ok: true, status: 200, blob: async () => ({ url }), arrayBuffer: async () => Uint8Array.from(Buffer.from(bytes(url))).buffer } as unknown as Response;
    }));
    let blobCount = 0;
    let lastFetched = "";
    vi.stubGlobal("crypto", { subtle: { digest: async (_name: string, data: ArrayBuffer) => {
      lastFetched = Buffer.from(data).toString().replace("bytes of ", "");
      return Uint8Array.from(createHash("sha256").update(Buffer.from(data)).digest()).buffer;
    } } });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: (blob: { url?: string }) => {
      const key = `blob:${++blobCount}`; blobs.set(key, blob.url ?? lastFetched); return key;
    } });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((name: string) => {
      if (name !== "canvas") return createElement(name);
      const canvas = { width: 0, height: 0, url: "", toDataURL: () => canvas.url };
      canvases.push(canvas);
      return Object.assign(canvas, { getContext: () => ({ fillStyle: "", fillRect() {}, putImageData() {},
        drawImage: (image: FakeImage) => { canvas.url = image.url; },
        getImageData: () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4) }) }) }) as unknown as HTMLCanvasElement;
    }) as typeof document.createElement);
    addImage.mockImplementation((data: string, format: string) => { if (format === "JPEG") drawn.push(data); });
  });
  afterEach(async () => {
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off("unhandledRejection", unhandled);
    vi.unstubAllGlobals(); vi.restoreAllMocks();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("loads several images at once but prints and requests them in page order", async () => {
    expect(await run(paper(20), "both")).toBeNull();
    const expected = [...paper(20).map((item) => item.questionImages[0]), ...paper(20).map((item) => item.markschemeImages[0])];
    expect(drawn).toEqual(expected);
    expect(imageRequests()).toEqual(expected);
    expect(peak).toBeGreaterThan(4);
    expect(peak).toBeLessThanOrEqual(12);
    expect(save).toHaveBeenCalledOnce();
    // Every page's pixels are freed once drawn; waiting for the garbage collector pushed the peak past 1 GB.
    const pages = canvases.filter(({ url }) => url.startsWith("https:"));
    expect(pages.length).toBeGreaterThanOrEqual(40);
    expect(pages.every(({ width, height }) => width === 0 && height === 0)).toBe(true);
  });

  it("requests exactly the images it prints: no letters' mark schemes, no repeated case study, answers after each question", async () => {
    const caseImages = ["https://s.test/case-1", "https://s.test/case-2"];
    const questions = [
      question(1, { stimulusId: "case", stimulusImageCount: 2, questionImages: [...caseImages, "https://s.test/q1"] }),
      question(2, { stimulusId: "case", stimulusImageCount: 2, questionImages: [...caseImages, "https://s.test/q2"] }),
      question(3, { mcqAnswer: { answers: ["B"] } as PdfExportQuestion["mcqAnswer"] }),
    ];
    for (const [content, placement] of [["both", "all-answers-last"], ["both", "after-each-question"], ["answers", "all-answers-last"], ["questions", "all-answers-last"]] as const) {
      requested = []; drawn = [];
      expect(await run(questions, content, undefined, undefined, placement)).toBeNull();
      expect(imageRequests()).toEqual(drawn);
      expect(drawn).not.toContain("https://s.test/a3");
      expect(drawn.filter((url) => url === caseImages[0])).toHaveLength(content === "answers" ? 0 : placement === "after-each-question" ? 2 : 1);
    }
  });

  it("finishes through a short connection drop, with every image in place", async () => {
    let until = 0;
    network = (url) => { if (url.endsWith("q8") && !until) until = Date.now() + 1500; return Date.now() < until ? "drop" : "ok"; };
    expect(await run(paper(20), "both")).toBeNull();
    expect(drawn).toEqual([...paper(20).map((item) => item.questionImages[0]), ...paper(20).map((item) => item.markschemeImages[0])]);
  });

  it("gives up on a lost connection after bounded retries, with today's message and no PDF", async () => {
    let lost = false;
    network = (url) => { if (url.endsWith("q8")) lost = true; return lost ? "drop" : "ok"; };
    const error = await run(paper(20), "both");
    expect(error?.message).toBe("Could not load https://s.test/q8");
    expect(save).not.toHaveBeenCalled();
    const sent = requested.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requested).toHaveLength(sent);
    expect(imageRequests().filter((url) => url.endsWith("q8"))).toHaveLength(4);
  });

  it("does not keep retrying an image storage refuses", async () => {
    for (const status of [403, 404] as const) {
      requested = [];
      network = (url) => url.endsWith("q3") ? status : "ok";
      expect((await run(paper(10), "questions"))?.message).toBe("Could not load https://s.test/q3");
      expect(imageRequests().filter((url) => url.endsWith("q3"))).toHaveLength(2);
    }
  });

  it("does not retry a signed link that has expired", async () => {
    const lapsed = `https://x.supabase.co/storage/v1/object/sign/a/q1.webp?token=h.${btoa(JSON.stringify({ exp: 1000 }))}.s`;
    network = () => "drop";
    expect((await run([question(1, { questionImages: [lapsed] })], "questions"))?.message).toBe(`Could not load ${lapsed}`);
    expect(imageRequests()).toEqual([lapsed]);
  });

  it("stops soon after a cancel without waiting for a question to finish, and sends nothing more", async () => {
    let current = true;
    network = (url) => { if (url.endsWith("q9")) current = false; return "ok"; };
    expect(await run(paper(50), "both", undefined, undefined, "all-answers-last", undefined, () => current)).toMatchObject({ name: "AbortError", message: "PDF request scope expired" });
    const sent = requested.length;
    expect(sent).toBeLessThan(25);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requested).toHaveLength(sent);
    expect(inFlight).toBe(0);
    expect(save).not.toHaveBeenCalled();
  });

  it("stops the downloads under way when progress throws", async () => {
    expect(await run(paper(30), "questions", (complete) => { if (complete === 5) throw new DOMException("stop", "AbortError"); })).toMatchObject({ message: "stop" });
    const sent = requested.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requested).toHaveLength(sent);
    expect(inFlight).toBe(0);
  });

  it("checks reviewed 0606 crops just as strictly while loading them ahead", async () => {
    const crop = (number: number) => {
      const source = `https://s.test/r${number}`;
      return question(number, { questionImages: [source], markschemeImages: [], questionPrintSizesPt: [[500, 300]], questionRasterSizesPx: [[500, 300]],
        questionPrintSegments: [[{ sourceY: 0, sourceHeight: 200, sourcePage: 1, physicalHeightPt: 200 },
          { sourceY: 200, sourceHeight: 100, sourcePage: 2, physicalHeightPt: 100, include: false, imageSha256: createHash("sha256").update(`bytes of ${source}`).digest("hex") }]] as PdfExportQuestion["questionPrintSegments"] });
    };
    const questions = Array.from({ length: 10 }, (_, index) => crop(index + 1));
    expect(await run(questions, "questions")).toBeNull();
    expect(drawn).toEqual(questions.map((item) => item.questionImages[0]));

    // Changed bytes are refused at once, never retried and never printed.
    requested = []; save.mockClear();
    bytes = (url) => url.endsWith("r4") ? "changed" : `bytes of ${url}`;
    expect((await run(questions, "questions"))?.message).toBe("Verified image SHA-256 mismatch");
    expect(requested.filter((url) => url.endsWith("r4"))).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();

    // A dropped connection is retried, and the retried bytes are checked too.
    requested = [];
    let drops = 1;
    network = (url) => url.endsWith("r4") && drops-- > 0 ? "drop" : "ok";
    expect((await run(questions, "questions"))?.message).toBe("Verified image SHA-256 mismatch");
    expect(requested.filter((url) => url.endsWith("r4"))).toHaveLength(2);

    // An incomplete binding is refused before its image is ever requested.
    requested = [];
    const unbound = { ...questions[1], questionRasterSizesPx: [null] } as unknown as PdfExportQuestion;
    expect((await run([questions[0], unbound], "questions"))?.message).toBe("Reviewed furniture exclusion lacks a bound source image hash");
    expect(requested).not.toContain("https://s.test/r2");
  });

  describe("on a network that blocks the storage host", () => {
    const r2 = (name: string) => `https://${"0".repeat(32)}.r2.cloudflarestorage.com/b/${name}.webp?X-Amz-Signature=x`;
    const blocked = (count: number) => Array.from({ length: count }, (_, index) => question(index + 1, { questionImages: [r2(`q${index + 1}`)], markschemeImages: [] }));

    it("finds the relay with the first image alone, then loads the rest through it", async () => {
      network = (url) => url.startsWith("/api/") ? "ok" : "drop";
      const questions = blocked(20);
      expect(await run(questions, "questions")).toBeNull();
      expect(requested).toEqual([r2("q1"), ...questions.map((item) => relayedAssetUrl(item.questionImages[0]))]);
      expect(drawn).toHaveLength(20);
      expect(assetRelayPreferred()).toBe(true);
      expect(track.mock.calls.filter(([event]) => event === "asset_relay_enabled")).toHaveLength(1);
    });

    it("switches several images over together when the block starts mid-export", async () => {
      let isBlocked = false;
      network = (url) => { if (url === r2("q10")) isBlocked = true; return url.startsWith("/api/") || !isBlocked ? "ok" : "drop"; };
      expect(await run(blocked(30), "questions")).toBeNull();
      expect(drawn).toHaveLength(30);
      expect(assetRelayPreferred()).toBe(true);
      expect(track.mock.calls.filter(([event]) => event === "asset_relay_enabled")).toHaveLength(1);
    });

    it("goes back to direct links when the relay fails for many images at once", async () => {
      window.localStorage.setItem("ppp:asset-relay-until", String(Date.now() + RELAY_PREFERENCE_MS));
      let relayDown = false;
      network = (url) => { if (url === relayedAssetUrl(r2("q10"))) relayDown = true; return url.startsWith("/api/") && relayDown ? "drop" : "ok"; };
      expect(await run(blocked(30), "questions")).toBeNull();
      expect(drawn).toHaveLength(30);
      expect(assetRelayPreferred()).toBe(false);
    });
  });
});

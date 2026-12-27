import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPdfImageQueue, type PdfImageRequest } from "@/lib/pdf-image-queue";

const requestsFor = (count: number): PdfImageRequest[] => Array.from({ length: count }, (_, index) => ({ source: `i${index}` }));

/** Loads that finish only when the test says so. */
function manualLoads() {
  const started: string[] = [];
  const signals = new Map<string, AbortSignal>();
  const settle = new Map<string, { resolve: (value: string) => void; reject: (error: unknown) => void }>();
  const load = vi.fn(({ source }: PdfImageRequest, signal: AbortSignal) => new Promise<string>((resolve, reject) => {
    started.push(source);
    signals.set(source, signal);
    settle.set(source, { resolve, reject });
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  return { started, signals, load, finish: (source: string) => settle.get(source)!.resolve(source), fail: (source: string, error: unknown) => settle.get(source)!.reject(error) };
}
const flush = () => vi.advanceTimersByTimeAsync(0);
const unhandled = vi.fn();

describe("PDF image queue", () => {
  beforeEach(() => { vi.useFakeTimers(); unhandled.mockClear(); process.on("unhandledRejection", unhandled); });
  afterEach(async () => {
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("hands images over in order however they arrive, never holding more than the limit", async () => {
    const requests = requestsFor(40);
    let inFlight = 0, peak = 0, taken = 0, started = 0, peakHeld = 0;
    const queue = createPdfImageQueue({ requests, ahead: 6, canRetry: () => false, load: async ({ source }) => {
      started += 1; peak = Math.max(peak, ++inFlight); peakHeld = Math.max(peakHeld, started - taken);
      await new Promise((resolve) => setTimeout(resolve, 10 + (Number(source.slice(1)) * 37) % 50));
      inFlight -= 1;
      return source;
    } });
    const order: string[] = [];
    const run = (async () => { for (const request of requests) { order.push(await queue.take(request)); taken += 1; } })();
    await vi.runAllTimersAsync();
    await run;
    expect(order).toEqual(requests.map(({ source }) => source));
    expect(started).toBe(40);
    expect(peak).toBe(6);
    // One more than the limit for a moment: the image just handed over is replaced before the caller counts it.
    expect(peakHeld).toBeLessThanOrEqual(7);
  });

  it("loads the first image alone, then opens up as images are used", async () => {
    const requests = requestsFor(30);
    const { started, load, finish } = manualLoads();
    const queue = createPdfImageQueue({ requests, ahead: 12, canRetry: () => false, load });
    const counts: number[] = [];
    for (const request of requests.slice(0, 8)) {
      const image = queue.take(request);
      await flush();
      counts.push(started.length);
      finish(request.source);
      await image;
    }
    expect(counts[0]).toBe(1);
    expect(counts).toEqual([1, 3, 6, 9, 12, 15, 18, 19]);
    queue.close();
  });

  it("reports a failure when its image is reached, not before", async () => {
    const requests = requestsFor(4);
    const { load, finish, fail } = manualLoads();
    const queue = createPdfImageQueue({ requests, canRetry: () => false, load });
    const first = queue.take(requests[0]);
    finish("i0");
    await first;
    fail("i2", new Error("gone"));
    finish("i1");
    await expect(queue.take(requests[1])).resolves.toBe("i1");
    await expect(queue.take(requests[2])).rejects.toThrow("gone");
    queue.close();
  });

  it("retries a dropped image a few times with growing waits, then gives up with its error", async () => {
    const times: number[] = [];
    const start = Date.now();
    const load = vi.fn(async (_request: PdfImageRequest, _signal: AbortSignal, retry: number) => { times.push(Date.now() - start); throw new Error(`try ${retry}`); });
    const queue = createPdfImageQueue({ requests: requestsFor(1), canRetry: () => true, load });
    const image = expect(queue.take({ source: "i0" })).rejects.toThrow("try 3");
    await vi.advanceTimersByTimeAsync(60_000);
    await image;
    expect(times).toEqual([0, 1000, 4000, 12_000]);
  });

  it("recovers when the connection returns, and never retries a permanent failure", async () => {
    const load = vi.fn(async ({ source }: PdfImageRequest, _signal: AbortSignal, retry: number) => {
      if (source === "i0" && retry < 2) throw new Error("dropped");
      if (source === "i1") throw new Error("missing");
      return source;
    });
    const queue = createPdfImageQueue({ requests: requestsFor(2), canRetry: (error) => (error as Error).message === "dropped", load });
    const first = queue.take({ source: "i0" });
    await vi.advanceTimersByTimeAsync(4000);
    await expect(first).resolves.toBe("i0");
    await expect(queue.take({ source: "i1" })).rejects.toThrow("missing");
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("stops every download as soon as any image arrives after a cancel, and requests nothing more", async () => {
    let current = true;
    const requests = requestsFor(20);
    const { started, signals, load, finish } = manualLoads();
    const queue = createPdfImageQueue({ requests, canRetry: () => true, load, isCurrent: () => current });
    for (const request of requests.slice(0, 4)) { const image = queue.take(request); await flush(); finish(request.source); await image; }
    const waiting = expect(queue.take(requests[4])).rejects.toMatchObject({ name: "AbortError", message: "PDF request scope expired" });
    await flush();
    const before = started.length;
    current = false;
    finish("i7"); // not the image the builder is waiting for
    await waiting;
    expect(signals.get("i4")!.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(started).toHaveLength(before);
    await expect(queue.take(requests[5])).rejects.toMatchObject({ name: "AbortError" });
  });

  it("does not retry after a cancel or once closed", async () => {
    for (const stop of ["cancel", "close"] as const) {
      let current = true;
      const load = vi.fn(async () => { throw new Error("dropped"); });
      const queue = createPdfImageQueue({ requests: requestsFor(1), canRetry: () => true, load, isCurrent: () => current });
      const image = expect(queue.take({ source: "i0" })).rejects.toMatchObject({ name: "AbortError" });
      await flush();
      if (stop === "cancel") current = false; else queue.close();
      await vi.advanceTimersByTimeAsync(60_000);
      await image;
      expect(load).toHaveBeenCalledTimes(1);
    }
  });

  it("loads an unplanned image on its own rather than handing over another one", async () => {
    const queue = createPdfImageQueue({ requests: requestsFor(2), canRetry: () => false, load: async ({ source, sha256 }) => `${source}${sha256 ?? ""}` });
    await expect(queue.take({ source: "other" })).resolves.toBe("other");
    await expect(queue.take({ source: "i0", sha256: "#h" })).resolves.toBe("i0#h");
    await expect(queue.take({ source: "i0" })).resolves.toBe("i0");
    await expect(queue.take({ source: "i1" })).resolves.toBe("i1");
  });
});

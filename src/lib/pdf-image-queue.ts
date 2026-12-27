/**
 * Loads a worksheet's images ahead of the page builder, which still uses them one by one in order. Waiting for
 * each image in turn was about 95% of a 50-question export; with 6 loading ahead a lab export at 500 ms an image
 * went from 75 s to 14 s (2026-12-27).
 */

/**
 * Images downloading or waiting to be drawn at any moment. Images arriving close together raise an export's peak
 * memory, which older phones have little of, so this is the cautious setting: 12 was faster over HTTP/2 (8 s
 * against 14 s) but about the same over HTTP/1.1.
 */
export const PDF_IMAGES_AHEAD = 6;
/** Waits before each retry: 12 s in all, so an export survives a 10 s drop. */
export const PDF_IMAGE_RETRY_DELAYS_MS = [1000, 3000, 8000];

/** One image the builder will ask for; `sha256` marks a reviewed crop whose bytes must match that hash. */
export type PdfImageRequest = { source: string; sha256?: string };

const scopeExpired = () => new DOMException("PDF request scope expired", "AbortError");

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

export function createPdfImageQueue<T>({ requests, load, canRetry, isCurrent = () => true, ahead = PDF_IMAGES_AHEAD, retryDelays = PDF_IMAGE_RETRY_DELAYS_MS }: {
  /** Every image in the order `take` will ask for them. */
  requests: readonly PdfImageRequest[];
  /** `retry` is 0 for the first try. */
  load: (request: PdfImageRequest, signal: AbortSignal, retry: number) => Promise<T>;
  canRetry: (error: unknown, request: PdfImageRequest) => boolean;
  /** False once the export was cancelled or the account changed: nothing more is requested. */
  isCurrent?: () => boolean;
  ahead?: number;
  retryDelays?: readonly number[];
}) {
  const controller = new AbortController();
  const { signal } = controller;
  const pending: Array<{ request: PdfImageRequest; image: Promise<T> }> = [];
  let next = 0;
  let used = 0;

  const assertCurrent = () => {
    if (!isCurrent()) controller.abort(scopeExpired());
    signal.throwIfAborted();
  };

  const loadWithRetries = async (request: PdfImageRequest): Promise<T> => {
    for (let retry = 0; ; retry += 1) {
      assertCurrent();
      try {
        const image = await load(request, signal, retry);
        // Any arrival notices a cancel, so the builder never waits on for the image it is at.
        assertCurrent();
        return image;
      } catch (error) {
        assertCurrent();
        if (retry >= retryDelays.length || !canRetry(error, request)) throw error;
      }
      await pause(retryDelays[retry], signal);
    }
  };

  const start = (request: PdfImageRequest) => {
    const image = loadWithRetries(request);
    // A failure is reported when the builder reaches that image, not before.
    image.catch(() => {});
    return { request, image };
  };

  const fill = () => {
    // Twice as many as have been used: on a slow link the first images aren't left sharing it with a full queue.
    const limit = Math.min(ahead, Math.max(1, used * 2));
    while (pending.length < limit && next < requests.length) pending.push(start(requests[next++]));
  };

  return {
    /** The next image, in the order of `requests`. */
    async take(request: PdfImageRequest): Promise<T> {
      assertCurrent();
      fill();
      const planned = pending[0]?.request;
      // Never hand over another image: one that wasn't planned here is loaded on its own.
      if (planned?.source !== request.source || planned.sha256 !== request.sha256) return start(request).image;
      const image = await pending[0].image;
      pending.shift();
      used += 1;
      fill();
      return image;
    },
    /** Stops every download and retry still under way. */
    close() { controller.abort(scopeExpired()); },
  };
}

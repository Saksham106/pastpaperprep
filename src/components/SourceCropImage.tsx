import Image from "next/image";
import { useEffect, useState, useSyncExternalStore, type ReactEventHandler, type ReactNode } from "react";
import { assetHost } from "@/lib/asset-host";
import { assetRelayPreferred, isRelayableAssetUrl, preferAssetRelay, relayedAssetUrl, subscribeAssetRelay } from "@/lib/asset-relay";
import type { BankSlug } from "@/lib/banks";
import { isImageSize, type ImageSize } from "@/lib/image-sizes";
import { trackProductEvent } from "@/lib/product-analytics";
import { matchesReviewedDisplayCrop, type VisibleImageCrop } from "@/lib/reviewed-blank-tails";
import { fetchVerifiedImageBlob } from "@/lib/verified-asset-bytes";

/**
 * The box a question image takes before it loads when its real size is unknown. Placeholders use
 * the same box, so swapping one for the other moves nothing.
 */
export const UNSIZED_QUESTION_IMAGE: ImageSize = [1400, 1000];

/** Width and height an image (or its placeholder) reserves: its real pixel size when known. */
export function questionImageBox(size: ImageSize | null | undefined): ImageSize {
  return isImageSize(size) ? size : UNSIZED_QUESTION_IMAGE;
}

/** A loading box exactly the shape of the image that replaces it. */
export function AssetPlaceholder({ size, label, children }: { size?: ImageSize | null; label?: string; children?: ReactNode }) {
  const [width, height] = questionImageBox(size);
  // With children (an error and its retry), the box keeps its reserved shape and shows them instead.
  if (children) return <div className="asset-placeholder" style={{ aspectRatio: `${width} / ${height}` }}>{children}</div>;
  return <div className="asset-placeholder" style={{ aspectRatio: `${width} / ${height}` }} {...(label ? { role: "status" } : { "aria-hidden": true })}>
    {label ? <><span className="placeholder-shimmer" aria-hidden="true" /><span className="placeholder-bars" aria-hidden="true"><i /><i /><i /><i /></span><span className="sr-only">{label}</span></> : null}
  </div>;
}

/**
 * A mark-scheme crop at its natural size (never enlarged). With a known size the box is set
 * before the image loads: the same width it would take once loaded, and the height from its shape.
 */
export function MarkSchemeImage({ src: signedSrc, alt, size, onError: onFinalError }: { src: string; alt: string; size?: ImageSize | null; onError?: ReactEventHandler<HTMLImageElement> }) {
  const [src, onError] = useRelayFallback(signedSrc, onFinalError);
  if (!size) return <Image unoptimized width={0} height={0} src={src} alt={alt} onError={onError} />;
  return <Image unoptimized width={size[0]} height={size[1]} style={{ width: size[0], height: "auto" }} src={src} alt={alt} onError={onError} />;
}

const serverRelaySnapshot = () => false;

/**
 * The link an image loads from, and its error handler. A signed private link that fails to load is
 * tried once through pastpaperprep.com (some networks block the storage host; src/lib/asset-relay.ts),
 * and from then on every image in this browser loads that way. Only a failure after that reaches
 * `onFinalError`, which re-signs or reports the image as before.
 */
function useRelayFallback(signedSrc: string, onFinalError?: ReactEventHandler<HTMLImageElement>) {
  const preferred = useSyncExternalStore(subscribeAssetRelay, assetRelayPreferred, serverRelaySnapshot);
  const [relayedFor, setRelayedFor] = useState<string | null>(null);
  const relayable = isRelayableAssetUrl(signedSrc);
  const relayed = relayable && (preferred || relayedFor === signedSrc);
  // Other images keep the caller's handler as is (next/image re-sets `src` whenever a handler is present).
  const onError: ReactEventHandler<HTMLImageElement> | undefined = relayable && !relayed
    ? () => {
      setRelayedFor(signedSrc);
      preferAssetRelay("image", signedSrc);
    }
    : onFinalError;
  return [relayed ? relayedAssetUrl(signedSrc) : signedSrc, onError] as const;
}

/** Clips only a signed, reviewed furniture tail; never changes the image width. */
export function SourceCropImage({ src: signedSrc, alt, crop, size, visibleHeight, bankSlug, questionId, onError: onFinalError, priority = false }: {
  src: string;
  alt: string;
  bankSlug: BankSlug;
  questionId: string;
  crop?: VisibleImageCrop | null;
  /** Real pixel [width, height] from the asset response, so the image holds its final box before it loads. */
  size?: ImageSize | null;
  /** A multiple-choice crop's on-screen height without its blank tail (src/lib/question-trims.ts). */
  visibleHeight?: number | null;
  onError?: ReactEventHandler<HTMLImageElement>;
  /** The first question image on the page: fetch it before anything else below the fold. */
  priority?: boolean;
}) {
  const [src, onError] = useRelayFallback(signedSrc, onFinalError);
  const verified = Boolean(crop && matchesReviewedDisplayCrop(bankSlug, questionId, crop));
  const loading = { loading: priority ? "eager" : "lazy", fetchPriority: priority ? "high" : "auto", ...(priority ? { onLoad: reportFirstQuestionImage(bankSlug, src, verified) } : {}) } as const;
  if (!crop || !verified) {
    const [width, height] = questionImageBox(size);
    if (visibleHeight && isImageSize(size) && visibleHeight > 0 && visibleHeight < height) {
      return <TrimmedImage key={`${src}:${visibleHeight}`} src={src} alt={alt} width={width} height={height} visibleHeight={visibleHeight} onError={onError} loading={loading} />;
    }
    return <Image unoptimized width={width} height={height} src={src} alt={alt} onError={onError} {...loading} />;
  }
  // The hash check fetches the signed link itself (relaying it when needed); `src` is its plain-image fallback.
  return <VerifiedCrop key={`${signedSrc}:${crop.imageSha256}`} signedSrc={signedSrc} src={src} alt={alt} crop={crop} onError={onError} loading={loading} />;
}

// The bank page's core moment: on a page that was loaded directly (not reached by in-app
// navigation), how long after the document started loading the first question image was on screen.
let firstQuestionImageReported = false;
// `host` comes from the signed or public source, not a verified crop's local blob: URL.
function reportFirstQuestionImage(bank: BankSlug, src: string, verifiedCrop: boolean) {
  return () => {
    if (firstQuestionImageReported || typeof performance === "undefined") return;
    firstQuestionImageReported = true;
    // Document age is not route-to-image time after a client navigation, so those are not sent.
    try {
      const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (!entry || new URL(entry.name).pathname !== window.location.pathname) return;
    } catch { return; }
    trackProductEvent("question_image_first_load", { bank, ms: Math.round(performance.now()), host: assetHost(src), verifiedCrop });
  };
}

type ImageLoading = { loading: "eager" | "lazy"; fetchPriority: "high" | "auto"; onLoad?: () => void };

/**
 * Shows the image down to `visibleHeight` only, in a box of that shape from the start (no shift when it loads). If the
 * image that arrives isn't exactly the measured size (replaced since the trim was measured), it shows whole.
 */
function TrimmedImage({ src, alt, width, height, visibleHeight, onError, loading }: { src: string; alt: string; width: number; height: number; visibleHeight: number; onError?: ReactEventHandler<HTMLImageElement>; loading: ImageLoading }) {
  const [whole, setWhole] = useState(false);
  if (whole) return <Image unoptimized width={width} height={height} src={src} alt={alt} onError={onError} {...loading} />;
  return <div className="source-trimmed" style={{ aspectRatio: `${width} / ${visibleHeight}` }}>
    <Image unoptimized width={width} height={height} src={src} alt={alt} onError={onError} {...loading}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (image.naturalWidth !== width || image.naturalHeight !== height) setWhole(true);
        loading.onLoad?.();
      }} />
  </div>;
}

function VerifiedCrop({ signedSrc, src, alt, crop, onError, loading }: { signedSrc: string; src: string; alt: string; crop: VisibleImageCrop; onError?: ReactEventHandler<HTMLImageElement>; loading: ImageLoading }) {
  const [verifiedUrl, setVerifiedUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const blob = await fetchVerifiedImageBlob(signedSrc, crop.imageSha256);
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setVerifiedUrl(objectUrl);
      } catch { if (active) setFailed(true); }
    })();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [signedSrc, crop.imageSha256]);
  if (failed) return <Image unoptimized width={crop.fullWidthPx} height={crop.fullHeightPx} src={src} alt={alt} onError={onError} {...loading} />;
  const box = { aspectRatio: `${crop.fullWidthPx} / ${crop.visibleHeightPx}` };
  // Verifying holds the clipped image's box, so the image lands without moving anything.
  if (!verifiedUrl) return <div className="source-tail-clipped" style={box} role="status" aria-label="Verifying original image" />;
  return <div className="source-tail-clipped" style={box}>
    <Image unoptimized width={crop.fullWidthPx} height={crop.fullHeightPx} src={verifiedUrl} alt={alt} onError={onError} {...loading} />
  </div>;
}

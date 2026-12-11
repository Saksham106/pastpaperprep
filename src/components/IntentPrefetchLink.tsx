"use client";

import Link, { useLinkStatus } from 'next/link';
import { useRef, useState, type ComponentProps } from 'react';
import { prefetchesNothing } from '@/lib/prefetch-policy';

type IntentPrefetchLinkProps = Omit<ComponentProps<typeof Link>, 'prefetch'> & {
  /** A likely click: prefetch as soon as the link is on screen, like a plain Next Link. */
  eager?: boolean;
};

/** A finger that travels further than this before lifting was scrolling, not tapping. */
const TAP_SLOP_PX = 10;

/** Data saver or a 2G-class connection: no speculative requests at all. */
function saveData(): boolean {
  if (typeof navigator === 'undefined') return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData) || /(^|-)2g$/.test(connection?.effectiveType ?? '');
}

/**
 * Dense catalogs defer Next's automatic prefetch until intent: mouse hover, keyboard focus, or a
 * tap. A finger swiping across a card while scrolling is not intent (PR #572 review: a swipe over a
 * cold card fetched ~86 KB nobody opened), and data saver / 2G never speculates.
 */
/**
 * Click feedback while Next waits for a page that wasn't prefetched (e.g. /login, which is never prefetched to save
 * cost). An empty, hidden marker: CSS pulses the link itself after 150 ms (globals.css, `.link-pending`), so fast
 * navigations show nothing and nothing moves. No request, no loading.tsx (public pages keep content-first HTML, #395).
 */
function PendingMarker() {
  const { pending } = useLinkStatus();
  return <span className="link-pending" aria-hidden="true" data-pending={pending || undefined} />;
}

export function IntentPrefetchLink({ eager = false, children, onPointerEnter, onMouseEnter, onFocus, onTouchStart, onTouchMove, onTouchEnd, ...props }: IntentPrefetchLinkProps) {
  // Compare URL values, not UrlObject identity; equivalent server props can be recreated.
  const destination = JSON.stringify([props.href, props.as]);
  const [intent, setIntent] = useState({ destination, active: false });
  if (intent.destination !== destination) setIntent({ destination, active: false });
  const active = intent.destination === destination && intent.active;
  const activate = () => { if (!saveData()) setIntent({ destination, active: true }); };
  const touch = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  // Some per-request pages gain nothing from a prefetch but still cost a render (prefetch-policy.ts).
  const prefetch = ((eager && !saveData()) || active) && !prefetchesNothing(props.href);
  return <Link {...props} prefetch={prefetch ? null : false}
    // Hover is mouseenter, not pointerenter: browsers fire pointerenter for a finger that merely passes
    // over the link while scrolling, but mouse events only for a real mouse or after a completed tap.
    onPointerEnter={onPointerEnter}
    onMouseEnter={event => { onMouseEnter?.(event); activate(); }}
    onFocus={event => { onFocus?.(event); activate(); }}
    onTouchStart={event => { onTouchStart?.(event); const point = event.touches[0]; touch.current = point ? { x: point.clientX, y: point.clientY, moved: false } : null; }}
    onTouchMove={event => {
      onTouchMove?.(event);
      const point = event.touches[0];
      if (touch.current && point && Math.hypot(point.clientX - touch.current.x, point.clientY - touch.current.y) > TAP_SLOP_PX) touch.current.moved = true;
    }}
    onTouchEnd={event => { onTouchEnd?.(event); if (touch.current && !touch.current.moved) activate(); touch.current = null; }}
  >{children}<PendingMarker /></Link>;
}

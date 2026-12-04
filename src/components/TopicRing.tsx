const R = 6;
const C = 2 * Math.PI * R;
/** The smallest visible arc, so 1 of 300 still reads as started. */
const MIN_SHOWN = 0.08;

/** Practised share of one topic as a small ring; a green tick once every question is done. Untouched topics show nothing.
 * The ring itself is hidden from assistive tech: its text (under `id`) describes the topic checkbox via aria-describedby. */
export function TopicRing({ done, total, id }: { done: number; total: number; id: string }) {
  if (done <= 0 || total <= 0) return null;
  const share = Math.min(done / total, 1);
  const label = `${done} of ${total} practised`;
  return <span className={`topic-ring${share >= 1 ? " is-done" : ""}`} title={label} aria-hidden="true">
    <svg viewBox="0 0 16 16" aria-hidden="true">
      {share >= 1
        ? <><circle cx="8" cy="8" r={R + 1.25} /><path d="M5.2 8.2l1.9 1.9 3.6-3.8" /></>
        : <><circle className="topic-ring-track" cx="8" cy="8" r={R} /><circle className="topic-ring-fill" cx="8" cy="8" r={R} strokeDasharray={`${Math.max(share, MIN_SHOWN) * C} ${C}`} transform="rotate(-90 8 8)" /></>}
    </svg>
    <span id={id} className="sr-only">{label}</span>
  </span>;
}

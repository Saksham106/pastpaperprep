/** The colour tone of topic n: the theme defines --t1 … --t9, so courses with more topics cycle through them. */
export const toneOf = (n: number): number => ((Math.max(1, Math.trunc(n)) - 1) % 9) + 1;

/**
 * On-screen tail trims for multiple-choice question crops (src/data/question-trims/<bank>.json, written by
 * scripts/generate-question-trims.mts). A crop that runs to the bottom of its exam page carries blank space and often
 * the "© UCLES … / Turn over" footer; the card and the zoom show only the part above it. The stored image never
 * changes, and a trim applies only to an image of exactly the measured pixel size.
 */

/** [image index, full width px, full height px, visible height px, first 16 hex of the measured bytes' SHA-256 (audit)]. */
export type QuestionTrimEntry = [number, number, number, number, string];
export type EncodedQuestionTrims = { questions: Record<string, QuestionTrimEntry> };

/** Visible height per question image (null = whole image), aligned with the question's images. */
export type ImageTrims = Array<number | null>;

/** A question's trims, or undefined when none applies (no entry, or the image sizes no longer match). */
export function questionTrims(
  encoded: EncodedQuestionTrims | null | undefined,
  questionId: string,
  imageSizes: ReadonlyArray<readonly [number, number] | null> | undefined,
): ImageTrims | undefined {
  const entry = encoded && Object.hasOwn(encoded.questions, questionId) ? encoded.questions[questionId] : undefined;
  if (!entry || !imageSizes) return undefined;
  const [index, width, height, visible] = entry;
  const size = imageSizes[index];
  if (!size || size[0] !== width || size[1] !== height || !Number.isSafeInteger(visible) || visible <= 0 || visible >= height) return undefined;
  return imageSizes.map((_, i) => (i === index ? visible : null));
}

/** The box an image shows in: its trimmed height when it has one. */
export function trimmedSize(size: readonly [number, number] | null | undefined, visibleHeight: number | null | undefined): [number, number] | null | undefined {
  if (!size) return size as null | undefined;
  return visibleHeight && visibleHeight > 0 && visibleHeight < size[1] ? [size[0], visibleHeight] : [size[0], size[1]];
}

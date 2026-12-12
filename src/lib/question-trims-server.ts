import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { BankSlug } from "@/lib/banks";
import { questionTrims, type EncodedQuestionTrims, type ImageTrims } from "@/lib/question-trims";

// Server-only. The path is a constant so file tracing ships only this directory (next.config.ts).
const cache = new Map<BankSlug, Promise<EncodedQuestionTrims | null>>();

/**
 * Each question's on-screen tail trims (src/lib/question-trims.ts). A missing or unreadable file means no trims,
 * never a failed page; a trim whose pinned size differs from the question's image size is ignored.
 */
export async function loadQuestionTrims(bank: BankSlug): Promise<(questionId: string, imageSizes: ReadonlyArray<readonly [number, number] | null> | undefined) => ImageTrims | undefined> {
  let loaded = cache.get(bank);
  if (!loaded) {
    loaded = readFile(join(process.cwd(), "src", "data", "question-trims", `${bank}.json`), "utf8")
      .then((text) => JSON.parse(text) as EncodedQuestionTrims)
      .catch(() => null);
    cache.set(bank, loaded);
  }
  const encoded = await loaded;
  return (questionId, imageSizes) => questionTrims(encoded, questionId, imageSizes);
}

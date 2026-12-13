import type { BankSlug } from "@/lib/catalog";
import reviewed from "@/data/reviewed-ib-chemistry-extension-labels.json";
import { applyIbChemistryLabels, type IbChemistryLabels } from "@/lib/ib-chemistry-labels.mjs";

/**
 * Reviewed labels for the IB Chemistry 2016-2019 rows: corrected primaries and verified secondary subtopics
 * (scripts/build-ib-chemistry-extension-labels.mjs, docs/ib-chemistry-extension-labels.md). Applied at load time so the
 * sealed runtime bytes stay unchanged. The logic lives in ib-chemistry-labels.mjs, which the public bank index shares.
 */
const BANKS = reviewed.banks as Record<string, Record<string, IbChemistryLabels>>;

export function ibChemistryExtensionLabels(slug: BankSlug, id: string, rawPrimaryTopic: string, rawSubtopics: readonly string[], rawSecondaryTopics: readonly string[]): { primaryTopic: string; subtopics: string[]; secondaryTopics: string[] } | null {
  return applyIbChemistryLabels(BANKS, slug, id, rawPrimaryTopic, rawSubtopics, rawSecondaryTopics);
}

/**
 * Topics for a whole-paper archive row. The committed archives snapshot the sealed labels, so the reviewed rows keep
 * their pre-review first topic there; the page and the self-marking report read these instead. Same order as the
 * archive builder: primary first, then secondaries. Rows without a reviewed entry keep the archive's own topics.
 */
export function reviewedArchiveTopics(slug: string, id: string, archiveTopics: readonly string[]): readonly string[] {
  const entry = BANKS[slug]?.[id];
  return entry ? [...new Set([entry.primaryTopic, ...entry.secondaryTopics])].filter(Boolean) : archiveTopics;
}

#!/usr/bin/env tsx
/**
 * A bank needs at least one published guide linking to it before it is switched on: its bank page lists guides, and the
 * board's guides promise one per bank. Run by scripts/check-bank-activation.mjs for the banks it checks (the un-hold
 * step), with the release gate set as production will have it, because the guides publish with the gate.
 *
 *   npx tsx scripts/check-bank-guides.mts cbse-12-economics cbse-12-accountancy
 */
// The release gate production has, plus the dev held-bank preview: a held bank is shown, so a guide that waits for its bank
// (a CBSE guide stays a draft until every bank it links to is displayed) counts, as it will once the bank is switched on.
process.env.PASTPAPERPREP_ENABLE_IGCSE_RELEASE_BANKS = "true";
process.env.PASTPAPERPREP_IGCSE_RELEASE_ASSETS_VERIFIED = "true";
(process.env as Record<string, string>).NODE_ENV = "development";
process.env.PASTPAPERPREP_PREVIEW_PENDING_BANKS = "true";

export async function banksWithoutGuide(banks: readonly string[]): Promise<string[]> {
  const { articlesForBank } = await import("../src/lib/article-links");
  return banks.filter((bank) => articlesForBank(bank as Parameters<typeof articlesForBank>[0]).length === 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const missing = await banksWithoutGuide(process.argv.slice(2));
  if (missing.length) {
    console.error(missing.map((bank) => `${bank}: no published guide links to this bank. Write one (src/lib/article-clusters) before switching it on.`).join("\n"));
    process.exitCode = 1;
  } else console.log(`Guides OK: ${process.argv.slice(2).join(", ") || "no bank"}.`);
}

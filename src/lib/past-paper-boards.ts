import 'server-only';
import { BANK_CATALOG, type CatalogBank } from './catalog';
import { qualificationOfBank, type PastPaperQualification } from './past-paper-catalog';
import { getWholePaperSummaries } from './whole-paper-archive';
import type { WholePaperSummary } from './whole-paper-types';

/** Banks with whole papers in the archive, whether or not the archive gate is open (hubBanks applies the gate). */
export function archiveBanks(): { bank: CatalogBank; papers: WholePaperSummary[] }[] {
  return BANK_CATALOG.map(bank => ({ bank, papers: getWholePaperSummaries(bank.slug) })).filter(entry => entry.papers.length > 0);
}

/**
 * Boards with a /past-papers/<board> hub: those with at least one bank in the archive, the same banks hubBanks lists
 * (CBSE has none yet, so /past-papers/cbse is a 404). The header's "Full past papers" link opens the remembered board
 * only when it is one of these, behind the same gate that shows the link (pastPaperLinksEnabled).
 */
export function pastPaperHubBoards(): PastPaperQualification[] {
  return [...new Set(archiveBanks().map(({ bank }) => qualificationOfBank(bank.slug)))];
}

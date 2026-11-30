// CBSE banks have no "Paper N" landing pages (src/lib/search-landing.ts): each subject is one theory paper, which is the
// bank page itself, and Class 10 Maths' papers 1 and 2 are its Standard and Basic levels, which are the bank's level
// tabs. Their URLs redirect permanently there (next.config.ts), and the sitemap never lists them.
// Plain .mjs so next.config.ts and the app share it.

/** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} bank -> paper slug -> destination */
export const CBSE_PAPER_PAGE_REDIRECTS = Object.freeze({
  "cbse-10-maths": { "paper-1": "/banks/cbse-10-maths?route=standard", "paper-2": "/banks/cbse-10-maths?route=basic" },
  "cbse-10-science": { "paper-1": "/banks/cbse-10-science" },
  "cbse-12-physics": { "paper-1": "/banks/cbse-12-physics" },
  "cbse-12-chemistry": { "paper-1": "/banks/cbse-12-chemistry" },
  "cbse-12-maths": { "paper-1": "/banks/cbse-12-maths" },
  "cbse-12-biology": { "paper-1": "/banks/cbse-12-biology" },
  "cbse-12-economics": { "paper-1": "/banks/cbse-12-economics" },
  "cbse-12-accountancy": { "paper-1": "/banks/cbse-12-accountancy?route=afs", "paper-2": "/banks/cbse-12-accountancy?route=ca" },
});

/**
 * Redirect rules for next.config.ts: permanent, one per CBSE paper page, only for banks whose page is built
 * (`isAvailable`: the catalog's display predicate), so a held bank never gets a permanent redirect to a 404.
 * @param {(bank: string) => boolean} [isAvailable]
 */
export function cbsePaperPageRedirects(isAvailable = () => true) {
  return Object.entries(CBSE_PAPER_PAGE_REDIRECTS).filter(([bank]) => isAvailable(bank)).flatMap(([bank, papers]) =>
    Object.entries(papers).map(([paper, destination]) => ({ source: `/banks/${bank}/papers/${paper}`, destination, permanent: true })));
}

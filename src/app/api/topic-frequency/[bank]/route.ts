import { NextResponse } from "next/server";
import { getCatalogBank, getCatalogBanksForDisplay } from "@/lib/catalog";
import { loadTopicFrequency } from "@/lib/topic-frequency-data";

type RouteContext = { params: Promise<{ bank: string }> };

export const runtime = "nodejs";

/**
 * Built once per deploy for every displayed bank: which papers the bank's "how often it comes up" line counts.
 * Only question ids grouped by paper, no content. The bank fetches it when a student picks one topic, so it never
 * adds to the page. Any other slug is a plain 404 without running anything.
 */
export const dynamicParams = false;

export async function generateStaticParams(): Promise<Array<{ bank: string }>> {
  return getCatalogBanksForDisplay().map((bank) => ({ bank: bank.slug }));
}

export async function GET(_request: Request, context: RouteContext) {
  const bank = getCatalogBank((await context.params).bank);
  if (!bank) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const { data } = await loadTopicFrequency(bank.slug);
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=31536000, stale-while-revalidate=86400" } });
  } catch {
    return NextResponse.json({ papers: [] });
  }
}

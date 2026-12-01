import type { Metadata } from "next";
import { ArticlesIndex } from "@/components/Articles";
import { JsonLd } from "@/components/JsonLd";
import { ARTICLES } from "@/lib/articles";
import { socialPreview } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Past Paper Guides and Bank Comparisons",
  description: "IGCSE, A Level, IB and CBSE guides to Mathematics, Biology, Chemistry, Physics and Economics past papers by topic, mark schemes and question banks.",
  alternates: { canonical: "/articles" },
  openGraph: {
    title: "Past Paper Guides and Bank Comparisons | PastPaperPrep",
    description: "Compare question banks and learn how to use topical IGCSE, A Level, IB and CBSE past-paper practice effectively.",
    url: "/articles",
    type: "website",
    ...socialPreview(),
  },
};

const SITE_URL = "https://pastpaperprep.com";

export default function ArticlesPage() {
  return <>
    <JsonLd data={{
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Past paper practice guides",
      url: `${SITE_URL}/articles`,
      ...(ARTICLES.length ? { dateModified: ARTICLES.map(({ updatedAt }) => updatedAt).sort().at(-1) } : {}),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: ARTICLES.length,
        itemListElement: ARTICLES.map((article, index) => ({ "@type": "ListItem", position: index + 1, name: article.title, url: `${SITE_URL}/articles/${article.slug}` })),
      },
    }} />
    <ArticlesIndex />
  </>;
}

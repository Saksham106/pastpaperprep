import type { Metadata } from "next";
import { ReadingProgress } from "@/components/ReadingProgress";
import { pageTitle } from "@/lib/past-paper-seo";
import { notFound } from "next/navigation";
import { ArticleContent } from "@/components/Articles";
import { ARTICLES, getArticle } from "@/lib/articles";
import { SOCIAL_IMAGE_URL, socialPreview } from "@/lib/seo";

const SITE_URL = "https://pastpaperprep.com";

export function generateStaticParams() {
  return ARTICLES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};
  const path = `/articles/${article.slug}`;

  return {
    title: pageTitle(article.seoTitle ?? article.title),
    description: article.description,
    alternates: { canonical: path },
    openGraph: {
      title: `${article.title} | PastPaperPrep`,
      description: article.description,
      url: path,
      type: "article",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      authors: ["PastPaperPrep Team"],
      ...socialPreview(),
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.description,
      images: [SOCIAL_IMAGE_URL],
    },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();
  const url = `${SITE_URL}/articles/${article.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: article.title,
        description: article.description,
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        mainEntityOfPage: url,
        image: `${SITE_URL}${SOCIAL_IMAGE_URL}`,
        inLanguage: "en",
        author: { "@type": "Organization", name: "PastPaperPrep Team", url: `${SITE_URL}/about` },
        publisher: { "@type": "Organization", name: "PastPaperPrep", url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.svg` } },
      },
      {
        "@type": "FAQPage",
        mainEntity: article.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Articles", item: `${SITE_URL}/articles` },
          { "@type": "ListItem", position: 3, name: article.title, item: url },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <ReadingProgress />
      <ArticleContent article={article} />
    </>
  );
}

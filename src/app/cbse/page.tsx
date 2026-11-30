import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QualificationHub } from "@/components/SearchLanding";
import { getCatalogBanksForDisplay } from "@/lib/catalog";
import { socialPreview } from "@/lib/seo";

// CBSE students search for "previous year questions" (PYQs) "chapter-wise", so the hub uses their words.
const hasCbse = () => getCatalogBanksForDisplay().some((bank) => bank.qualification === "CBSE");

// No CBSE title or canonical while the hub is a 404.
export const generateMetadata = (): Metadata => !hasCbse() ? {} : ({
  title: "CBSE Previous Year Questions Chapter-wise: Class 10 & 12",
  // Names Accountancy and Economics only once those (wave 2) banks are shown.
  description: getCatalogBanksForDisplay().some((bank) => bank.slug === "cbse-12-accountancy")
    ? "CBSE Class 10 and 12 previous year questions (PYQ) chapter-wise, 2023–2026, with the marking scheme: Maths, sciences, Accounts and Economics."
    : "CBSE Class 10 and 12 previous year questions (PYQ) chapter-wise: real 2023–2026 board questions with the marking scheme, in Maths and the sciences.",
  alternates: { canonical: "/cbse" },
  openGraph: {
    title: "CBSE Previous Year Questions Chapter-wise | PastPaperPrep",
    description: "CBSE Class 10 and 12 previous year questions (PYQ) chapter-wise, with the marking scheme for each.",
    url: "/cbse",
    type: "website",
    ...socialPreview("CBSE"),
  },
});

export default function CbsePage() {
  // Hidden (404, so never indexed) until a CBSE bank is displayed.
  if (!hasCbse()) notFound();
  return (
    <QualificationHub
      qualification="CBSE"
      title="CBSE previous year questions by chapter"
      intro="Real CBSE Class 10 and Class 12 board questions sorted by chapter, with the marking scheme for each."
    />
  );
}

import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/lib/seo";

// The signed-in subject picker. Guests reach the same picker at /dashboard, which is the public entry; this page stays
// out of search so the two never compete.
export const metadata: Metadata = { title: "Topic practice", robots: PRIVATE_ROBOTS };

export default function PracticeLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}

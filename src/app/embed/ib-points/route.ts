import { ibPointsEmbedHtml } from "@/lib/grade-calculator/embed-html";

// Built once at deploy; framed on other sites, so it carries no site chrome, cookies or analytics.
export const dynamic = "force-static";

export function GET() {
  return new Response(ibPointsEmbedHtml(), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, follow",
      "Content-Security-Policy": "frame-ancestors *",
    },
  });
}

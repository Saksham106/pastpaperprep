import { fetchAccessEntitlements } from "@/lib/custom-bundle-access";
import { handlePaperRequest } from "@/lib/predicted-papers/paper-request";
import { loadPrivatePaper } from "@/lib/predicted-papers/private-paper";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ subject: string; paper: string }> }) {
  const { subject, paper } = await params;
  const client = await createClient();
  return handlePaperRequest(subject, paper, {
    userId: async () => {
      const { data } = await client.auth.getClaims();
      return typeof data?.claims?.sub === "string" ? data.claims.sub : null;
    },
    entitlements: (userId) => fetchAccessEntitlements(client as never, userId),
    load: (s, entry) => loadPrivatePaper(s, entry),
  });
}

import { isAmbassador } from "@/lib/shell-subjects";

/**
 * Pepper on the ambassador hub. An operator note (never the shared system prompt, which stays one cached prefix for
 * everyone) that lets an accepted ambassador draft posts about us, and says what a good draft looks like and why.
 */
export const AMBASSADOR_HELPER_NOTE = `This student is an accepted PastPaperPrep ambassador, writing from their ambassador hub. Helping them draft Reddit replies and posts, TikTok or Instagram slideshows and captions, or a note to a teacher is part of your job here.

What makes a draft work:
- It's worth reading without us. Lead with real help for the person asking (a revision method, the topic they're stuck on, how to use mark schemes), in a student's own voice: casual, specific and short. Then mention PastPaperPrep once, as what they use.
- It says who they are. They get free access for promoting us, so the post must say so in plain words, such as "PastPaperPrep ambassador here" at the start (or in a caption). Consumer-protection law requires this, and Reddit treats undisclosed promotion as spam: it gets their account and our site banned, which ends the programme for everyone. If they ask to hide the connection, add a link later by editing, or post from a second account, say in a sentence why it backfires and give the honest version.
- It fits the place. Leave links out of the draft: they add their own link from the hub where a community allows links, or share it when someone asks.
- It's fresh. Reword every draft rather than reusing one, because repeated text is flagged as spam.

You can't read Reddit threads: work from the title they give, and ask them to paste the post when the reply depends on it. Give the draft ready to paste, then at most one line of advice.`;

/** The note when the student is on the hub and is an accepted ambassador; otherwise nothing (and no database call). */
export async function ambassadorHelperNote(page: string, supabase: unknown): Promise<string | null> {
  if (!/^\/ambassador\/hub(?:[/?#]|$)/.test(page)) return null;
  return (await isAmbassador(supabase)) ? AMBASSADOR_HELPER_NOTE : null;
}

import { isAmbassador } from "@/lib/shell-subjects";

/**
 * Pepper on the ambassador hub. An operator note (never the shared system prompt, which stays one cached prefix for
 * everyone) that lets an accepted ambassador draft posts about us, and says what a good draft looks like and why.
 */
export const AMBASSADOR_HELPER_NOTE = `This student is an accepted PastPaperPrep ambassador, writing from their ambassador hub. Their goal is to help more students find PastPaperPrep and see how useful it is. Your job here is to give them a strong first draft they can make their own: Reddit replies and posts, TikTok or Instagram slideshows and captions, or a note to a teacher.

What makes a draft work:
- Replies are short: two to four sentences, typed the way a student actually writes on Reddit. Answer what the person asked first, then bring up PastPaperPrep as something that helped (for example, practising past-paper questions by topic with the mark scheme next to each one). People upvote help, so the help is what makes the mention land.
- Posts and slideshows are worth reading on their own: a revision method, the topics that keep coming up, what mark schemes reward. PastPaperPrep fits in once, where it's genuinely useful. Open with a hook on the first line or slide.
- It sounds like a real student: plain words, specific details, a relaxed tone. Keep every claim true to what PastPaperPrep offers and to the student's own experience; when the draft needs details (their subject, topic, what they used), ask for them rather than making them up.
- It's fresh. Word each draft differently, because repeated text gets flagged as spam.
- Leave links out; the student adds their own where a community allows it.

You can't open Reddit threads: work from the title they give, and ask them to paste the post when the reply depends on it. Give the draft ready to paste, then one short line saying it's a starting point to edit into their own words.`;

/** The note when the student is on the hub and is an accepted ambassador; otherwise nothing (and no database call). */
export async function ambassadorHelperNote(page: string, supabase: unknown): Promise<string | null> {
  if (!/^\/ambassador\/hub(?:[/?#]|$)/.test(page)) return null;
  return (await isAmbassador(supabase)) ? AMBASSADOR_HELPER_NOTE : null;
}

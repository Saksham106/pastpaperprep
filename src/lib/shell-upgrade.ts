import { HELPER_PACKS } from "@/lib/helper/credits";
import type { ShellOffer, ShellState } from "@/lib/shell-subjects";
import { UPGRADE_PRICE_MONTH } from "@/lib/upgrade-copy";

/**
 * The one quiet upgrade spot in the signed-in app (sidebar foot, phone Me sheet, the dashboard's last line). Every
 * offer leads somewhere the student can act: the server picks it from what their plan can actually buy (see
 * `shellStateFor`). Free: upgrade. A subscription without every bank: add a subject in the plan editor. An exam pass
 * without every bank: add to the pass on /pricing. A grant (or a pass that can't change now): email us. Every bank
 * already: Pepper credit packs.
 */
export type ShellUpgrade = {
  item: ShellOffer;
  title: string;
  detail: string;
  href: string;
  /** The dashboard's sentence and link text. */
  line: string;
  action: string;
};

export const SUPPORT_EMAIL = "hello@pastpaperprep.com";
const PACK_FROM = `$${(Math.min(...HELPER_PACKS.map((pack) => pack.amountCents)) / 100).toFixed(2)}`;

export function shellUpgrade(state: ShellState | null, from: "sidebar" | "dashboard" = "sidebar"): ShellUpgrade | null {
  switch (state?.offer) {
    case "upgrade":
      return { item: "upgrade", title: "Upgrade", detail: "Every year and mark scheme", href: `/pricing?from=${from}`, line: `Unlock every year, every mark scheme and PDF downloads. From ${UPGRADE_PRICE_MONTH}.`, action: "Upgrade" };
    case "add_subject":
      return { item: "add_subject", title: "Add a subject", detail: "Or get All Access", href: `/pricing?from=${from}`, line: "Revising another subject? Add it to your plan, or get every subject with All Access.", action: "Add a subject" };
    case "add_to_pass":
      return { item: "add_to_pass", title: "Add a subject", detail: "Add it to your pass", href: `/pricing?from=${from}#add-to-pass`, line: "Revising another subject? Add it to your pass for the months left.", action: "Add a subject" };
    case "ask_subject":
      return { item: "ask_subject", title: "Add a subject", detail: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Add a subject")}`, line: `Revising another subject? Email ${SUPPORT_EMAIL} to add it.`, action: "Email us" };
    case "pepper_credits":
      return { item: "pepper_credits", title: "Pepper credits", detail: `Packs from ${PACK_FROM}`, href: "/account#pepper-credits", line: `Asking Pepper a lot before exams? Credit packs from ${PACK_FROM}, used after your weekly credits.`, action: "Get credits" };
    default:
      return null;
  }
}

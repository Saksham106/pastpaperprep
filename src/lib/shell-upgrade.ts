import type { ShellState } from "@/lib/shell-subjects";

/**
 * The one quiet upgrade spot in the signed-in app (sidebar foot, phone Me sheet, the dashboard's last line).
 * Free: unlock every year. On a plan without every bank: add a subject, or All Access. All Access: nothing.
 * Both go to /pricing, which shows a subscriber their current plan and its editor.
 */
export type ShellUpgrade = { item: "upgrade" | "add_subject"; title: string; detail: string; href: string };

export function shellUpgrade(state: ShellState | null): ShellUpgrade | null {
  if (!state) return null;
  if (state.plan === "free") return { item: "upgrade", title: "Upgrade", detail: "Every year and mark scheme", href: "/pricing?from=sidebar" };
  if (!state.allAccess) return { item: "add_subject", title: "Add a subject", detail: "Or get All Access", href: "/pricing?from=sidebar" };
  return null;
}

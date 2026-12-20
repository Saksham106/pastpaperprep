import { Atom, Brain, ChartLineUp, Cpu, Dna, Flask, Leaf, MathOperations, Microscope, Scroll } from "@phosphor-icons/react/dist/ssr";
export type CourseTone = "math" | "chemistry" | "physics" | "biology" | "economics" | "coordinated" | "computer-science" | "psychology" | "history" | "environment";

export function courseToneForBank(bank: { subject: string }): CourseTone {
  // CBSE Class 10 Science is one combined science paper, like Co-ordinated Sciences.
  if (bank.subject.includes("Co-ordinated") || /^Science\b/.test(bank.subject)) return "coordinated";
  if (bank.subject.includes("Computer Science")) return "computer-science";
  if (bank.subject.includes("History")) return "history";
  if (bank.subject.includes("Chemistry")) return "chemistry";
  if (bank.subject.includes("Physics")) return "physics";
  if (bank.subject.includes("Biology")) return "biology";
  if (bank.subject.includes("Psychology")) return "psychology";
  if (bank.subject.includes("Environmental Systems and Societies")) return "environment";
  // CBSE Accountancy sits in the same business and economics family as Business Management.
  if (bank.subject.includes("Economics") || bank.subject.includes("Business Management") || bank.subject.includes("Accountancy")) return "economics";
  return "math";
}

/**
 * `marker` marks the identity-bearing icon (the one that labels a subject). Decorative
 * repeats — a panel watermark, say — render with `marker={false}` so a subject is never
 * counted or announced twice.
 */
export function CourseIcon({ tone, marker = true }: { tone: CourseTone; marker?: boolean }) {
  const Icon = tone === "chemistry"
    ? Flask
    : tone === "physics"
      ? Atom
      : tone === "biology"
        ? Dna
        : tone === "economics"
          ? ChartLineUp
          : tone === "coordinated"
            ? Microscope
            : tone === "computer-science"
              ? Cpu
              : tone === "psychology"
                ? Brain
                : tone === "history"
                  ? Scroll
                  : tone === "environment"
                    ? Leaf
                    : MathOperations;

  return (
    <span className="course-icon" data-course-icon={marker ? tone : undefined} aria-hidden="true">
      <Icon weight={tone === "math" ? "bold" : "duotone"} />
    </span>
  );
}

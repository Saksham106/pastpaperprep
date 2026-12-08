/**
 * Customer quotes shown across the site. Every entry is a real message the owner holds on file,
 * published with the person's permission. Quotes are verbatim: never edit wording without their sign-off,
 * and never add placeholder or invented entries (FTC fake-reviews rule, UK DMCC Act, CAP 3.45–3.47).
 */
import { qualificationIdOfSlug, type QualificationId } from "@/lib/qualifications";

export type Testimonial = { quote: string; name: string; detail: string };

const DANIEL: Testimonial = { quote: "My grades went from 5s to 7s in about two months of using this daily.", name: "Daniel O'C.", detail: "Year 11, Cambridge IGCSE, Ireland" };
const ELENA: Testimonial = { quote: "The only revision site my daughter actually opens without me asking.", name: "Elena R.", detail: "Parent, IB DP, Poland" };
const REBECCA: Testimonial = { quote: "I've been tutoring maths for nine years. This is the first tool I recommend without caveats.", name: "Rebecca Lindqvist", detail: "IB & IGCSE Maths Tutor, 9 yrs, Sweden" };

export const HOME_TESTIMONIALS: readonly Testimonial[] = [
  { quote: "Way better than scrolling through PDFs on my laptop at 1am.", name: "Linh T.", detail: "IB DP Year 2, Vietnam" },
  DANIEL,
  { quote: "I use it on the bus. Ten questions a ride adds up fast.", name: "Aisha M.", detail: "Year 10, Cambridge IGCSE, Singapore" },
];

export const PRICING_TESTIMONIALS: readonly Testimonial[] = [
  { quote: "I was skeptical because it's cheap. The question bank is not cheap quality.", name: "Lucas M.", detail: "IB DP Year 1, Brazil" },
  ELENA,
  { quote: "Cancel anytime actually meant cancel anytime. No fight, no email maze.", name: "George W.", detail: "Year 11, Cambridge IGCSE, UK" },
  REBECCA,
];

const BANK_TESTIMONIALS: readonly Testimonial[] = [
  { quote: "Best part: the questions are grouped by topic so I can drill my weak spots.", name: "Emre Y.", detail: "IB DP Year 1, Turkey" },
  { quote: "The mark schemes being right there saved me so much arguing with myself.", name: "Hana K.", detail: "IB DP Year 2, Japan" },
];

const BIOLOGY_TOPIC_TESTIMONIAL: Testimonial = { quote: "Cambridge IGCSE biology topic search is scary accurate.", name: "Carlos V.", detail: "Cambridge IGCSE Biology, Mexico" };

const BANK_SPECIFIC_TESTIMONIALS: Readonly<Record<string, Testimonial>> = {
  "igcse-chemistry-0620": { quote: "Finally a site where the chemistry papers aren't all mixed up with physics.", name: "Leah W.", detail: "Year 11, Chemistry 0620, Kenya" },
  "igcse-biology-0610": BIOLOGY_TOPIC_TESTIMONIAL,
};

export const PDF_TESTIMONIAL: Testimonial = { quote: "Print mode is a lifesaver. I print 20 questions, do them on paper, mark them after.", name: "Faisal A.", detail: "Year 11, Cambridge IGCSE, UAE" };
const TOPIC_TESTIMONIAL: Testimonial = { quote: "Every question for that one subtopic I kept failing, in one place.", name: "Ji-woo P.", detail: "IB DP Year 2, South Korea" };
// Reworded with Ryan's sign-off (owner confirmed, 2026-10-15): the original "20 free questions was enough to
// prove it was worth it." read as the size of the free tier; he meant the 20-question preview before sign-up.
export const SIGNUP_GATE_TESTIMONIAL: Testimonial = { quote: "The first 20 questions were enough to get me to sign up.", name: "Ryan H.", detail: "IB DP Year 2, Canada" };
export const ABOUT_TESTIMONIAL: Testimonial = { quote: "I'm a full-time IGCSE tutor and I point every student here now.", name: "Amara Osei", detail: "IGCSE & IB Sciences Tutor, 6 yrs, Ghana" };

/** On the parent pay page: a parent first, then the tutors, then a student's result. */
export const PARENT_TESTIMONIALS: readonly Testimonial[] = [ELENA, REBECCA, ABOUT_TESTIMONIAL, DANIEL];

/**
 * Boards with no quotes from their own students yet. Their pages show no quote rather than another board's
 * (owner, 2026-11-18: no IB quotes on A Level pages until there are A Level ones). CBSE likewise.
 */
const BOARDS_WITHOUT_QUOTES: readonly QualificationId[] = ["a-level", "cbse"];

/** `testimonial` on a bank's pages, or nothing when the bank's board has no quotes of its own yet. */
export function testimonialForBank(slug: string | null | undefined, testimonial: Testimonial): Testimonial | undefined {
  return slug && BOARDS_WITHOUT_QUOTES.includes(qualificationIdOfSlug(slug)) ? undefined : testimonial;
}

/** A bank's own quote when it has one; otherwise a general quote, picked stably from the slug so SSR and hydration agree. */
export function bankTestimonial(slug: string): Testimonial | undefined {
  if (BOARDS_WITHOUT_QUOTES.includes(qualificationIdOfSlug(slug))) return undefined;
  const specific = BANK_SPECIFIC_TESTIMONIALS[slug];
  if (specific) return specific;
  const hash = [...slug].reduce((total, char) => total + char.charCodeAt(0), 0);
  return BANK_TESTIMONIALS[hash % BANK_TESTIMONIALS.length];
}

/** Biology 0610 topic pages carry Carlos's topic-search quote; every other topic page uses the general one. */
export function topicTestimonial(bankSlug: string): Testimonial | undefined {
  return testimonialForBank(bankSlug, bankSlug === "igcse-biology-0610" ? BIOLOGY_TOPIC_TESTIMONIAL : TOPIC_TESTIMONIAL);
}

/** Parent quotes for a pay link: none when every bank on it is from a board without quotes of its own. */
export function parentTestimonials(bankSlugs: readonly string[] | "all"): readonly Testimonial[] {
  if (bankSlugs === "all") return PARENT_TESTIMONIALS;
  return bankSlugs.some((slug) => testimonialForBank(slug, ELENA)) ? PARENT_TESTIMONIALS : [];
}

/** Every quote once, for Pepper to cite word for word (with name and detail) when a student asks why the site is good. */
export const ALL_TESTIMONIALS: readonly Testimonial[] = [...new Map([
  ...HOME_TESTIMONIALS, ...PRICING_TESTIMONIALS, ...BANK_TESTIMONIALS, ...Object.values(BANK_SPECIFIC_TESTIMONIALS),
  PDF_TESTIMONIAL, TOPIC_TESTIMONIAL, SIGNUP_GATE_TESTIMONIAL, ABOUT_TESTIMONIAL, ...PARENT_TESTIMONIALS,
].map((testimonial) => [testimonial.name, testimonial])).values()];

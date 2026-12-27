import official from "../data/igcse-physics-0625-official-2026.json" with { type: "json" };

export const PHYSICS_0625_TOPICS = Object.freeze(official.topics.map((topic) => topic.title));
export const PHYSICS_0625_SECTIONS = Object.freeze(official.sections.map((section) => ({
  ...section,
  topic: official.topics.find((topic) => topic.code === section.topicCode)?.title ?? (() => { throw new Error(`0625 missing topic ${section.topicCode}`); })(),
})));
export const PHYSICS_0625_EARLIER_TOPIC = "Earlier syllabus topics";
export const PHYSICS_0625_EARLIER = "Earlier syllabus content";
export const PHYSICS_0625_PRACTICAL_TOPIC = "Experimental skills and investigations";
export const PHYSICS_0625_REVIEW_TOPIC = "Questions needing section review";
export const PHYSICS_0625_REVIEW = "Current syllabus section not yet mapped";
const byCode = new Map(PHYSICS_0625_SECTIONS.map((section) => [section.code, section]));

/** @param {string[]} refs */
export function display0625Sections(refs) {
  const current = [...new Set((refs ?? []).filter((ref) => ref.startsWith("current_2026:")).map((ref) => {
    const section = byCode.get(ref.slice("current_2026:".length));
    if (!section) throw new Error(`0625 unknown current section ref ${ref}`);
    return section.title;
  }))];
  return [...current, ...((refs ?? []).includes("earlier:content") ? [PHYSICS_0625_EARLIER] : []), ...((refs ?? []).includes("unresolved:current") ? [PHYSICS_0625_REVIEW] : [])];
}

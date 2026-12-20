// Light visibility check for site chrome. Reads each course.json only, so the layout never bundles lesson content.
// Keep this list in step with registry.ts (a test checks it).
import ibBiologyJson from "@/content/notes/ib-biology/course.json";
import ibBusinessManagementJson from "@/content/notes/ib-business-management/course.json";
import ibChemistryJson from "@/content/notes/ib-chemistry/course.json";
import ibComputerScienceJson from "@/content/notes/ib-computer-science/course.json";
import ibEconomicsJson from "@/content/notes/ib-economics/course.json";
import ibEssJson from "@/content/notes/ib-ess/course.json";
import ibHistoryJson from "@/content/notes/ib-history/course.json";
import ibMathAaJson from "@/content/notes/ib-math-aa/course.json";
import ibMathAiJson from "@/content/notes/ib-math-ai/course.json";
import ibPhysicsJson from "@/content/notes/ib-physics/course.json";
import ibPsychologyJson from "@/content/notes/ib-psychology/course.json";
import igcseChemistry0620Json from "@/content/notes/igcse-chemistry-0620/course.json";
import igcseCoordinatedSciences0654Json from "@/content/notes/igcse-coordinated-sciences-0654/course.json";
import igcseBiology0610Json from "@/content/notes/igcse-biology-0610/course.json";
import igcseAdditionalMaths0606Json from "@/content/notes/igcse-additional-maths-0606/course.json";
import igcseComputerScience0478Json from "@/content/notes/igcse-computer-science-0478/course.json";
import igcseEconomics0455Json from "@/content/notes/igcse-economics-0455/course.json";
import igcseMaths0580Json from "@/content/notes/igcse-maths-0580/course.json";
import igcsePhysics0625Json from "@/content/notes/igcse-physics-0625/course.json";

/** Every course's slug and publish flag (the JSON objects themselves, so tests can flip `published`). */
export const COURSE_FLAGS: readonly { slug: string; published: boolean }[] = [ibMathAaJson, igcseMaths0580Json, ibChemistryJson, ibPhysicsJson, ibMathAiJson, igcsePhysics0625Json, ibBiologyJson, ibEconomicsJson, ibComputerScienceJson, igcseChemistry0620Json, igcseBiology0610Json, ibBusinessManagementJson, igcseAdditionalMaths0606Json, igcseCoordinatedSciences0654Json, igcseComputerScience0478Json, igcseEconomics0455Json, ibPsychologyJson, ibEssJson, ibHistoryJson];

/** The IB Maths AA notes, linked from the footer and the IB hub. */
export const NOTES_INDEX_HREF = `/revision-notes/${ibMathAaJson.slug}`;

/** The IGCSE Maths 0580 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_MATHS_NOTES_HREF = `/revision-notes/${igcseMaths0580Json.slug}`;

/** The IB Chemistry notes, linked from the footer and the IB hub. */
export const IB_CHEMISTRY_NOTES_HREF = `/revision-notes/${ibChemistryJson.slug}`;

/** The IB Physics notes, linked from the footer and the IB hub. */
export const IB_PHYSICS_NOTES_HREF = `/revision-notes/${ibPhysicsJson.slug}`;

/** The IB Maths AI notes, linked from the footer and the IB hub. */
export const IB_MATHS_AI_NOTES_HREF = `/revision-notes/${ibMathAiJson.slug}`;

/** The IB Biology notes, linked from the footer and the IB hub. */
export const IB_BIOLOGY_NOTES_HREF = `/revision-notes/${ibBiologyJson.slug}`;

/** The IB Economics notes, linked from the footer and the IB hub. */
export const IB_ECONOMICS_NOTES_HREF = `/revision-notes/${ibEconomicsJson.slug}`;

/** The IB Computer Science notes, linked from the footer and the IB hub. */
export const IB_COMPUTER_SCIENCE_NOTES_HREF = `/revision-notes/${ibComputerScienceJson.slug}`;

/** The IB Business Management notes, linked from the footer and the IB hub. */
export const IB_BUSINESS_MANAGEMENT_NOTES_HREF = `/revision-notes/${ibBusinessManagementJson.slug}`;

/** The IB Psychology notes, linked from the footer and the IB hub. */
export const IB_PSYCHOLOGY_NOTES_HREF = `/revision-notes/${ibPsychologyJson.slug}`;

/** The IB History notes, linked from the footer and the IB hub. */
export const IB_HISTORY_NOTES_HREF = `/revision-notes/${ibHistoryJson.slug}`;

/** The IGCSE Physics 0625 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_PHYSICS_NOTES_HREF = `/revision-notes/${igcsePhysics0625Json.slug}`;

/** The IGCSE Chemistry 0620 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_CHEMISTRY_NOTES_HREF = `/revision-notes/${igcseChemistry0620Json.slug}`;
/** The IGCSE Biology 0610 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_BIOLOGY_NOTES_HREF = `/revision-notes/${igcseBiology0610Json.slug}`;
/** The IGCSE Additional Maths 0606 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_ADDITIONAL_MATHS_NOTES_HREF = `/revision-notes/${igcseAdditionalMaths0606Json.slug}`;
/** The IGCSE Co-ordinated Sciences 0654 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_COORDINATED_SCIENCES_NOTES_HREF = `/revision-notes/${igcseCoordinatedSciences0654Json.slug}`;
/** The IGCSE Computer Science 0478 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_COMPUTER_SCIENCE_NOTES_HREF = `/revision-notes/${igcseComputerScience0478Json.slug}`;

/** The IGCSE Economics 0455 notes, linked from the footer and the Cambridge IGCSE hub. */
export const IGCSE_ECONOMICS_NOTES_HREF = `/revision-notes/${igcseEconomics0455Json.slug}`;

/** The IB Environmental Systems and Societies notes, linked from the footer and the IB hub. */
export const IB_ESS_NOTES_HREF = `/revision-notes/${ibEssJson.slug}`;

/** The notes home: every subject, with notes that are out linked and the rest marked coming soon. */
export const NOTES_HOME_HREF = "/revision-notes";

/** The one visibility rule: published, or previewed with NOTES_PREVIEW=1. */
export const isVisibleWhen = (published: boolean): boolean => published || process.env.NOTES_PREVIEW === "1";

/** True once that course is visible. Same rule as `isCourseVisible`. */
export const courseNotesVisible = (slug: string): boolean => COURSE_FLAGS.some((course) => course.slug === slug && isVisibleWhen(course.published));

/** True once the AA course is visible (the footer and IB hub link to it). */
export const aaNotesVisible = (): boolean => courseNotesVisible(ibMathAaJson.slug);

/** True once the 0580 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseMathsNotesVisible = (): boolean => courseNotesVisible(igcseMaths0580Json.slug);

/** True once the IB Chemistry course is visible (the footer and IB hub link to it). */
export const ibChemistryNotesVisible = (): boolean => courseNotesVisible(ibChemistryJson.slug);

/** True once the IB Physics course is visible (the footer and IB hub link to it). */
export const ibPhysicsNotesVisible = (): boolean => courseNotesVisible(ibPhysicsJson.slug);

/** True once the IB Maths AI course is visible (the footer and IB hub link to it). */
export const ibMathsAiNotesVisible = (): boolean => courseNotesVisible(ibMathAiJson.slug);

/** True once the IB Biology course is visible (the footer and IB hub link to it). */
export const ibBiologyNotesVisible = (): boolean => courseNotesVisible(ibBiologyJson.slug);

/** True once the IB Economics course is visible (the footer and IB hub link to it). */
export const ibEconomicsNotesVisible = (): boolean => courseNotesVisible(ibEconomicsJson.slug);

/** True once the IB Computer Science course is visible (the footer and IB hub link to it). */
export const ibComputerScienceNotesVisible = (): boolean => courseNotesVisible(ibComputerScienceJson.slug);

/** True once the IB Business Management course is visible (the footer and IB hub link to it). */
export const ibBusinessManagementNotesVisible = (): boolean => courseNotesVisible(ibBusinessManagementJson.slug);
export const ibHistoryNotesVisible = (): boolean => courseNotesVisible(ibHistoryJson.slug);

/** True once the IB Psychology course is visible (the footer and IB hub link to it). */
export const ibPsychologyNotesVisible = (): boolean => courseNotesVisible(ibPsychologyJson.slug);

/** True once the IGCSE Physics 0625 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcsePhysicsNotesVisible = (): boolean => courseNotesVisible(igcsePhysics0625Json.slug);

/** True once the IGCSE Chemistry 0620 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseChemistryNotesVisible = (): boolean => courseNotesVisible(igcseChemistry0620Json.slug);
/** True once the IGCSE Biology 0610 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseBiologyNotesVisible = (): boolean => courseNotesVisible(igcseBiology0610Json.slug);
/** True once the IGCSE Additional Maths 0606 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseAdditionalMathsNotesVisible = (): boolean => courseNotesVisible(igcseAdditionalMaths0606Json.slug);
/** True once the IGCSE Co-ordinated Sciences 0654 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseCoordinatedSciencesNotesVisible = (): boolean => courseNotesVisible(igcseCoordinatedSciences0654Json.slug);
/** True once the IGCSE Computer Science 0478 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseComputerScienceNotesVisible = (): boolean => courseNotesVisible(igcseComputerScience0478Json.slug);

/** True once the IGCSE Economics 0455 course is visible (the footer and Cambridge IGCSE hub link to it). */
export const igcseEconomicsNotesVisible = (): boolean => courseNotesVisible(igcseEconomics0455Json.slug);

/** True once the IB ESS course is visible (the footer and IB hub link to it). */
export const ibEssNotesVisible = (): boolean => courseNotesVisible(ibEssJson.slug);

/** The header's Notes link: shown once any course is visible. */
export const notesNavVisible = (): boolean => COURSE_FLAGS.some((course) => isVisibleWhen(course.published));

const COURSE_BANKS: readonly { slug: string; published: boolean; banks: Record<string, string> }[] = [ibMathAaJson, igcseMaths0580Json, ibChemistryJson, ibPhysicsJson, ibMathAiJson, igcsePhysics0625Json, ibBiologyJson, ibEconomicsJson, ibComputerScienceJson, igcseChemistry0620Json, igcseBiology0610Json, ibBusinessManagementJson, igcseAdditionalMaths0606Json, igcseCoordinatedSciences0654Json, igcseComputerScience0478Json, igcseEconomics0455Json, ibPsychologyJson, ibEssJson, ibHistoryJson];

/** The visible notes course for a bank (`/revision-notes/<course>`), or null. Light: reads course.json only. */
export const notesHrefForBank = (bankSlug: string): string | null => {
  const course = COURSE_BANKS.find((entry) => isVisibleWhen(entry.published) && Object.values(entry.banks).includes(bankSlug));
  return course ? `${NOTES_HOME_HREF}/${course.slug}` : null;
};

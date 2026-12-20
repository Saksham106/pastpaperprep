// Every course's generated content index, imported statically: no runtime fs reads, so Vercel's file tracing
// stays narrow. Adding a course: its content folder, `node scripts/notes/build-content-index.mjs --course <slug>`,
// one import and one entry here, its route tree under src/app/revision-notes/<slug>/, and its course.json in
// visibility.ts.
import * as ibBiology from "@/content/notes/ib-biology";
import * as ibBusinessManagement from "@/content/notes/ib-business-management";
import * as ibPsychology from "@/content/notes/ib-psychology";
import * as ibChemistry from "@/content/notes/ib-chemistry";
import * as ibComputerScience from "@/content/notes/ib-computer-science";
import * as ibEconomics from "@/content/notes/ib-economics";
import * as ibEss from "@/content/notes/ib-ess";
import * as ibHistory from "@/content/notes/ib-history";
import * as ibMathAa from "@/content/notes/ib-math-aa";
import * as ibMathAi from "@/content/notes/ib-math-ai";
import * as ibPhysics from "@/content/notes/ib-physics";
import * as igcseAdditionalMaths0606 from "@/content/notes/igcse-additional-maths-0606";
import * as igcseBiology0610 from "@/content/notes/igcse-biology-0610";
import * as igcseChemistry0620 from "@/content/notes/igcse-chemistry-0620";
import * as igcseCoordinatedSciences0654 from "@/content/notes/igcse-coordinated-sciences-0654";
import * as igcseComputerScience0478 from "@/content/notes/igcse-computer-science-0478";
import * as igcseEconomics0455 from "@/content/notes/igcse-economics-0455";
import * as igcseMaths0580 from "@/content/notes/igcse-maths-0580";
import * as igcsePhysics0625 from "@/content/notes/igcse-physics-0625";

export const COURSE_CONTENT = [ibMathAa, igcseMaths0580, ibChemistry, ibPhysics, ibMathAi, igcsePhysics0625, ibBiology, ibEconomics, ibComputerScience, igcseChemistry0620, igcseBiology0610, ibBusinessManagement, igcseAdditionalMaths0606, igcseCoordinatedSciences0654, igcseComputerScience0478, igcseEconomics0455, ibPsychology, ibEss, ibHistory] as const;

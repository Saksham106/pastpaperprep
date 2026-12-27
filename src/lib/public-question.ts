// The browser's half of question-index.ts, kept apart so bank pages don't download the retired-id map it imports.
import type { BankSlug } from "@/lib/banks";
import { resolveCourseRoute } from "@/lib/course-route";
import type { PublicQuestionMetadata } from "@/lib/question-index";
import type { QuestionRichDetails, UnifiedQuestion } from "@/lib/questions";

function publicQuestionSearchText(question: PublicQuestionMetadata): string {
  return [
    question.primaryTopic,
    ...question.secondaryTopics,
    ...question.skills,
    ...question.subtopics,
    ...(question.granularLabels ?? []),
    ...(question.officialCodeRefs ?? []),
    ...(question.retrievalFacets ?? []),
    question.subject,
    question.option,
    question.zone,
    question.component,
    String(question.year),
    question.session,
    String(question.paper),
    String(question.number),
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
}

export function publicMetadataToQuestion(question: PublicQuestionMetadata, bank: BankSlug): UnifiedQuestion {
  return {
    ...question,
    courseEra: "",
    secondarySubtopics: [],
    syllabusRoute: resolveCourseRoute(bank, question.paper, question.syllabusRoute, question.primaryTopic),
    bankSlug: bank,
    officialCodeRefs: [...(question.officialCodeRefs ?? [])],
    retrievalFacets: [...(question.retrievalFacets ?? [])],
    summary: "",
    accessibleText: "",
    searchText: publicQuestionSearchText(question),
    questionImages: [],
    markschemeImages: [],
    questionAssetPaths: [],
    markschemeAssetPaths: [],
    solution: null,
    sourceQuestionUrl: null,
    sourceMarkSchemeUrl: null,
  };
}

export function mergeQuestionRichDetails(
  question: UnifiedQuestion,
  details: QuestionRichDetails,
): UnifiedQuestion {
  return {
    ...question,
    summary: details.summary,
    accessibleText: details.accessibleText,
    solution: details.solution,
    sourceQuestionUrl: details.sourceQuestionUrl,
    sourceMarkSchemeUrl: details.sourceMarkSchemeUrl,
  };
}

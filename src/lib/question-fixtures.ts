import igcseData from "@/data/raw/igcse.json";
import igcseAdditionalData from "@/data/raw/igcse-additional.json";
import ibHlData from "@/data/raw/ib-hl.json";
import ibSlData from "@/data/raw/ib-sl.json";
import ibAiHlData from "@/data/raw/ib-ai-hl.json";
import ibAiSlData from "@/data/raw/ib-ai-sl.json";
import ibChemistryHlData from "@/data/raw/ib-chemistry-hl.json";
import ibChemistrySlData from "@/data/raw/ib-chemistry-sl.json";
import ibPhysicsHlData from "@/data/raw/ib-physics-hl.json";
import ibPhysicsSlData from "@/data/raw/ib-physics-sl.json";
import ibBiologyHlData from "@/data/raw/ib-biology-hl.json";
import ibBiologySlData from "@/data/raw/ib-biology-sl.json";
import { isCbseBank, isLocalEconomicsBank, type BankSlug } from "@/lib/banks";
import { normalizeBankQuestions, type UnifiedQuestion } from "@/lib/questions";

type RawBank = { questions: Array<Record<string, unknown>> };
type ProductionBankSlug = Exclude<BankSlug, "ib-economics-hl" | "ib-economics-sl" | "igcse-biology-0610" | "igcse-economics-0455" | "igcse-chemistry-0620" | "igcse-physics-0625" | "igcse-coordinated-sciences-0654" | "igcse-computer-science-0478" | "ib-computer-science-hl" | "ib-computer-science-sl" | "ib-business-management-hl" | "ib-business-management-sl" | "ib-psychology-hl" | "ib-psychology-sl" | "ib-history-hl" | "ib-history-sl" | "ib-ess-hl" | "ib-ess-sl" | "a-level-maths-9709" | "a-level-physics-9702" | "a-level-chemistry-9701" | "a-level-biology-9700" | "a-level-economics-9708" | "a-level-computer-science-9618" | "a-level-further-maths-9231" | `cbse-${string}`>;
const rawBanks: Record<ProductionBankSlug, RawBank> = {
  igcse: igcseData as RawBank,
  "igcse-additional": igcseAdditionalData as RawBank,
  "ib-hl": ibHlData as RawBank,
  "ib-sl": ibSlData as RawBank,
  "ib-ai-hl": ibAiHlData as RawBank,
  "ib-ai-sl": ibAiSlData as RawBank,
  "ib-chemistry-hl": ibChemistryHlData as RawBank,
  "ib-chemistry-sl": ibChemistrySlData as RawBank,
  "ib-physics-hl": ibPhysicsHlData as RawBank,
  "ib-physics-sl": ibPhysicsSlData as RawBank,
  "ib-biology-hl": ibBiologyHlData as RawBank,
  "ib-biology-sl": ibBiologySlData as RawBank,
};
const cache = new Map<BankSlug, UnifiedQuestion[]>();

/** Synchronous corpus loader for tests and offline data checks only. */
export function loadBankQuestions(slug: BankSlug): UnifiedQuestion[] {
  if (isLocalEconomicsBank(slug) || slug === "igcse-biology-0610" || slug === "igcse-economics-0455" || slug === "igcse-chemistry-0620" || slug === "igcse-physics-0625" || slug === "igcse-coordinated-sciences-0654" || slug === "igcse-computer-science-0478" || slug === "ib-computer-science-hl" || slug === "ib-computer-science-sl" || slug === "ib-business-management-hl" || slug === "ib-business-management-sl" || slug === "ib-psychology-hl" || slug === "ib-psychology-sl" || slug === "ib-history-hl" || slug === "ib-history-sl" || slug === "ib-ess-hl" || slug === "ib-ess-sl" || slug === "a-level-maths-9709" || slug === "a-level-physics-9702" || slug === "a-level-chemistry-9701" || slug === "a-level-biology-9700" || slug === "a-level-economics-9708" || slug === "a-level-computer-science-9618" || slug === "a-level-further-maths-9231" || isCbseBank(slug)) throw new Error("Private release banks use the async runtime loader");
  const cached = cache.get(slug);
  if (cached) return cached;
  const questions = normalizeBankQuestions(slug, rawBanks[slug].questions);
  cache.set(slug, questions);
  return questions;
}
import type { BankSlug } from "@/lib/catalog";
import currentLabelTags from "@/data/client/current-syllabus-bank-labels.json";

/**
 * Where an earlier-syllabus subtopic went in the current syllabus:
 * - current subtopic names covering the same skills (shown as "Now: …" and offered as a swap),
 * - "removed": content the current syllabus dropped,
 * - "none": spread too thinly to name one current subtopic.
 */
export type EarlierMapping = readonly string[] | "removed" | "none";

export type EarlierSyllabus = {
  /** First exam year of the current syllabus; a subtopic only on papers before it is "earlier". */
  firstCurrentYear: number;
  /** Every earlier label the bank shows. A test fails when a bank shows one that isn't listed here. */
  renamed: Readonly<Record<string, EarlierMapping>>;
};

const AA_SHARED = {
  "Exponents and logarithms": ["Exponents and logarithm laws"],
  "Sequences and series": ["Arithmetic, geometric and financial sequences", "Infinite series and the binomial theorem"],
  "Equations and inequalities": "none",
  "Graphs and transformations": ["Function graphs and key features", "Transformations of functions and modulus graphs"],
  "Descriptive statistics": ["Central tendency and dispersion", "Sampling and data presentation"],
  "Integration": ["Antidifferentiation, definite integrals and area"],
} as const satisfies Record<string, EarlierMapping>;

const IB_ECONOMICS_SHARED = {
  "Market equilibrium and price mechanism": ["Changes in equilibrium", "Surplus and allocative efficiency"],
  "PED concepts": ["Price elasticity of demand (PED)"],
  "Cross-price elasticity (XED)": "removed",
  "XED applications": "removed",
  "Income elasticity (YED)": ["Income elasticity of demand (YED)"],
  "YED applications": ["Income elasticity of demand (YED)"],
  "Subsidies": ["Indirect taxes and subsidies"],
  "Price ceilings": ["Price controls"],
  "Price floors": ["Price controls"],
  "Market failure and efficiency": ["Negative externalities", "Positive externalities"],
  "Externalities": ["Negative externalities", "Positive externalities"],
  "Aggregate supply": ["Macroeconomic equilibrium"],
  "Unemployment consequences": ["Unemployment objective"],
  "Unemployment types and causes": ["Unemployment objective"],
  "Growth and its consequences": ["Economic growth"],
  "Equity and poverty": ["Inequality measurement", "Redistribution policies"],
  "Fiscal-policy evaluation": ["Fiscal policy framework", "Demand management"],
  "Monetary demand management": ["Monetary policy framework"],
  "Supply-side framework": ["Supply-side goals", "Market-based policies"],
  "Benefits of free trade": ["Benefits of trade"],
  "Trade protection instruments": ["Tariff protection", "Quota protection", "Subsidy and export subsidy"],
  "Exchange-rate causes and effects": ["Exchange-rate determinants", "Effects of exchange-rate changes"],
  "Fixed and managed rates": ["Fixed and managed systems"],
  "Balance-of-payments structure": ["Account components"],
  "Economic growth and development": ["Sustainable development"],
  "Poverty traps and development goals": ["Poverty traps and cycles", "Sustainable Development Goals"],
  "FDI impacts": ["Foreign direct investment"],
  "Aid evaluation": ["International finance and assistance"],
  "Market-oriented policies": ["Trade and market strategies"],
} as const satisfies Record<string, EarlierMapping>;

export const EARLIER_SYLLABUS: Partial<Record<BankSlug, EarlierSyllabus>> = {
  "ib-hl": {
    firstCurrentYear: 2021,
    renamed: {
      ...AA_SHARED,
      "Algebraic manipulation": "none",
      "Binomial expansion": ["Infinite series and the binomial theorem", "Counting and generalized binomial expansion"],
      "Complex numbers": ["Complex numbers and polar form"],
      "Counting and combinatorics": ["Counting and generalized binomial expansion"],
      "Graph theory and algorithms": "removed",
      "Matrices and systems": ["Systems of linear equations"],
      "Number theory and modular arithmetic": "removed",
      "Polynomials and theorems": ["Polynomial functions"],
      "Proof and induction": ["Deductive proof and proof methods"],
      "Quadratics": ["Quadratic functions, equations and inequalities"],
      "Sets, relations and groups": "removed",
      "Functions and inverses": ["Composite and inverse functions", "Straight lines, functions, domain and range"],
      "Geometric transformations": ["Transformations of functions and modulus graphs"],
      "Coordinate and analytic geometry": "none",
      "Radian measure and sectors": ["Radians, arc length and sector area"],
      "Triangle geometry": ["Triangle trigonometry", "Three-dimensional measurement and angles"],
      "Trigonometric identities and equations": ["Trigonometric equations", "Compound-angle identities", "Reciprocal and inverse trigonometric functions"],
      "Vectors, lines and planes": ["Vectors and scalar products", "Vector lines, planes and intersections"],
      "Conditional probability": ["Conditional probability and Bayes’ theorem"],
      "Discrete random variables": ["Discrete random variables and binomial distribution"],
      "Normal distribution": ["Normal distribution and standardization"],
      "Poisson distribution": "removed",
      "Probability models": ["Probability foundations and diagrams"],
      "Statistical inference": "removed",
      "Applications of differentiation": ["Second derivatives, optimization and kinematics", "Implicit differentiation, related rates and advanced optimization"],
      "Applications of integration": ["Antidifferentiation, definite integrals and area", "Areas and volumes of revolution"],
      "Differential equations": ["First-order differential equations"],
      "Differentiation": ["Differentiation and tangents", "Limits and derivative foundations", "Implicit differentiation, related rates and advanced optimization"],
      "Integration": ["Antidifferentiation, definite integrals and area", "Integration by substitution and parts"],
      "Limits and series": ["Maclaurin series and approximations", "Continuity, higher derivatives and evaluated limits"],
    },
  },
  "ib-sl": {
    firstCurrentYear: 2021,
    renamed: {
      ...AA_SHARED,
      "Algebraic manipulation": "none",
      "Counting and binomial probability": ["Infinite series and the binomial theorem", "Discrete random variables and binomial distribution"],
      "Functions and modelling": ["Straight lines, functions, domain and range"],
      "Function composition and inverses": ["Composite and inverse functions"],
      "Roots and polynomial functions": ["Quadratic functions, equations and inequalities"],
      "Trigonometric functions and identities": ["Pythagorean and double-angle identities", "Circular-function graphs and models", "Trigonometric equations"],
      "Radians and exact values": ["Radians, arc length and sector area", "Unit-circle definitions and exact trigonometric values"],
      "Geometry and measurement": ["Three-dimensional measurement and angles", "Triangle trigonometry"],
      "Vectors": "removed",
      "Probability": ["Probability foundations and diagrams", "Conditional probability and Bayes’ theorem"],
      "Probability distributions": ["Discrete random variables and binomial distribution", "Normal distribution and standardization"],
      "Differentiation": ["Differentiation and tangents", "Limits and derivative foundations"],
      "Kinematics": ["Second derivatives, optimization and kinematics"],
    },
  },
  "ib-economics-hl": {
    firstCurrentYear: 2022,
    renamed: {
      ...IB_ECONOMICS_SHARED,
      "Market efficiency": ["Surplus and allocative efficiency"],
      "PED concepts": ["Price elasticity of demand (PED)", "PED determinants and curve behaviour"],
      "YED applications": ["Income elasticity of demand (YED)", "Elasticity applications"],
      "HL price-ceiling calculations": ["Price controls", "Intervention diagrams and calculations"],
      "Production and short-run costs": ["Producer behaviour and profit"],
      "Economic costs and cost curves": ["Producer behaviour and profit"],
      "Long-run costs and scale": ["Producer behaviour and profit"],
      "Revenue and profit": ["Producer behaviour and profit"],
      "Perfect competition": ["Market structures"],
      "Monopoly": ["Market structures", "Market power and efficiency"],
      "Monopolistic competition": ["Strategic and differentiated competition", "Market structures"],
      "Oligopoly and price discrimination": ["Strategic and differentiated competition"],
      "Demerit goods": ["Negative externalities"],
      "Externality policy instruments": ["Responses to externalities and common resources"],
      "GDP, GNI and national accounting": ["GDP and GNI measures", "National income accounting"],
      "HL Keynesian multiplier": ["Multiplier and crowding out"],
      "Unemployment measurement": ["Unemployment objective"],
      "Government revenue and spending": ["Fiscal policy framework"],
      "Automatic stabilizers and potential output": ["Automatic stabilizers and evaluation"],
      "Monetary demand management": ["Monetary policy framework", "Transmission and effectiveness"],
      "Policy evaluation": ["Policy effects and evaluation"],
      "WTO and trade governance": ["WTO and integration governance"],
      "Free-trade evaluation": ["Free trade versus protection"],
      "Deficit correction": ["Current-account deficits and correction"],
      "Current-account surpluses": ["Account components"],
      "Terms-of-trade causes and consequences": "none",
      "Development indicators": ["Composite indicators"],
      "Trade strategies": ["Trade and market strategies"],
    },
  },
  "ib-economics-sl": {
    firstCurrentYear: 2022,
    renamed: {
      ...IB_ECONOMICS_SHARED,
      "Supply and shifts": ["Movements and shifts in supply", "Non-price determinants of supply"],
      "Market equilibrium and price mechanism": ["Market equilibrium", "Price mechanism"],
      "PED applications": ["Price elasticity of demand (PED)"],
      "Indirect taxes": ["Indirect taxes and subsidies"],
      "Common-access resources": ["Common pool resources and sustainability"],
      "Circular flow": ["Circular flow and interdependence"],
      "AD determinants": ["Aggregate demand"],
      "Aggregate supply": ["Long-run aggregate supply views", "Macroeconomic equilibrium"],
      "Equilibrium": ["Macroeconomic equilibrium"],
      "Equity and poverty": ["Inequality measurement", "Poverty measurement", "Redistribution policies"],
      "Budget outcome": ["Fiscal policy framework"],
      "Fiscal demand management": ["Demand management", "Fiscal policy framework"],
      "Monetary-policy evaluation": ["Monetary policy framework"],
      "Infrastructure and industrial policy": ["Interventionist policies"],
      "WTO and trade governance": "none",
      "Current-account deficits": ["Account components"],
      "Equity and empowerment": ["Institutional and social barriers"],
      "Foreign debt consequences": ["International finance and assistance"],
    },
  },
  "igcse-economics-0455": {
    firstCurrentYear: 2020,
    renamed: { "Earlier syllabus content": "none" },
  },
};

export function earlierSyllabusFor(bank: string | undefined): EarlierSyllabus | undefined {
  return bank ? EARLIER_SYLLABUS[bank as BankSlug] : undefined;
}

/** The mapping for one earlier label, or undefined when the bank has no map or doesn't list it. */
export function earlierMappingFor(bank: string | undefined, label: string): EarlierMapping | undefined {
  return earlierSyllabusFor(bank)?.renamed[label];
}

type YearLabels = { year: number; subtopics: readonly string[]; skills: readonly string[] };

// Current-syllabus names a reviewed tag gave older papers (src/lib/current-syllabus-tags.mjs), per bank.
const TAGGED_CURRENT_LABELS = new Map<string, Set<string>>();
for (const row of currentLabelTags.rows as { bank: string; labels: string[] }[]) {
  const labels = TAGGED_CURRENT_LABELS.get(row.bank) ?? new Set<string>();
  for (const label of row.labels) labels.add(label);
  TAGGED_CURRENT_LABELS.set(row.bank, labels);
}

/**
 * Labels (from `values`) that only appear on papers before the bank's current syllabus, for banks with a map.
 * A label also used on current-syllabus papers stays current, and so does a current-syllabus name that a reviewed
 * tag gave older papers (e.g. a current lesson whose only questions in this bank are older papers).
 */
export function earlierOnlyLabels(bank: string | undefined, questions: readonly YearLabels[], values: readonly string[]): Set<string> {
  const config = earlierSyllabusFor(bank);
  if (!config || !values.length) return new Set();
  const wanted = new Set(values);
  const seen = new Set<string>();
  const current = new Set<string>(TAGGED_CURRENT_LABELS.get(bank ?? ""));
  for (const question of questions) {
    for (const label of new Set([...question.subtopics, ...question.skills])) {
      if (!wanted.has(label)) continue;
      seen.add(label);
      if (question.year >= config.firstCurrentYear) current.add(label);
    }
  }
  return new Set([...seen].filter((label) => !current.has(label)));
}

type TopicLabels = { primaryTopic: string; subtopics: readonly string[]; skills: readonly string[] };

/** The topic most questions carrying `label` are mainly about. */
export function primaryTopicOf(questions: readonly TopicLabels[], label: string): string | undefined {
  const counts = new Map<string, number>();
  for (const question of questions) {
    if (question.subtopics.includes(label) || question.skills.includes(label)) counts.set(question.primaryTopic, (counts.get(question.primaryTopic) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Filters with earlier-syllabus subtopics swapped for current names. When topics are picked, a current name's own topic
 * is added (IB Economics "Circular flow" now sits under Foundations). Years and other filters are left alone, so callers
 * must check the result still lists questions before offering the swap (a 2018-only filter has no current names).
 */
export function filtersWithCurrentNames<F extends { topics?: string[]; subtopics?: string[] }>(
  filters: F,
  earlier: readonly string[],
  current: readonly string[],
  topicOf: (label: string) => string | undefined,
): F {
  const subtopics = [...new Set([...(filters.subtopics ?? []).filter((value) => !earlier.includes(value)), ...current])];
  const topics = filters.topics?.length
    ? [...new Set([...filters.topics, ...current.map(topicOf).filter((topic): topic is string => Boolean(topic))])]
    : filters.topics;
  return { ...filters, subtopics, topics };
}

import type { BankSlug } from "@/lib/banks";

/** Canonical private object namespaces. No local-preview fallback is allowed. */
export const PRIVATE_RUNTIME_OBJECT_PREFIXES: Partial<Record<BankSlug, string>> = {
  "ib-economics-hl": "ib-economics-hl/",
  "ib-economics-sl": "ib-economics-sl/",
  "igcse-biology-0610": "igcse-biology-0610/releases/combined4913-v1-9e97cd0c0455/",
  "igcse-economics-0455": "igcse-economics-0455/releases/combined-2019-2025-e82f835aa7d/",
  "igcse-chemistry-0620": "igcse-chemistry-0620/releases/candidate-v2-6eeb3fccddb4/",
  "igcse-physics-0625": "igcse-physics-0625/releases/repaired-v2-d95657a79bfc/",
  "igcse-coordinated-sciences-0654": "igcse-coordinated-sciences-0654/releases/full4721-v1-6b161eb9e580/",
  "igcse-computer-science-0478": "igcse-computer-science-0478/releases/full469-v1-0eb04c612b39/",
  "ib-computer-science-hl": "ib-computer-science-hl/releases/full506-v1-610ccfc508e1/",
  "ib-computer-science-sl": "ib-computer-science-sl/releases/full391-v1-302f6c9461e6/",
  "ib-business-management-hl": "ib-business-management-hl/releases/full260-v1-4ff98d61200c/",
  "ib-business-management-sl": "ib-business-management-sl/releases/full218-v1-ada0f6fad25c/",
  "ib-psychology-hl": "ib-psychology-hl/releases/full402-v1-60957793d0d1/",
  "ib-psychology-sl": "ib-psychology-sl/releases/full372-v1-7ffe49ad08c4/",
  "ib-history-hl": "ib-history-hl/releases/full3703-v1-bfcc6d1a5733/",
  "ib-history-sl": "ib-history-sl/releases/full931-v1-5a9c8a9d1540/",
  "ib-ess-hl": "ib-ess-hl/releases/full380-v1-bd4a8e382231/",
  "ib-ess-sl": "ib-ess-sl/releases/full326-v1-2324bc911b7e/",
  "a-level-maths-9709": "a-level-maths-9709/releases/full2118-v1-191db74b1cb4/",
  "a-level-physics-9702": "a-level-physics-9702/releases/full2627-v1-625c919f2ca5/",
  "a-level-chemistry-9701": "a-level-chemistry-9701/releases/full2220-v1-1c9b6408fce8/",
  "a-level-biology-9700": "a-level-biology-9700/releases/full2680-v1-102ff947f0aa/",
  "a-level-economics-9708": "a-level-economics-9708/releases/full3208-v1-a51a32c54f4e/",
  "a-level-computer-science-9618": "a-level-computer-science-9618/releases/full750-v1-a456b8f0af53/",
  "a-level-further-maths-9231": "a-level-further-maths-9231/releases/full813-v1-89c4fe2cbc19/",
  "cbse-12-chemistry": "cbse-12-chemistry/releases/full1844-v1-f34054df3005/",
  "cbse-10-science": "cbse-10-science/releases/full2375-v1-957e2ef49450/",
  "cbse-12-physics": "cbse-12-physics/releases/full1624-v1-d2e3683c8e1d/",
  "cbse-12-biology": "cbse-12-biology/releases/full1805-v1-0ba3847d4293/",
  "cbse-10-maths": "cbse-10-maths/releases/full3826-v1-da3dfa9d1cbd/",
  "cbse-12-maths": "cbse-12-maths/releases/full2088-v1-6929531a08fe/",
  "cbse-12-economics": "cbse-12-economics/releases/full1438-v1-c507a7c5c250/",
  "cbse-12-accountancy": "cbse-12-accountancy/releases/full2361-v1-c1256c5ae6e4/",
};

export function getPrivateBankObjectPrefix(bank: BankSlug): string {
  const prefix = PRIVATE_RUNTIME_OBJECT_PREFIXES[bank];
  if (!prefix) throw new Error(`No private runtime object mapping for ${bank}`);
  return prefix;
}

export function isPrivateRuntimeBank(bank: string): bank is BankSlug {
  return Object.prototype.hasOwnProperty.call(PRIVATE_RUNTIME_OBJECT_PREFIXES, bank);
}

export function privateStorageObjectPath(bank: BankSlug, relativePath: string): string {
  if (!isPrivateRuntimeBank(bank)) throw new Error(`No private runtime object mapping for ${bank}`);
  const normalized = relativePath.replace(/^\/+/, "");
  const parts = normalized.split("/");
  if (!normalized || !normalized.endsWith(".webp") || parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Private runtime asset path is invalid");
  }
  return `${getPrivateBankObjectPrefix(bank)}${normalized}`;
}

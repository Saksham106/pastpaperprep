#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export const RELEASE_BANKS = {
  'igcse-biology-0610': {
    // The May/June 2026 rows keep the verified 4,913-row release prefix, so its 13,953 objects are not re-uploaded.
    prefix: 'igcse-biology-0610/releases/combined4913-v1-9e97cd0c0455',
    sourceRootEnv: 'PASTPAPERPREP_IGCSE_BIOLOGY_SOURCE_ROOT',
    originalCandidateRuntimeSha256: '3f2ec8f2254978715de2ff63de39dc50ad0c8d77d14858fa94d17d0bafaedbe9',
  },
  'igcse-economics-0455': {
    prefix: 'igcse-economics-0455/releases/combined-2019-2025-e82f835aa7d',
    sourceRootEnv: 'PASTPAPERPREP_IGCSE_ECONOMICS_SOURCE_ROOT',
    originalCandidateRuntimeSha256: 'c54a9b4caa427d542b8c9f16f003f6de09fd08a82e3d082c918a67af4c205a66',
  },
  'igcse-chemistry-0620': {
    prefix: 'igcse-chemistry-0620/releases/candidate-v2-6eeb3fccddb4',
    sourceRootEnv: 'PASTPAPERPREP_IGCSE_CHEMISTRY_SOURCE_ROOT',
    originalCandidateRuntimeSha256: '81c706903aa94c6865336cf40027c26b33e0ba514082f4d8da2c576b9bb2cf87',
  },
  'igcse-physics-0625': {
    prefix: 'igcse-physics-0625/releases/repaired-v2-d95657a79bfc',
    sourceRootEnv: 'PASTPAPERPREP_IGCSE_PHYSICS_SOURCE_ROOT',
    originalCandidateRuntimeSha256: 'd95657a79bfcf5d80b9c7e9660c1d7795ea2026435610bb3e96ba2203e3d8cf7',
  },
  'igcse-coordinated-sciences-0654': {
    // Named for the first candidate; the 2026 lane adds new keys beside the verified 2020-2025 crops.
    prefix: 'igcse-coordinated-sciences-0654/releases/full4721-v1-6b161eb9e580',
    sourceRootEnv: 'PASTPAPERPREP_IGCSE_COORDINATED_SOURCE_ROOT',
    // The 2020-2025 release plus the pending 2026 lane (scripts/generate-coordinated-sciences-0654-2026-candidate.mjs).
    originalCandidateRuntimeSha256: '27bde0291ead5b664b2ccdb38726852c76e8056ce34141f2c666320088b23510',
  },
  'igcse-computer-science-0478': {
    // Named for the first candidate. The 2026-10-19 SSL label overlay changed labels only, and the
    // 2019-2022 extension adds new keys beside the byte-identical verified crops under this prefix.
    prefix: 'igcse-computer-science-0478/releases/full469-v1-0eb04c612b39',
    sourceRootEnv: 'PASTPAPERPREP_IGCSE_COMPUTER_SCIENCE_SOURCE_ROOT',
    // The candidate pin is recomputed from content, not just compared as a stored field.
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '662f40e708ed0c1649beadea9bd9d86d863f41c4326acb8cf2607b93a3a1025c',
  },
  // IB Computer Science rides the same release lane (the "igcse" name is historical). Prefixes carry the row
  // count and the first 12 hex of the candidate seal.
  // IB Computer Science prefixes are named for the first candidates; the 2026-10-21 review repair changed
  // text and labels only, so the byte-identical verified crops stay under them.
  'ib-computer-science-hl': {
    prefix: 'ib-computer-science-hl/releases/full506-v1-610ccfc508e1',
    sourceRootEnv: 'PASTPAPERPREP_IB_COMPUTER_SCIENCE_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '9b74c704510a93ac7d71e881b2a95dcad74814407281adb3a933e6ae64fb7077',
  },
  'ib-computer-science-sl': {
    prefix: 'ib-computer-science-sl/releases/full391-v1-302f6c9461e6',
    sourceRootEnv: 'PASTPAPERPREP_IB_COMPUTER_SCIENCE_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '371c697e5018afb350ace1b276f26ee2eab953c95ebf32cde4f6767426d3d0a9',
  },
  // IB Business Management: 260 HL + 218 SL rows (Nov 2020 to May 2026; the Nov 2025 P2 SL TZ1 question paper is missing, so it is held).
  // A case study's crops are stored once per bank under stimuli/<stimulus_id>/ and a markband set's once under markbands/<markband_id>/;
  // every question that uses them references the same key. Prefixes carry the row count and the first 12 hex of the candidate seal.
  'ib-business-management-hl': {
    prefix: 'ib-business-management-hl/releases/full260-v1-4ff98d61200c',
    sourceRootEnv: 'PASTPAPERPREP_IB_BUSINESS_MANAGEMENT_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '80144c77f2d9c2c26e45c03ebc7788b30420d82dcc726f33d3a3702cc5d277fe',
  },
  'ib-business-management-sl': {
    prefix: 'ib-business-management-sl/releases/full218-v1-ada0f6fad25c',
    sourceRootEnv: 'PASTPAPERPREP_IB_BUSINESS_MANAGEMENT_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '8de7e465ac8aa0190cc5f1c08bc701c19b570bfab7fd542f4787a37b058b4578',
  },
  // IB Psychology: 402 HL + 372 SL rows (May 2019 to May 2026, old guide). A record printed in several papers is one row; a P3
  // stimulus is stored once under stimuli/<stimulus_id>/ and a markband set once under markbands/<markband_id>/. Prefixes carry
  // the row count and the first 12 hex of the candidate seal.
  'ib-psychology-hl': {
    prefix: 'ib-psychology-hl/releases/full402-v1-60957793d0d1',
    sourceRootEnv: 'PASTPAPERPREP_IB_PSYCHOLOGY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '60957793d0d1b09547d2a776ce158769490d3227790928606ef855b4c8fc490b',
  },
  'ib-psychology-sl': {
    prefix: 'ib-psychology-sl/releases/full372-v1-7ffe49ad08c4',
    sourceRootEnv: 'PASTPAPERPREP_IB_PSYCHOLOGY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '7ffe49ad08c4f2523fdb6f8be2bbf1238546e27e51976105384b802b10ca7cd1',
  },
  // IB History: 3,703 HL + 931 SL rows (May 2017 to May 2026). P1 source booklets are stored once per bank under stimuli/<stimulus_id>/ and
  // each paper's markbands once under markbands/<markband_id>/. Prefixes carry the row count and the first 12 hex of the candidate seal.
  'ib-history-hl': {
    prefix: 'ib-history-hl/releases/full3703-v1-bfcc6d1a5733',
    sourceRootEnv: 'PASTPAPERPREP_IB_HISTORY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'e227903ee67fb61c7ea3fb68dc3401dfaaa09d8c469cb5d114c22731b4ec5301',
  },
  'ib-history-sl': {
    prefix: 'ib-history-sl/releases/full931-v1-5a9c8a9d1540',
    sourceRootEnv: 'PASTPAPERPREP_IB_HISTORY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '5ff7b343db77fa6ad62fa9b50ada8408775b56787c56258492efa2f08d944d62',
  },
  // IB ESS: 380 HL + 326 SL rows (May 2019 to May 2026). A record printed in two time zones is one row; a resource-booklet
  // page is stored once under stimuli/<booklet_id>/ and a markband set once under markbands/<markband_id>/. Prefixes carry
  // the row count and the first 12 hex of the candidate seal.
  'ib-ess-hl': {
    prefix: 'ib-ess-hl/releases/full380-v1-bd4a8e382231',
    sourceRootEnv: 'PASTPAPERPREP_IB_ESS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'bd4a8e382231295b7046b39c472b9010f3504ada89d7671315296544677ba7fb',
  },
  'ib-ess-sl': {
    prefix: 'ib-ess-sl/releases/full326-v1-2324bc911b7e',
    sourceRootEnv: 'PASTPAPERPREP_IB_ESS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '2324bc911b7eb81296b1adf42363afa2cca87f655ed0fc3c3b1ebefa6450395e',
  },
  // Cambridge International A Level Mathematics 9709 rides the same lane: 2,118 rows, crops from one segmentation lane.
  // The prefix is named for the first candidate (191db74b...); crop revision v2 adds .v2.webp keys beside the byte-identical
  // verified crops under it: 23 on 2026-11-15 (masked maths glyphs), 1 on 2026-11-21 (2026-s-12 Q2's clipped axis labels).
  'a-level-maths-9709': {
    prefix: 'a-level-maths-9709/releases/full2118-v1-191db74b1cb4',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_MATHS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '5cdeebc4a0d84f9878f6204b8b6d318a5b91fe7c216c46187a34383b1757c3fa',
  },
  // Cambridge International A Level Physics 9702: 2,627 rows (P1 multiple choice, P2, P4), one segmentation lane.
  'a-level-physics-9702': {
    prefix: 'a-level-physics-9702/releases/full2627-v1-625c919f2ca5',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_PHYSICS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '625c919f2ca5373a21be622a07c2c420656d5df2eda3e3f5b13bd82120874099',
  },
  // Cambridge International A Level Chemistry 9701: 2,220 rows (P1 multiple choice, P2, P4), one segmentation lane; 9701-2025-s-42-q5 held.
  'a-level-chemistry-9701': {
    prefix: 'a-level-chemistry-9701/releases/full2220-v1-1c9b6408fce8',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_CHEMISTRY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '1c9b6408fce87d5ccdbdf15e3f141ca70b58b70b1093b54bf22e130a64a7c9e4',
  },
  // Cambridge International A Level Biology 9700: 2,680 rows (P1 multiple choice, P2, P4), one segmentation lane; 9700-2025-s-44-q2 held,
  // 3 discounted MCQ items excluded. The prefix is named for the first candidate (102ff947...); the reviewed secondary-subtopic
  // overlay (#499 review) changed labels only, so the byte-identical verified crops stay under it.
  'a-level-biology-9700': {
    prefix: 'a-level-biology-9700/releases/full2680-v1-102ff947f0aa',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_BIOLOGY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '71f39318165df84df5e6dac7c60c91ab67a8937632481be975e0cee230992a8d',
  },
  // Cambridge International A Level Economics 9708: 3,208 rows (P1 and P3 multiple choice, P2 and P4 data response and essays),
  // one segmentation lane; 16 held (14 data-response Q1s with content removed for copyright, 2 MCQ items), 6 removed MCQ items excluded.
  // The prefix is named for the first candidate (a51a32c5...); the reviewed secondary-subtopic overlay changed labels only, so
  // the byte-identical verified crops stay under it.
  'a-level-economics-9708': {
    prefix: 'a-level-economics-9708/releases/full3208-v1-a51a32c54f4e',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_ECONOMICS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '264205541ced6de96ea479d18441317a01a0661833ca8e1119b7b60882351ccd',
  },
  // Cambridge International A Level Computer Science 9618: 750 rows (Papers 1, 2 and 3, all structured), one segmentation lane,
  // built with ../ppp-ingestion-toolkit; nothing held or excluded.
  'a-level-computer-science-9618': {
    prefix: 'a-level-computer-science-9618/releases/full750-v1-a456b8f0af53',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_COMPUTER_SCIENCE_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'a456b8f0af531650a0d6b02fce3f1e5f1c1e13062572ab575d92e0eceba2e4b6',
  },
  // Cambridge International A Level Further Mathematics 9231: 813 rows (Papers 1-4, all structured), one segmentation lane,
  // built with ../ppp-ingestion-toolkit; nothing held or excluded. The prefix is named for the first candidate (89c4fe2c...);
  // the owner's #509 review changed one transcript and three rows' tags, not the crops, so the verified upload stands.
  'a-level-further-maths-9231': {
    prefix: 'a-level-further-maths-9231/releases/full813-v1-89c4fe2cbc19',
    sourceRootEnv: 'PASTPAPERPREP_A_LEVEL_FURTHER_MATHS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '3e81092533b4fa5c3459f0d3a4576af53beb264fe7a84d1006f58f5763fd0171',
  },
  // CBSE Class 12 Chemistry (043): 1,844 rows (75 sets, 2023-2026 main + compartment; 997 aliases served through their
  // canonical question, 5 held), one segmentation lane, built with ../ppp-ingestion-toolkit. The prefix is named for the first
  // candidate (f34054df...); the 11 reviewed transcript fixes changed text only, so the byte-identical verified crops stay under it.
  'cbse-12-chemistry': {
    prefix: 'cbse-12-chemistry/releases/full1844-v1-f34054df3005',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_12_CHEMISTRY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'e8801103f0b540e443bd1f0a53cd7ef26aecf68f023f2d9fef6dd7794dd9d9da',
  },
  // CBSE Class 10 Science (086): 2,375 rows (78 sets, 2023-2026 main, compartment and the 2026 second exam; 966 aliases served
  // through their canonical question, 144 held), one segmentation lane, built with ../ppp-ingestion-toolkit.
  // v2 (ea15ffe, 2,403 rows, 116 held): the prefix still names the first candidate. 64 newly served crops are added and 12
  // crops re-cut after the upload are served as .v2.webp revisions beside their originals; 2025-m-142 Q29, held in v2,
  // retires its two uploaded crops. d9be716 fixed one transcript (2026-e-183 Q17), re-finalized against the same receipt.
  'cbse-10-science': {
    prefix: 'cbse-10-science/releases/full2375-v1-957e2ef49450',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_10_SCIENCE_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '5abb3bedc9763ecdf5de624fcc02b25949c7c830fed17789a39d9494d1516cd6',
    // Each retired crop as its first upload recorded it (the 4e952dc0 manifest and the upload log): key, SHA-256 and size.
    retiredCrops: [
      { key: 'markschemes/cbse10s-2025-m-142/q29-6-1.webp', sha256: 'b403540fa09af83beb18f7fc199ac3a54f8b8fca870cd58409ef23615b579977', size: 7298 },
      { key: 'questions/cbse10s-2025-m-142/q29-15-1.webp', sha256: '037f4e3fbdbb01ea9acba42e09fa0c259f651fcbd54713f69de36e77351fa1e1', size: 13650 },
    ],
  },
  // CBSE Class 12 Physics (042): 1,624 rows (75 sets, 2023-2026 main + compartment; 720 aliases served through their canonical
  // question, 405 held), one segmentation lane, built with ../ppp-ingestion-toolkit.
  // v2 (94393dd, 1,773 rows, 254 held): the prefix still names the first candidate; 362 crops of the 149 newly served 2026
  // questions are added beside the verified ones (none re-cut or retired).
  'cbse-12-physics': {
    prefix: 'cbse-12-physics/releases/full1624-v1-d2e3683c8e1d',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_12_PHYSICS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: '1c7d4f67cc692b2fb6daca2abcbafaa20d2d3d292b9f5986d3787a17484f2937',
  },
  // CBSE Class 12 Biology (044): 1,805 rows (69 sets, 2023-2026 main + compartment; 813 aliases served through their canonical
  // question, 35 held), one segmentation lane, built with ../ppp-ingestion-toolkit.
  'cbse-12-biology': {
    prefix: 'cbse-12-biology/releases/full1805-v1-0ba3847d4293',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_12_BIOLOGY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'e957d5e1a4c95421b04593556dca1fa7c5974a584f4e7e0d7473c268b8eb40f9',
  },
  // CBSE Class 10 Mathematics, Standard (041, paper 1) and Basic (241, paper 2): 3,826 rows (146 sets with questions of 156;
  // 2023-2026 main, compartment and the 2026 second exam; 2,503 aliases served through their canonical question, 58 held),
  // one segmentation lane, built with ../ppp-ingestion-toolkit.
  'cbse-10-maths': {
    prefix: 'cbse-10-maths/releases/full3826-v1-da3dfa9d1cbd',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_10_MATHS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'da3dfa9d1cbdea6d7c5b97e1b18f7d079d4713a9ae81180f301c7afe16700446',
  },
  // CBSE Class 12 Mathematics (041): 2,087 rows (75 sets, 2023-2026 main + compartment; 1,033 aliases served through their
  // canonical question, 202 held), one segmentation lane, built with ../ppp-ingestion-toolkit. The prefix names the first
  // candidate (6929531a, 2,088 rows), whose crops were uploaded; 0ce4b4e held one question, so this candidate serves a
  // subset of them (finalized against the same verified receipt).
  'cbse-12-maths': {
    prefix: 'cbse-12-maths/releases/full2088-v1-6929531a08fe',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_12_MATHS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'b85cf09336d527edbf5b10fce9012e177a3ba1a1f6584822a72213acef91e22d',
    // v2 (6b78d22, 2,089 rows, 201 held): Q13 and its twin 2025-m-173 Q11 released; Q13's re-cut question crop is a .v2.webp
    // revision and the twin's two crops are new. aada7bb dropped Q12's stray second piece, which stays retired.
    retiredCrops: [
      { key: 'questions/cbse12m-2025-m-172/q12-9-2.webp', sha256: 'd0b0b433b4087793211993bb98a4b3dd8c01aa5bf249268735c8681063d8d885', size: 1038 },
    ],
  },
  // CBSE Class 12 Economics (030): 1,438 rows (75 sets, 2023-2026 main + compartment; 1,647 aliases served through their
  // canonical question, 6 held), one segmentation lane, built with ../ppp-ingestion-toolkit.
  'cbse-12-economics': {
    prefix: 'cbse-12-economics/releases/full1438-v1-c507a7c5c250',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_12_ECONOMICS_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'c507a7c5c2505bfe56eac8f2db7f7601823b2d261c66288c4250b331fbaf3935',
  },
  // CBSE Class 12 Accountancy (055): 2,361 rows (75 sets printed as 150 route papers, 2023-2026 main + compartment;
  // 4,450 aliases served through their canonical question, 27 held), one segmentation lane, built with ../ppp-ingestion-toolkit.
  // v2 (542c235) re-typed 14 one-mark items as MCQs, data only: the same crops, finalized against the same verified receipt;
  // the prefix names the first candidate.
  'cbse-12-accountancy': {
    prefix: 'cbse-12-accountancy/releases/full2361-v1-c1256c5ae6e4',
    sourceRootEnv: 'PASTPAPERPREP_CBSE_12_ACCOUNTANCY_SOURCE_ROOT',
    candidateSeal: 'blanked-v1',
    originalCandidateRuntimeSha256: 'a730d5267310db3a4071c2e7c91a21732afee418ef182d1bf4eea4a85e4931d3',
  },
};

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function validateObjectKey(key) {
  if (typeof key !== 'string' || !key || key.includes('\\') || key.startsWith('/') || !key.endsWith('.webp')) {
    throw new Error(`Unsafe storage object key: ${String(key)}`);
  }
  const parts = key.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) throw new Error(`Unsafe storage object key: ${key}`);
  return key;
}

export function verifySha256(bytes, expected, label = 'source') {
  const actual = sha256(bytes);
  if (expected && actual !== expected) throw new Error(`${label} SHA256 mismatch: expected ${expected}, got ${actual}`);
  return actual;
}

/**
 * Content-derived candidate seal for generators that seal with every seal field blanked
 * (sourceCandidateSha256, originalCandidateRuntimeSha256, runtimeSha256). Editing any question,
 * mark or label changes it, even when the stored pin and the self-seal are rewritten to match.
 */
export function blankedCandidateSha256(runtime) {
  return sha256(JSON.stringify({
    ...runtime,
    runtimeArtifact: { ...runtime.runtimeArtifact, sourceCandidateSha256: null, originalCandidateRuntimeSha256: null, runtimeSha256: null },
  }));
}

/** For content-sealed banks, the runtime must still be the candidate and reproduce its pin from content. */
export function assertContentSealedCandidate(bank, runtime) {
  const config = RELEASE_BANKS[bank];
  if (config?.candidateSeal !== 'blanked-v1') return;
  if (runtime.publicationStatus !== 'authorized_production_candidate') throw new Error(`${bank} must be checked as its release candidate`);
  if (blankedCandidateSha256(runtime) !== config.originalCandidateRuntimeSha256) throw new Error(`${bank} candidate content does not reproduce its pinned seal`);
}

export function runtimeSha256(runtime) {
  const copy = JSON.parse(JSON.stringify(runtime));
  if (copy.runtimeArtifact) copy.runtimeArtifact.runtimeSha256 = null;
  return sha256(JSON.stringify(copy));
}

export function manifestSha256(manifest) {
  return sha256(JSON.stringify(manifest));
}

function references(question) {
  const values = [];
  for (const field of ['questionImages', 'markschemeImages']) {
    if (!Array.isArray(question?.[field])) throw new Error(`Runtime is missing ${field}`);
    values.push(...question[field]);
  }
  if (question?.officialMarkscheme !== undefined) {
    if (!question.officialMarkscheme || !Array.isArray(question.officialMarkscheme.images)) throw new Error('Runtime has malformed officialMarkscheme');
    values.push(...question.officialMarkscheme.images);
  }
  return values;
}

export function createRuntimeReferenceManifest(bank, runtime, files) {
  const config = RELEASE_BANKS[bank];
  if (!config) throw new Error(`Unknown release bank: ${bank}`);
  const assets = new Map();
  for (const question of runtime.questions ?? []) {
    for (const reference of references(question)) {
      validateObjectKey(`${bank}/${reference}`);
      if (!files.has(reference)) throw new Error(`Missing referenced asset: ${reference}`);
      const metadata = files.get(reference);
      assets.set(reference, {
        objectKey: `${config.prefix}/${reference}`,
        sourcePath: metadata.sourcePath,
        sha256: metadata.sha256,
        size: metadata.size,
        contentType: 'image/webp',
      });
    }
  }
  return {
    schemaVersion: 'igcse-private-assets-v1',
    bank,
    objectPrefix: `${config.prefix}/`,
    storageState: 'pending_upload',
    originalCandidateRuntimeSha256: runtime.runtimeArtifact?.originalCandidateRuntimeSha256 ?? null,
    contentSha256: runtime.runtimeArtifact?.contentSha256 ?? null,
    assets: [...assets.values()].sort((a, b) => a.objectKey.localeCompare(b.objectKey)),
  };
}

/** 0455 source lanes: 2019-2020 extension, 2021-2025 repaired base, 2026 extension (fail closed otherwise). */
function economicsLane(paper) {
  const year = Number(paper.split('-')[1]);
  if (year === 2019 || year === 2020) return 'data/segmentation/full-extension';
  if (year >= 2021 && year <= 2025) return 'data/segmentation/full-repaired';
  if (year === 2026) return 'data/segmentation/full-extension-2026';
  throw new Error(`No Economics 0455 source lane for ${paper}`);
}

/**
 * 0610 source lanes: 2021-2025 MS-repair build, 2019/2020 and Feb/March 2026 extension, May/June 2026
 * extension (fail closed otherwise).
 */
function biologyLane(paper) {
  const [, yearText, session] = paper.split('-');
  const year = Number(yearText);
  if (year >= 2021 && year <= 2025) return 'data/segmentation/full-ms-repair';
  if (year === 2019 || year === 2020 || (year === 2026 && session === 'm')) return 'data/segmentation/full-extension';
  if (year === 2026 && session === 's') return 'data/segmentation/full-extension-2026-mj';
  throw new Error(`No Biology 0610 source lane for ${paper}`);
}

function sourceRelativePath(bank, reference, coordinatedLane) {
  const parts = reference.split('/');
  if (parts.length !== 3) throw new Error(`Unsupported referenced asset layout: ${reference}`);
  const [kind, paper, file] = parts;
  // A CBSE crop revision (`<stem>.v2.webp`, cbse-runtime-builder.mjs cropRevisions) is the source's re-cut `<stem>.webp`.
  if (bank.startsWith('cbse-')) return `data/segmentation/full/assets/${paper}/${kind}/${file.replace(/\.v2\.webp$/, '.webp')}`;
  if (bank === 'igcse-biology-0610' && reference === 'markschemes/0610-2025-w-23/q2-row1-1.webp') {
    return 'data/classification/full-coverage-batch-repairs/batch94-ms/assets/0610-2025-w-23/markscheme/q2-row1-1.v2.webp';
  }
  // The 0478 source keeps plural kind folders: assets/<paper>/questions|markschemes/<file>.
  // 2019-2022 papers (2015-2022 syllabus) were segmented in their own lane.
  if (bank === 'igcse-computer-science-0478') {
    const lane = Number(paper.split('-')[1]) <= 2022 ? 'extension-2019-2022' : 'full';
    return `data/segmentation/${lane}/assets/${paper}/${kind}/${file}`;
  }
  // IB Business Management: own crops are assets/<paper>/questions|markschemes/<file>; a shared case study is
  // assets/stimuli/<stimulus_id>/<file> and a shared markband set assets/<paper>/markbands/<file> (key markbands/<markband_id>/<file>).
  // IB ESS: own crops are assets/<question_id>/<file> (key questions|markschemes/<question_id>/<file>); a resource-booklet
  // page is assets/stimuli/<booklet_id>/<file> and a markband set assets/markbands/<markband_id>/<file>.
  if (bank === 'ib-ess-hl' || bank === 'ib-ess-sl') {
    if (kind === 'stimuli' || kind === 'markbands') return `data/segmentation/full/assets/${kind}/${paper}/${file}`;
    if (kind === 'questions' || kind === 'markschemes') return `data/segmentation/full/assets/${paper}/${file}`;
    throw new Error(`Unsupported IB ESS asset kind: ${reference}`);
  }
  // IB Psychology: own crops are assets/<question_id>/<file> (key questions|markschemes/<question_id>/<file>); a P3 stimulus is
  // assets/stimuli/<stimulus_id>/<file> and a markband set assets/markbands/<markband_id>/<file>.
  if (bank === 'ib-psychology-hl' || bank === 'ib-psychology-sl') {
    if (kind === 'stimuli' || kind === 'markbands') return `data/segmentation/full/assets/${kind}/${paper}/${file}`;
    if (kind === 'questions' || kind === 'markschemes') return `data/segmentation/full/assets/${paper}/${file}`;
    throw new Error(`Unsupported IB Psychology asset kind: ${reference}`);
  }
  // IB History uses the Business Management layout: P1 source booklets under stimuli/, each paper's markbands under markbands/.
  if (bank === 'ib-business-management-hl' || bank === 'ib-business-management-sl' || bank === 'ib-history-hl' || bank === 'ib-history-sl') {
    if (kind === 'stimuli') return `data/segmentation/full/assets/stimuli/${paper}/${file}`;
    if (kind === 'markbands') return `data/segmentation/full/assets/${paper.replace(/-markbands$/, '')}/markbands/${file}`;
    return `data/segmentation/full/assets/${paper}/${kind}/${file}`;
  }
  // The IB Computer Science source keeps assets/<pair>/questions|markschemes/<file> in one segmentation lane.
  // So do the A Level Maths 9709, Physics 9702, Chemistry 9701, Biology 9700, Economics 9708, Computer Science 9618 and Further Mathematics 9231 sources, and the CBSE sources (assets/<paper>/questions|markschemes/<file>).
  if (bank === 'ib-computer-science-hl' || bank === 'ib-computer-science-sl' || bank === 'a-level-maths-9709' || bank === 'a-level-physics-9702' || bank === 'a-level-chemistry-9701' || bank === 'a-level-biology-9700' || bank === 'a-level-economics-9708' || bank === 'a-level-computer-science-9618' || bank === 'a-level-further-maths-9231' || bank === 'cbse-12-chemistry' || bank === 'cbse-10-science' || bank === 'cbse-12-physics' || bank === 'cbse-12-biology' || bank === 'cbse-10-maths' || bank === 'cbse-12-maths' || bank === 'cbse-12-economics' || bank === 'cbse-12-accountancy') return `data/segmentation/full/assets/${paper}/${kind}/${file}`;
  if (bank === 'igcse-coordinated-sciences-0654') {
    if (!coordinatedLane) throw new Error(`Missing authoritative Co-ordinated Sciences source lane: ${paper}`);
    if (coordinatedLane === 'full-extension-2026') return `data/segmentation/full-extension-2026/assets/${paper}/${kind === 'questions' ? 'question' : 'markscheme'}/${file}`;
    return `data/segmentation/repair-ms-closure-v1/build-a/${coordinatedLane}/assets/${paper}/${kind === 'questions' ? 'question' : 'markscheme'}/${file}`;
  }
  if (kind === 'questions') {
    if (bank === 'igcse-chemistry-0620') return `full-extension/assets/${paper}/question/${file}`;
    if (bank === 'igcse-physics-0625') {
      const year = Number(paper.split('-')[1]);
      const lane = year >= 2021 && year <= 2025 ? 'data/segmentation-repaired' : 'data/segmentation/full-extension-repaired';
      return `${lane}/assets/${paper}/question/${file}`;
    }
    if (bank === 'igcse-economics-0455') return `${economicsLane(paper)}/assets/${paper}/question/${file}`;
    if (bank === 'igcse-biology-0610') return `${biologyLane(paper)}/assets/${paper}/question/${file}`;
    return `data/segmentation/full/assets/${paper}/question/${file}`;
  }
  if (kind === 'markschemes') {
    if (bank === 'igcse-chemistry-0620') return `full-extension/assets/${paper}/markscheme/${file}`;
    if (bank === 'igcse-physics-0625') {
      const year = Number(paper.split('-')[1]);
      const lane = year >= 2021 && year <= 2025 ? 'data/segmentation-repaired' : 'data/segmentation/full-extension-repaired';
      return `${lane}/assets/${paper}/markscheme/${file}`;
    }
    if (bank === 'igcse-economics-0455') return `${economicsLane(paper)}/assets/${paper}/markscheme/${file}`;
    if (bank === 'igcse-biology-0610') return `${biologyLane(paper)}/assets/${paper}/markscheme/${file}`;
    return `data/segmentation/full/assets/${paper}/markscheme/${file}`;
  }
  throw new Error(`Unsupported referenced asset layout: ${reference}`);
}

function paperFromReference(reference) {
  const parts = reference.split('/');
  if (parts.length !== 3) throw new Error(`Unsupported referenced asset layout: ${reference}`);
  return parts[1];
}

const ECONOMICS_BASE_ID_SEAL = '8a7dd6c1985e4fd2f083b6ec882a75aeccbf31944d24bf9bbf002f7f335ac461';
const ECONOMICS_EXTENSION_ID_SEAL = 'b3c844c1255ec9d1eff2f6fc2664f3c758d40ca6061fe1a5425cc298bc662d6c';
const ECONOMICS_2026_ID_SEAL = 'cae509582a634bbc1376899aab8d4d4deb93992ae4a1cf24df3d79040ab5388a';
/** Historical 2019-2025 combined seal (1,723 rows), kept as the baseline of the 2026 addition. */
export const ECONOMICS_2019_2025_COMBINED_ID_SEAL = '06fcf13e34fd181089a910bb15c789cc7de4b73f4e9a53147e078856a3c90b30';
const ECONOMICS_COMBINED_ID_SEAL = '8192d0f1758760131eae1ecb2f82d4c239a4734a2313f90d00d73cb36d64d2ea';
export const ECONOMICS_COMBINED_COUNT = 1862;

/**
 * 2019-2025 (1,219 base + 504 extension) is already finalized and must stay production/classified.
 * The 139 2026 rows are authorized candidates until --finalize, then production/classified like the rest.
 */
export function assertExactCohortSeals(runtime) {
  const base = runtime.questions.filter(q => q.year >= 2021 && q.year <= 2025);
  const extension = runtime.questions.filter(q => q.year === 2019 || q.year === 2020);
  const lane2026 = runtime.questions.filter(q => q.year === 2026);
  const exact = (ids, seal, count, label) => {
    if (ids.length !== count || new Set(ids).size !== count || sha256(JSON.stringify([...ids].sort())) !== seal) throw new Error(`${label} cohort seal mismatch`);
  };
  exact(base.map(q => q.id), ECONOMICS_BASE_ID_SEAL, 1219, 'base');
  exact(extension.map(q => q.id), ECONOMICS_EXTENSION_ID_SEAL, 504, 'extension');
  exact([...base, ...extension].map(q => q.id), ECONOMICS_2019_2025_COMBINED_ID_SEAL, 1723, '2019-2025');
  exact(lane2026.map(q => q.id), ECONOMICS_2026_ID_SEAL, 139, '2026');
  exact(runtime.questions.map(q => q.id), ECONOMICS_COMBINED_ID_SEAL, ECONOMICS_COMBINED_COUNT, 'combined');
  const finalized = (q) => q.publicationStatus === 'production' && q.classificationReviewStatus === 'classified';
  if (base.some(q => !finalized(q))) throw new Error('base cohort state mismatch');
  if (extension.some(q => !finalized(q))) throw new Error('extension cohort state mismatch');
  const released = runtime.runtimeArtifact?.assetVerification === 'verified_readback';
  if (lane2026.some(q => released ? !finalized(q) : (q.publicationStatus !== 'authorized_production_candidate'
    || q.classificationReviewStatus !== 'source_paired_review_completed_pending_release'))) throw new Error('2026 cohort state mismatch');
}

/** sha256(sorted ids joined by "\n"), the cohort formula shared with generate-igcse-release.mjs. */
const idsSha256 = (questions) => sha256(questions.map((q) => q.id).sort().join('\n'));
export const BIOLOGY_COHORTS = {
  base2021To2025: { count: 3441, idsSha256: 'ac7402d11f008ca2e76d44eaa67aba85a79039d07f88214b1bbe020f2377543f' },
  extensionFinalized: { count: 1472, idsSha256: '310bf7a7f3f0d36b82acacc709e511eda0d52864c57420cc0027c924384f74dc' },
  mayJune2026: { count: 298, idsSha256: 'eb34baa109216fa30293c71262fa2fa05420908aeaf610f3d7215902b4048a99' },
  extensionThroughMayJune2026: { count: 1770, idsSha256: 'f257b8f0e664914344fca4f1f5dbcc405ec3c0bfcea7c4ac03a789540286bb41' },
};
export const BIOLOGY_COMBINED_COUNT = 5211;
const isBiologyMayJune2026 = (q) => q.year === 2026 && q.session === 'June';

/**
 * 2021-2025 (3,441) and the 2019/2020/Feb-March-2026 extension (1,472) were finalized in the 4,913-row
 * release and must stay production/classified. The 298 May/June 2026 rows are authorized candidates
 * until --finalize, then production/classified like the rest.
 */
export function assertExactBiologyCohortSeals(runtime) {
  const base = runtime.questions.filter((q) => q.year >= 2021 && q.year <= 2025);
  const extension = runtime.questions.filter((q) => !(q.year >= 2021 && q.year <= 2025));
  const finalizedExtension = extension.filter((q) => !isBiologyMayJune2026(q));
  const mayJune = extension.filter(isBiologyMayJune2026);
  const exact = (rows, { count, idsSha256: seal }, label) => {
    if (rows.length !== count || new Set(rows.map((q) => q.id)).size !== count || idsSha256(rows) !== seal) throw new Error(`${label} cohort seal mismatch`);
  };
  exact(base, BIOLOGY_COHORTS.base2021To2025, 'Biology 2021-2025');
  exact(finalizedExtension, BIOLOGY_COHORTS.extensionFinalized, 'Biology finalized extension');
  exact(mayJune, BIOLOGY_COHORTS.mayJune2026, 'Biology May/June 2026');
  exact(extension, BIOLOGY_COHORTS.extensionThroughMayJune2026, 'Biology extension through May/June 2026');
  if (runtime.questions.length !== BIOLOGY_COMBINED_COUNT) throw new Error('Biology combined cohort seal mismatch');
  const finalized = (q) => q.publicationStatus === 'production' && q.classificationReviewStatus === 'classified';
  if ([...base, ...finalizedExtension].some((q) => !finalized(q))) throw new Error('Biology finalized cohort state mismatch');
  const released = runtime.runtimeArtifact?.assetVerification === 'verified_readback';
  if (mayJune.some((q) => (released ? !finalized(q) : (q.publicationStatus !== 'authorized_production_candidate'
    || q.classificationReviewStatus !== 'candidate_not_approved')))) throw new Error('Biology May/June 2026 cohort state mismatch');
}

export async function buildReleaseManifest({ bank, runtimePath, sourceRoot }) {
  const config = RELEASE_BANKS[bank];
  if (!config) throw new Error(`Unknown release bank: ${bank}`);
  const runtime = JSON.parse(await readFile(runtimePath, 'utf8'));
  if (runtime.runtimeArtifact?.originalCandidateRuntimeSha256 !== config.originalCandidateRuntimeSha256) {
    throw new Error(`${bank} original candidate runtime seal mismatch`);
  }
  if (bank === 'igcse-economics-0455' && (runtime.questions?.length ?? 0) === ECONOMICS_COMBINED_COUNT) assertExactCohortSeals(runtime);
  if (bank === 'igcse-biology-0610' && (runtime.questions?.length ?? 0) === BIOLOGY_COMBINED_COUNT) assertExactBiologyCohortSeals(runtime);
  assertContentSealedCandidate(bank, runtime);
  const actualRuntimeSha = runtimeSha256(runtime);
  if (runtime.runtimeArtifact?.runtimeSha256 !== actualRuntimeSha) {
    throw new Error(`${bank} production runtime SHA256 mismatch: expected ${runtime.runtimeArtifact?.runtimeSha256}, got ${actualRuntimeSha}`);
  }

  const canonicalRoot = await realpath(sourceRoot);
  let coordinatedLanes = null;
  if (bank === 'igcse-coordinated-sciences-0654') {
    coordinatedLanes = new Map();
    for (const lane of ['base', 'extension-2020']) {
      const laneManifest = JSON.parse(await readFile(resolve(canonicalRoot, `data/segmentation/repair-ms-closure-v1/build-a/${lane}/full-manifest.json`), 'utf8'));
      for (const paperId of Object.keys(laneManifest.papers ?? {})) coordinatedLanes.set(paperId, lane);
    }
    // The 2026 lane (feat/2026-acquisition) cuts row-owned crops in its own segmentation folder.
    if (runtime.runtimeArtifact?.extension2026) {
      const laneManifest = JSON.parse(await readFile(resolve(canonicalRoot, 'data/segmentation/full-extension-2026/full-manifest.json'), 'utf8'));
      for (const paperId of Object.keys(laneManifest.papers ?? {})) {
        if (coordinatedLanes.has(paperId)) throw new Error(`Co-ordinated Sciences paper in two source lanes: ${paperId}`);
        coordinatedLanes.set(paperId, 'full-extension-2026');
      }
    }
  }
  const files = new Map();
  for (const question of runtime.questions ?? []) {
    for (const reference of references(question)) {
      validateObjectKey(`${bank}/${reference}`);
      if (files.has(reference)) continue;
      const relativeSource = sourceRelativePath(bank, reference, coordinatedLanes?.get(paperFromReference(reference)));
      const candidates = bank === 'igcse-chemistry-0620'
        ? [relativeSource, relativeSource.replace('full-extension/', 'full/')]
        : [relativeSource];
      let candidate;
      let resolved;
      for (const relative of candidates) {
        const possible = resolve(canonicalRoot, relative);
        if (!possible.startsWith(`${canonicalRoot}${sep}`)) throw new Error(`Asset escapes source root: ${reference}`);
        try {
          resolved = await realpath(possible);
          candidate = possible;
          break;
        } catch {}
      }
      if (!candidate || !resolved) throw new Error(`Missing referenced asset: ${reference}`);
      if (resolved !== candidate) throw new Error(`Symlinked asset rejected: ${reference}`);
      const metadata = await stat(resolved);
      if (!metadata.isFile()) throw new Error(`Referenced asset is not a file: ${reference}`);
      const bytes = await readFile(resolved);
      files.set(reference, { sourcePath: resolved, size: metadata.size, sha256: verifySha256(bytes) });
    }
  }
  return createRuntimeReferenceManifest(bank, runtime, files);
}

async function remoteHash(client, bucket, asset) {
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: asset.objectKey }));
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of response.Body) {
    hash.update(chunk);
    size += chunk.length;
  }
  if (size !== asset.size) throw new Error(`Remote size mismatch: ${asset.objectKey}`);
  const actual = hash.digest('hex');
  if (actual !== asset.sha256) throw new Error(`Remote SHA256 mismatch: ${asset.objectKey}`);
  return actual;
}

async function runConcurrent(items, concurrency, worker) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });
  await Promise.all(workers);
}

export async function verifyRelease({ client, bucket, manifest, onProgress = () => {}, concurrency = 32 }) {
  const completed = new Set();
  let checkpoint = Promise.resolve();
  await runConcurrent(manifest.assets, concurrency, async (asset) => {
    await remoteHash(client, bucket, asset);
    completed.add(asset.objectKey);
    if (completed.size % 100 === 0 || completed.size === manifest.assets.length) {
      const snapshot = [...completed].sort();
      checkpoint = checkpoint.then(() => onProgress(snapshot));
      await checkpoint;
    }
  });
  await checkpoint;
  return {
    schemaVersion: 'igcse-upload-receipt-v1',
    bank: manifest.bank,
    storageState: 'verified_readback',
    assetManifestSha256: manifestSha256(manifest),
    completed: [...completed].sort(),
    failed: [],
  };
}

export async function uploadRelease({ client, bucket, manifest, receipt = {}, onReceipt = () => {}, concurrency = 32 }) {
  const completed = new Set(receipt.completed ?? []);
  const failed = [];
  let checkpoint = Promise.resolve();
  const persist = async (force = false) => {
    if (!force && completed.size % 100 !== 0) return;
    const snapshot = {
      schemaVersion: 'igcse-upload-receipt-v1',
      bank: manifest.bank,
      completed: [...completed].sort(),
      failed: [...failed],
    };
    checkpoint = checkpoint.then(() => onReceipt(snapshot));
    await checkpoint;
  };

  await runConcurrent(manifest.assets.filter((asset) => !completed.has(asset.objectKey)), concurrency, async (asset) => {
    try {
      await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: asset.objectKey,
        Body: await readFile(asset.sourcePath),
        ContentLength: asset.size,
        ContentType: asset.contentType,
        CacheControl: 'private, max-age=31536000, immutable',
        IfNoneMatch: '*',
      }));
      completed.add(asset.objectKey);
      await persist();
    } catch (error) {
      if (error?.$metadata?.httpStatusCode === 412 || error?.name === 'PreconditionFailed') {
        await remoteHash(client, bucket, asset);
        completed.add(asset.objectKey);
        await persist();
        return;
      }
      failed.push({ objectKey: asset.objectKey, error: String(error) });
      await persist(true);
      throw error;
    }
  });
  await persist(true);
  return verifyRelease({ client, bucket, manifest, concurrency, onProgress: async (verified) => {
    await onReceipt({ schemaVersion: 'igcse-upload-receipt-v1', bank: manifest.bank, completed: verified, failed: [] });
  } });
}

function makeR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) throw new Error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY are required');
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

async function runCli() {
  const mode = process.argv[2];
  const bank = process.argv[3];
  const config = RELEASE_BANKS[bank];
  if (!['--dry-run', '--upload', '--final-readback'].includes(mode) || !config) {
    throw new Error(`Usage: igcse-release.mjs --dry-run|--upload|--final-readback <${Object.keys(RELEASE_BANKS).join('|')}>`);
  }
  const repo = resolve(import.meta.dirname, '..');
  const runtimePath = resolve(repo, 'src/data/production', `${bank}.json`);
  const sourceRoot = process.env[config.sourceRootEnv];
  if (!sourceRoot) throw new Error(`${config.sourceRootEnv} is required`);
  const manifest = await buildReleaseManifest({ bank, runtimePath, sourceRoot });
  const storageDir = resolve(repo, 'data/storage');
  const manifestPath = resolve(storageDir, `${bank}.manifest.json`);
  const receiptPath = resolve(storageDir, `${bank}.receipt.json`);
  await mkdir(storageDir, { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  if (mode === '--dry-run') {
    console.log(`${bank}: ${manifest.assets.length} referenced WebP objects; manifest=${manifestPath}`);
    return;
  }
  const bucket = process.env.R2_BUCKET_NAME ?? 'pastpaperprep-assets';
  const client = makeR2Client();
  let receipt = {};
  try { receipt = JSON.parse(await readFile(receiptPath, 'utf8')); } catch {}
  const persist = (value) => writeFile(receiptPath, `${JSON.stringify(value, null, 2)}\n`);
  const result = mode === '--upload'
    ? await uploadRelease({ client, bucket, manifest, receipt, onReceipt: persist })
    : await verifyRelease({ client, bucket, manifest, onProgress: async (completed) => persist({ schemaVersion: 'igcse-upload-receipt-v1', bank, completed, failed: [] }) });
  await persist(result);
  console.log(`${bank}: ${result.storageState}; ${result.completed.length}/${manifest.assets.length} objects verified`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

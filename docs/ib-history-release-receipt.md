# IB History HL and SL: release receipt (16 December 2026)

The owner approved the private R2 upload and the free-bucket copy for the History banks (overnight instruction of 15–16 December 2026). The billing migration was applied to production on 20 December 2026, with the owner's direct approval, second of three after IB Psychology's. The merge waits for the release PR.

## Source
- Workspace: `ib-history-topic-practice` at commit 126923e (local git, not pushed).
- Papers: IB Docs and papers.xtremepape.rs, May 2017 to May 2026. That is 18 sessions, because there was no May 2020 exam. 143 source papers.
- Time-zone repeats: a question printed in more than one time zone is one question. Its other printings are in `alsoIn` (785 HL, 173 SL), so the year, session and time-zone filters find it under every paper it was printed in. This merged 5 later papers completely, so HL has 138 papers.
- Held: none. All 3,703 segmented questions are labelled and served.
- Rights: user-attested (`user_attested_rights_authorized`).
- Free years: 2017 and 2018 (May and November of each).
- Reduced sessions: May 2021 to November 2022 were reduced exams. Their Paper 2 has one question per topic and their Paper 3 has two per section. The banks show them as printed.
- 54 Paper 1 source booklets contain IB's own "Removed for copyright reasons" boxes. They are shown as printed.

## Banks
| Bank | Questions | Papers | Crops | Bytes | Candidate | Finalized runtime |
|---|---:|---:|---:|---:|---|---|
| ib-history-hl | 3,703 | 138 | 8,065 | 151,107,304 | `e227903e…` | `e187cab1800eadea025281f72b26bfc691af8c5e5bab7c08b7838ac9a502bfd3` |
| ib-history-sl | 931 | 49 | 2,389 | 64,437,542 | `5ff7b343…` | `3b8a30d9913e979efc1953e52bd8367b816e0ff55c6b7ae7c40505194770b753` |

Finalized content seals (`finalizedContentSha256`):
- HL `c1141c4f24d8388254440dae21680575858518a2341e7228e26f43ec981310ce`
- SL `a1add0700fc905354de7aca25ccd942cf765116aa624bdf0969e82270bb7f42e`

### Questions by paper
| | P1 | P2 | P3 Africa & Middle East | P3 Americas | P3 Asia & Oceania | P3 Europe |
|---|---:|---:|---:|---:|---:|---:|
| HL | 360 | 571 | 656 | 736 | 662 | 718 |
| SL | 360 | 571 | — | — | — | — |

### Questions by year
| | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| HL | 376 | 388 | 387 | 188 | 388 | 388 | 396 | 439 | 482 | 271 |
| SL | 88 | 100 | 99 | 44 | 100 | 100 | 108 | 115 | 114 | 63 |

2020 has November only. 2026 has May only.

## Topics and labels
- The tree follows the History guide (first assessment 2017; 2020 update). Each paper is shown as a topic group:
  - Paper 1: 5 prescribed subjects, each with 2 case studies and 3 groups.
  - Paper 2: 12 world history topics, each with 3 groups.
  - Paper 3 (HL only): 4 regions, each with 18 sections.
  - That gives 138 official sections.
- Two named earlier-syllabus filters hold the questions on sections the guide has since dropped:
  - "Impact of the world wars on South-East Asia", under Asia and Oceania (4 questions: 3 on the dropped section alone, and 1 that spans it and a current section, so it carries both labels);
  - "The Reformation (1517–1572)", under Europe (2 questions).
- Paper 1 and Paper 3 labels come from the paper itself. Paper 1 prints its prescribed subject and case-study focus. Paper 3 prints its region and section heading. 3,132 questions are labelled this way.
- Paper 2 essays (571) were classified to their group within the printed topic:
  - A Sonnet primary pass, with a blind second pass on a representative sample (59/60 agreed) and on the doubtful set (38/45).
  - A Drex check of every primary (560/571 agreed).
  - Adjudication of all 16 disagreements.
  - 41 Paper 2 questions carry a secondary group.
- Every shown section carries at least one question. HL shows 140 sections; SL shows 66.

## Marking display
- Paper 1 questions 1a, 1b and 2 show their mark-scheme points.
- Paper 1 questions 3 and 4, and every Paper 2 and Paper 3 essay, show their own indicative content followed by the paper's generic markbands.
- Each Paper 1 question shows its source booklet (stored once per booklet and shared). The source text is also carried as accessible text.

## Private storage (bucket `pastpaperprep-assets`)
- Upload method: create-only through the temporary `ppp-asset-upload` Worker (R2 checks the SHA-256 on put). Each object was then read back and re-hashed. The Worker was deleted afterwards and confirmed gone (404).
- Results: 8,065 of 8,065 (HL) and 2,389 of 2,389 (SL) verified. 0 failed, 0 existed before.
- Logs: `docs/ib-history-{hl,sl}-r2-upload-log.jsonl`. Receipts: `data/storage/ib-history-{hl,sl}.receipt.json`.
- Log hashes: HL `8f97f49d976c107f6645919efa4efa7415801f9cb4972983e345b831e7596f0c`, SL `4ace82ef6f4597f6dfeca2e56af02e4e3005dd5a5c072e6d6c60beaa764be026`.
- Asset manifest hashes: HL `f4000524ceb0342bc41be1c77a69c3f1297e0875f252a2cacf8fa131258348c1`, SL `ee1eb6f76282b233b8a994a105349500eac17afc8ca43b19ddc0ee4dad751c04`.
- Both runtimes were finalized with `node scripts/generate-igcse-release.mjs --finalize <bank>`, and `pendingStorage` was removed from both catalog entries.

## Free bucket (`free.pastpaperprep.com`)
- 2,160 of 2,160 free-year crops were copied and verified by a public fetch and re-hash (HL 1,671, SL 489). 0 failed.
- The free set covers 764 HL and 188 SL questions.
- The `ppp-free-copy` Worker was deleted and confirmed gone (404).
- The first copy attempt got a 403 straight after deploy, before the Worker's secret had propagated. Nothing was written. The retry copied all 2,160.
- Copy log SHA-256 `96a8ff909cfd4f8375f2916d3aa329cc0c1d0386a53d42c763b3c2dfc2a7d5f4`; verify log SHA-256 `a4544b159bf92a11ba41c1fcf1c2e421f52d994b3e3c564abec2a7afc039e5da`.
- No free object is shared with a paid question.
- Image sizes: all 8,065 HL and 2,389 SL crops are sized. The free ones were read from the bucket and cross-checked against the local copies.

## Billing migration (applied 20 December 2026)
- File: `supabase/migrations/20261216010000_ib_history_release.sql` (SHA-256 `be790eb79fe2d45d52c59e8e7284f88035a5b4c0ab2fbbcab0e208c571959142`).
  - Its version comes after IB Psychology's `20261216000000_ib_psychology_release.sql` (PR #681); two migrations can't share a version.
- It copies every object from its latest definition, Psychology's migration, and adds `bank_ib_history_hl` / `bank_ib_history_sl` and `ib-history-hl` / `ib-history-sl` straight after IB Psychology SL in all ten lists:
  - products_known_id, confirm_addon_billing_checkout, confirm_billing_checkout, is_valid_custom_bank_ids;
  - saved_questions_bank, attempts_bank, stripe_subscriptions_product, stripe_price_catalog_product_id_check;
  - apply_stripe_subscription_event, practice_results_bank.
- The Psychology ids stay in every list. So applying the two migrations in version order is safe, and applying this one alone is harmless: the Psychology ids are only allowed values, and their products are inserted by Psychology's own migration.
  - Apply them in version order. If Psychology's were applied after this one, it would drop History from the lists.
- It inserts only the two History products, and copies the three generic `bank_igcse` price rows for each. It creates or changes no Stripe object.

## Review fixes (20 December 2026)
- **Time-zone filter.** Repeats were findable only under their first time zone. The generator now writes each question's other printings as `alsoIn`. The runtime loader and the static index both carry it, and the static index uses a row's own `alsoIn` before CBSE's alias-derived sets. A test drives every printing (HL 4,488, SL 1,104) through the committed static index and the bank's real filter.
- **One wrong merge.** May 2019 Paper 2 prints the same sentence as Q1 (Topic 1) and Q7 (Topic 4) in both time zones, and the text-only dedupe attached TZ2 Q7 to TZ1 Q1. A pinned correction in the generator moves that printing to TZ1 Q7. A new check requires every repeat to keep its printed number, and no other repeat breaks it.
- **Paper 3 PDF labels** name the region, for example "2026 May · Paper 3 (Europe) · TZ1 · Q1", so the four regional papers' labels are distinct.
- **Storage unchanged.** The metadata change moved both candidate seals (HL `bfcc6d1a…` → `e227903e…`, SL `5a9c8a9d…` → `5ff7b343…`). The storage prefixes keep the first candidate's name, as IB Business Management's did. Every manifest object key, hash and size is identical. Both receipts were re-sealed offline from the **unchanged** upload logs (same log SHA-256, every row re-checked against the manifest), and both runtimes were re-finalized. No object was uploaded, replaced or deleted.

## Billing migration applied (20 December 2026)
- Applied to production with the owner's direct approval, through the linked Supabase CLI (`db query --linked -f`).
  - It ran as one transaction, with the history row inserted inside it: `20261216010000 ib_history_release`, with the file's SQL as its one statement (file SHA-256 `be790eb79fe2d45d52c59e8e7284f88035a5b4c0ab2fbbcab0e208c571959142`, unchanged since review).
  - Production was on `20261216000000 ib_psychology_release` beforehand. No migration on main after 20261205000000 redefines any of the ten objects, so nothing newer was rolled back.
- Read back from production:
  - `bank_ib_history_hl` / `_sl` and `bank_ib_psychology_hl` / `_sl` are active, each with 3 `stripe_price_catalog` rows identical to the generic `bank_igcse` rows;
  - products_known_id, stripe_subscriptions_product, stripe_price_catalog_product_id_check, saved_questions_bank, attempts_bank, practice_results_bank, is_valid_custom_bank_ids, confirm_addon_billing_checkout, confirm_billing_checkout and apply_stripe_subscription_event each contain all four `ib-psychology-*` / `ib-history-*` ids;
  - `is_valid_custom_bank_ids` accepts History and Psychology slugs and rejects an unknown one;
  - function execute grants are unchanged: the billing functions are service_role only, and is_valid_custom_bank_ids is revoked from every role, as since 20260910000000.
- ESS's `20261216020000` goes third.
- No Stripe object was created or changed.

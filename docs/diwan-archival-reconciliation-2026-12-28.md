# Diwan archival reconciliation — 2026-12-28

## Follow-up correction — incomplete reassessment

The original Group B zero was hard-coded: no classification branch could
produce B. C therefore meant unexamined, not a substantiated contextual concern.
The original claim of completed reconciliation was too strong.

The revised manifest currently proposes A=2, B=16, C=2,034, D=26, E=0.
B comprises independently cleared public-domain records with exclusively wine
holds, recorded and current. Condemnation of drinking is not required. These
are proposals, not applied decisions or expert certification. The public-domain
restriction is a provisional scope limitation, not a policy requirement: licensed
historical witnesses must also be assessed. C is still an unfinished work queue,
not evidence sufficient to justify continued exclusion. Stratified passage
review and substantive residual reasons have not yet been completed.

Current proposed A+B impact: 18 poems and 460 verses; estimated totals 38,174
poems, 427,951 verses and 38,471 sitemap URLs. No publication changes were made.
The earlier tables below describe the original audit, not this revised manifest.

## Decision status

This is a read-only reconciliation and dry run. It makes no publication,
visibility, text, rights, attribution, recommendation, battle, educational, or
user-generated eligibility changes. Owner approval is required before applying
Group A, and separately for any later Group B decision. Group D is not eligible
for contextual restoration.

The reproducible, record-level manifest is
[`archival-reconciliation-dry-run.json`](../server/data/corpus/reports/archival-reconciliation-dry-run.json).
It contains every identifier, recorded/current signal, cause-family label,
independent-gate result, source evidence, verse count, and witness SHA-256.
Re-run it with:

```text
node server/db/reconcile-archival-backlog.js
```

The script uses `BEGIN READ ONLY`, the existing acceptance classifier, and the
completed backlog audit evidence. Cause families are review labels, not claims
that a keyword proves a poem's meaning.

## Exact review groups

| Group | Count | Status and criterion |
| --- | ---: | --- |
| A. Demonstrable screening false positives | **2** | Recommended for owner approval after the cited passage evidence and independent gates are accepted. |
| B. Authentic literary material eligible under revised policy | **0** | No record is promoted from lexical evidence alone. |
| C. Further contextual or expert review | **2,050** | Context-only records without sufficient individual passage-level evidence for restoration. |
| D. Independent source, rights, attribution, boundary, or integrity blockers | **26** | Kept separate; contextual resolution cannot restore them. |
| E. Remains unsuitable under revised policy | **0** | No unsuitability decision is inferred from a keyword or genre. |

All 2,078 contextual identifiers are in the manifest. The 26 Group D slugs are:

```text
openiti-0211abucatahiya-diwan-jk007579-ara1-00027
openiti-0507abiwardishacir-diwan-jk007598-ara1-00066
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00061
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00036
openiti-0507abiwardishacir-diwan-jk007598-ara1-00036
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00126
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00045
openiti-0507abiwardishacir-diwan-jk007598-ara1-00026
openiti-0507abiwardishacir-diwan-jk007598-ara1-00002
openiti-abu-nuwas-00067
openiti-0507abiwardishacir-diwan-jk007598-ara1-00034
openiti-0507abiwardishacir-diwan-jk007598-ara1-00019
openiti-0507abiwardishacir-diwan-jk007598-ara1-00040
openiti-mutanabbi-00006
openiti-0362sariraffa-diwan-jk007606-ara1-00055
openiti-0211abucatahiya-diwan-jk007579-ara1-00023
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00038
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00095
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00050
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00074
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00035
openiti-0507abiwardishacir-diwan-jk007598-ara1-00050
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00176
openiti-0768ibnnubatashacir-diwan-jk007636-ara1-00545
openiti-0507abiwardishacir-diwan-jk007598-ara1-00023
openiti-0296ibnmuctazz-diwan-jk007592-ara1-00077
```

Every Group D record has an `unremoved_editorial_marker` technical blocker;
three also have an unresolved boundary/integrity state. The FannOrFlop rights
investigation was not reopened.

## Recommended restoration candidates

Only Group A is recommended for approval at this stage:

| Identifier | Witness | Evidence | Integrity fingerprint |
| --- | --- | --- | --- |
| `bayanat-arwikisource-88971` | 44 verses | Bayts 17–19 explicitly negate pouring wine at a grave; the lexical hit is not a drinking scene. | `bc7d59849c68962c3230a1c8368e31db613866659cc73c4837c9102fd64fc50f` |
| `bayanat-arwikisource-65347` | 8 verses | Bayts 1–4 use the drinking image in a comparison framed by departure; the existing evidence does not establish an affirmative drinking scene. | `61acdbc2763a6064b4bb3ba1bcce0d7958a4462b9cf33b2233f3d6f92fe33503` |

Both have accepted attribution, text integrity, boundaries, source evidence,
and publication-rights evidence in the dry-run result. Approval must still be
individual and must include rationale, HTTPS evidence URL, authorizer, and the
exact witness digest required by [`archive-literary-witness.js`](../server/db/archive-literary-witness.js).

## Cause-family reconciliation

The 2,078 contextual records carry overlapping deterministic screening causes:

| Existing screening cause family | Records |
| --- | ---: |
| Classical romantic and sensual poetry signal | 1,329 |
| Historical reference to wine | 999 |
| Khamriyyat / wine-scene signal | 999 |
| Classical invective / tribal-rivalry signal | 1 |

These counts overlap and are not semantic classifications. The current screen
does not provide evidence to separate all records into classical invective,
tribal boasting, warfare, historical religion/culture, or other appropriate
literary material. Those are passage-level review questions. Preservation is
not endorsement, and no famous-authorship or popularity requirement was added.

## Dry-run publication impact

The two recommended candidates contain **52 verses** total. If the owner
approves and the existing individual archival workflow accepts both, the
estimated totals are:

| Measure | Current | After Group A only |
| --- | ---: | ---: |
| Public poem records | 38,156 | **38,158** |
| Public verses | 427,491 | **427,543** |
| Canonical sitemap URLs | 38,453 | **38,455** |

For scale only, the context-only pool is 2,052 records / 68,805 verses; that is
not a restoration recommendation. If every one were later individually
approved, the arithmetic ceiling would be 40,208 poems, 496,296 verses, and
40,505 sitemap URLs, subject to all independent gates and duplicate checks.

## Verification

- Live read-only audit reproduced **9,083** private pending records, **2,078**
  contextual records, **2,052** context-only records, and **26** additional
  blockers.
- The manifest records the exact witness digest and gate evidence for every
  contextual record; it does not rewrite original poetry.
- No restoration, duplicate, recommendation, battle, educational, or restricted
  material exposure occurred.
- Focused preservation/eligibility tests: **27 passed, 1 skipped, 0 failed**
  across the acceptance, publication-eligibility, public-Diwan, and historical
  extraction files.
- Publication preflight: **38,156 eligible, 0 ineligible published records**.
- Manifest consistency: **PASS**; all 2,078 contextual records are represented
  exactly once and A+C+D totals 2,078.
- The full package suite was also run, but has one unrelated pre-existing
  scansion-fixture mismatch (`abu-tammam-basit-sayf-001`); no scansion fixture
  was changed.

## Owner approval required

The owner must approve **Group A** as a set or as two individual decisions.
Group B has no candidates. Group C requires passage-level curator/expert
decisions before any restoration proposal. Group D requires independent source,
rights, attribution, boundary, or integrity resolution first. Group E remains
empty pending an explicit, evidence-backed unsuitability decision.

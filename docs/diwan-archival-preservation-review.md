# Diwan archival preservation and the seven Muʿallaqat

## Policy and workflow

The previous policy treated lexical cues as a sufficient reason to move
public poetry to a private queue. Whole-word matching corrected some
obvious homographs, but still confused mentions, negation, simile, and
historically contextualized content with unsuitability. The
[revised policy](./diwan-acceptance-policy.md) separates preservation
from endorsement, and lexical triage from an editor's decision. Neither
a famous name nor a genre is an exception to the rules.

[Archival review](../server/db/archive-literary-witness.js) records the
authorization, rationale, cited source and ordered-witness fingerprint.
The same transaction checks independent attribution, boundaries, rights,
and integrity and updates publication. Existing recommendation and
battle selectors are unchanged; the archival workflow grants neither
standalone nor battle eligibility. Future exercise and Minbar decisions
are separate and were not implemented.

The legacy recalibration entry point is now report-only. The public
screen no longer withdraws a public poem for contextual signals alone.
For a new or held witness, lexical signals route the work to individual
review, not exclusion. Curators should document reasons and alternatives,
then close ordinary historical-content cases without requiring the
signal to disappear. Corrupted texts, unresolved rights, and
nonliterary abuse still require independent resolution.

## Seven positions

The position authority remains the [al-Zawzanī, 1325 AH contents](https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf#page=126).
The [prior review](./diwan-final-collection-review.md) records the
contextual passage locators. Under the owner's revised direction,
historical erotic narrative, sensual description, wine, and tribal
boasting do not by themselves exclude the works. The first four restored
legacy witnesses were checked against the retained source snapshot;
their bayts were not edited. None of the linked alternative digital
versions is described as a transcription of the printed commentary.

| Position | Work | Eligible Diwan witness |
| ---: | --- | --- |
| 1 | Imruʾ al-Qays | Existing Wikisource witness, 78 bayts. |
| 2 | Ṭarafa ibn al-ʿAbd | Existing Wikisource witness, 120 bayts. |
| 3 | Zuhayr ibn Abī Sulmā | [Wikisource revision 532026](https://ar.wikisource.org/wiki/Special:PermanentLink/532026), 62 bayts; the 61-bayt excerpt remains public under its original identifier. |
| 4 | Labīd ibn Rabīʿa | [Wikisource revision 613112](https://ar.wikisource.org/wiki/Special:PermanentLink/613112), the first 88-bayt presentation. |
| 5 | ʿAmr ibn Kulthūm | Existing Wikisource witness, 103 bayts. |
| 6 | ʿAntara ibn Shaddād | Existing Wikisource witness, 75 bayts. |
| 7 | al-Ḥārith ibn Ḥilliza | Existing Bayanat witness, 85 bayts, unchanged. |

### Targeted source recovery

- **Labīd:** the pinned wikitext has two separately marked poetry
  templates: a vocalized presentation and a plain presentation, each of
  88 bayts. They match the two original extracted blocks in order. The
  one discrepant pair in the extraction maps to the actual distinct
  readings in wikitext, not a lost verse. The corrected witness follows
  the entire first template, hence its bayt 13 reading `وقرامها`.
  It removes literal MediaWiki emphasis and stretched alignment only.
  The whole second template was omitted as a parallel presentation;
  no repeated bayt *within* the chosen template was deduplicated.
  The original 176-row record remains private and unchanged.
- **Zuhayr:** the old fetcher skipped template lines starting with a
  parameter bar. The pinned template has the opening bayt on that
  line. Keeping it yielded 62 bayts; the remaining 61 align with the
  original excerpt in order. The full witness replaces the excerpt as
  the position-3 link, not as the old poem itself. The excerpt is now
  accurately classified as such; its text and identifier did not change.
- Both revision snapshots are retained in the repository:
  [Labīd](../server/data/corpus/witnesses/labid-arwikisource-613112.json)
  and [Zuhayr](../server/data/corpus/witnesses/zuhayr-arwikisource-532026.json).
  The common source registry retains Arabic Wikisource contributor
  attribution and the CC BY-SA 4.0 / public-domain historical text
  notice. The new poem records link the exact revisions, identify the
  extraction changes and preserve the source's terms. See the
  [Wikimedia reuse guidelines](https://foundation.wikimedia.org/wiki/Legal:Developer_app_guidelines).

Reproduction uses the existing database migrations and
`node server/db/publish-reviewed-muallaqat.js` to validate the pinned
inputs and inspect current coverage. `--apply` uses only the six
individually authorized witness decisions in that command. Replaying
it preserves the already reviewed records.

## Wider backlog — no publication changes

The [previous calibration](../server/data/corpus/reports/acceptance-calibration-v2-2026-12-26T04-29-37-409Z.json)
found 4,123 restorable older lexical cases in 5,308 legacy candidates;
it also newly restricted 672 then-public records. These are historical
measurements, not the current queue or a restoration recommendation.

The read-only [backlog audit](../server/db/audit-archival-backlog.js)
found **9,083** private pending records, including **2,078** with a
recorded contextual signal. **2,052** are held on context alone and
have a signal the current detector reproduces. **26** of the contextual
records also have an independent blocker. There are **7,031** total
records routed first to text/boundary resolution. Counts by individual
dimension overlap: 26 have structural failures, 7,008 have text or
boundary review states, 7,001 lack accepted attribution, and 7,001
lack cleared rights or source evidence. A review state is not a proven
defect. The detector no longer reproduces any signal on 18 formerly
contextual cases, all within the blocked group. This does not rule out
contextual false positives when the detector still fires.

### Proposed owner-review groups

1. **False positives in context.** Prioritize negation and comparisons.
   For example, in the held al-Sharīf al-Murtaḍā elegy
   (`bayanat-arwikisource-88971`, bayts 17–19) the speaker explicitly
   negates pouring wine at a grave; it is not a drinking scene. The
   al-Mutalammis example (`bayanat-arwikisource-65347`, bayts 1–4) uses
   the drinking image in a comparison framed by departure. These are
   two observed examples of overbroad passage-level interpretation,
   not proof of the prevalence across all 2,052 records.
2. **Historically appropriate literal scenes.** Examine wine and
   classical romance in the whole work before asking for owner approval.
   The praise poem attributed to ʿImād al-Dīn al-Kātib
   (`bayanat-arwikisource-95142`, bayts 10–12) juxtaposes martial and
   devotional praise with literal wine imagery; the term is present,
   but the local evidence is not enough to decide the whole poem's stance.
   Use context and, if useful, a neutral notice rather than a vocabulary ban.
3. **Independent blockers and unresolved interpretation.** Route structural
   failures to source comparison, attribution uncertainty to an edition
   review, and rights uncertainty to documented permission review. Escalate
   ambiguous and genuinely unsuitable material for human judgment.

Run the audit on the same database with its fixed ID order, record the
relevant source revision and passage locators, and submit an explicitly
reviewed list before any wider change. The 2,052 is the potentially
affected pool, not a count of approved or proven inappropriate holds.

## Verification and counts

| Measure | Previous | Verified now |
| --- | ---: | ---: |
| Public poem records | 38,150 | 38,156 |
| Public bayts/verse units | 426,965 | 427,491 |
| Public complete / excerpt records | 36,440 / 1,710 | 36,445 / 1,711 |
| Public poet profiles | 281 | 281 |
| Muʿallaqat covered positions | 2 of 7 | 7 of 7 |
| Canonical sitemap URLs | 38,447 | 38,453 |

The increase is four restored records and two new source witnesses
(526 public verses); the old Zuhayr excerpt's correction only moves it
between completeness buckets. The sitemap check parsed all 19 child
maps and found all six new canonical poem URLs exactly once. Publication
preflight found 38,156 eligible and zero ineligible published records.
The focused suite covers private/restricted and source-revoked records,
archive decisions, excerpt versus full witnesses, sitemap inclusion and
random/battle isolation.

To distinguish membership from rewriting, a text-only aggregate hash
was calculated over ordered `[verse_order, unit_type, sadr, ajuz, text]`
rows per poem and then over the per-poem hashes in UUID order. Excluding
the six ledger entries (reconstructed baseline) gives
`d028291f332e2e44b6b4547b4fa11c78`; including them gives
`be395104a639cd239c8165394bbd5d3c`. The corresponding source-locator
fingerprints over `[corpus_slug, source_url, source_edition]` are
`c447d45f9f5592868405f9e861254962` and
`e4b0e6c510a28fea95caa8c37a33cb4d`. These are reconstructed inclusion
comparisons, not claims about a separately retained pre-change fingerprint.
The four unchanged witnesses were checked against their original saved
halves; SHA-256 per archived witness is in the review ledger.

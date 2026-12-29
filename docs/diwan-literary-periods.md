# Diwan literary periods and historical discovery

## Classification decisions

The [existing metadata audit](./diwan-performance.md) and the
[catalogue vocabulary](../server/db/migrations/002_reference_data.sql) remain
authoritative for stored classifications. The discovery UI separates
historical and dynasty-associated labels, the Andalusian regional tradition,
and Nahda as a cultural and literary movement. A related link suggests a
comparison; it does not imply that one classification succeeds or contains
another. No period assignments, dates, source records, or poet identities
were changed.

The period pages match the **exact stored poem classification**. The old
API's broader filters are unchanged; in particular, the canonical
`modern` page does not include poems assigned to `nahda`, although the API
can browse both as a broad modern category. Poet directories count distinct
eligible profiles represented by poems in that classification, not just
profiles whose primary period matches. The same profile can appear on
more than one directory. There are 17 such profiles in the current data.
5,354 poems have a stored classification different from their profile's
period; this comparison is not evidence of a mistake or of a poem's date.

The earlier audit's two examples remain relevant: the legacy Zuhayr
profile lacked a primary period while the poem was already pre-Islamic;
al-Ruṣāfī's linked profiles retain Nahda and Modern source assignments.
Identity links do not collapse or overwrite either classification.

| Slug | Canonical Arabic label | Public poems | Represented profiles |
| --- | --- | ---: | ---: |
| `pre_islamic` | الجاهلي | 1,174 | 36 |
| `islamic` | صدر الإسلام | 783 | 16 |
| `umayyad` | الأموي | 3,138 | 34 |
| `abbasid` | العباسي | 18,535 | 103 |
| `andalusian` | الأندلسي | 1,802 | 21 |
| `mamluk` | المملوكي | 2,890 | 8 |
| `ottoman` | العثماني | 1,727 | 11 |
| `nahda` | عصر النهضة | 5,095 | 39 |
| `modern` | الحديث | 3,006 | 30 |

Unknown classifications are not presented as literary categories.
Contemporary has no eligible works in this snapshot, and no historical
introduction is published for that label.

## Historical material

The [editorial catalogue](../server/lib/diwanPeriods.js) contains nine
short cited contexts, including separate literary notes for Umayyad
poetry, Andalusian forms and Nahda, and a sourced note on Modern forms.

- Early period references: [Cambridge's early Arabic literature volume](https://www.cambridge.org/core/books/arabic-literature-to-the-end-of-the-umayyad-period/D1D6E2D4D6F36EBC849CE1BBC9C0BB20)
  and [Jayyusi's chapter on Umayyad poetry](https://www.cambridge.org/core/books/abs/arabic-literature-to-the-end-of-the-umayyad-period/umayyad-poetry/EC7DAA3CE168312E717C6A071060B0E2).
- Dynastic context: [Metropolitan Museum of Art chronology](https://www.metmuseum.org/learn/educators/curriculum-resources/art-of-the-islamic-world/introduction/chronology)
  and the [Cambridge History of Arabic Literature](https://www.cambridge.org/core/series/cambridge-history-of-arabic-literature/FB07B6179636DC6D968A127B7B20B80B).
- Regional forms: Cambridge entries on the [qaṣīda](https://www.cambridge.org/core/books/abs/literature-of-alandalus/qasida/C8C228DFAA4B09773A7C6AAD9AF7DDEF)
  and [muwashshaḥ](https://www.cambridge.org/core/books/abs/literature-of-alandalus/muwashshah/701AD3E11076A030B662BB8D2E9C63EE).
- Renewal and modern poetic practice: Cambridge chapters on [revival](https://www.cambridge.org/core/books/abs/modern-arabic-literature/revival/84F72DF0036499E4F7E4161853AB12A8)
  and [Modernists](https://www.cambridge.org/core/books/abs/modern-arabic-literature/poetry-the-modernists/5C322417E40065BB2B45B5E2E1D2075C).

Political dates provide context, not literary cutoff rules. Fuller
Mamluk and Ottoman descriptions of poetic forms, region-specific dates,
individual poem dating and further evidence for conflicting assignments
remain editorial gaps. Do not backfill those gaps from the catalogue
labels or publish a general introduction without suitable references.

## Pages and publication

- `/diwan/periods` is the grouped directory. Each
  `/diwan/periods/<slug>` has canonical metadata, breadcrumbs, supported
  historical context, comparison links and a 25-poem page.
- The `?view=poets` tab lists 36 eligible profiles per page. Both modes
  have crawlable pagination. The GET search uses names in the poet tab
  and title, poet name, or opening verse in the poem tab. The existing
  full-corpus verse search remains separate in the interactive collection.
  Filtered result URLs are noindex and are never put in the sitemap.
- Poet profiles link to represented periods, poems link to their exact
  stored classification, and related classification links are omitted
  when no corresponding works are public. The historical notes serve
  literary discovery, not structured lessons or exercises.
- The index now includes `/sitemap-periods.xml`, containing the directory
  and nine eligible primary period URLs. An XML crawl verified **38,442
  distinct URLs** across 18 child files. Counts, related links, and
  sitemap membership are live under the existing public-only gate, with
  no persisted index to invalidate. Indexing is still opt-in on production.

This adds no migration, corpus write, or client download of the full
library. Detail pages issue a period summary query and one filtered,
paginated query using the existing indexes and search. The grouped entry
page uses one existing period aggregation. No per-result queries are
issued by the server.

## Verification

Browser checks at 1,280 and 390 px verified the search layout and
navigation. With JavaScript disabled, browsing from the period directory
through the Andalusian period, a poet and a poem worked, as did
submitting an Abbasid opening-verse search. Database-backed tests
compare period totals against the existing publication predicate and
verify that source revocation removes the last eligible period page
and sitemap entry. Existing opening-verse and full-verse search remain
under their previous interfaces.

### Local HTTP performance

Windows, Node.js 20 and PostgreSQL 18, using the published corpus and
uncompressed loopback HTTP. The [benchmark harness](../server/db/benchmark-diwan.js)
ran 30 serial samples per scenario and two 20-sample mixed bursts with
eight workers. **All 350 sampled requests succeeded** in the final run.

| Scenario | Serial median / p95 (ms) | First mixed median / p95 (ms) | Warm mixed median / p95 (ms) | Bytes |
| --- | ---: | ---: | ---: | ---: |
| Period directory | 50.91 / 90.10 | 205.64 / 449.41 | 158.73 / 322.07 | 3,608 |
| Abbasid poems | 30.47 / 54.79 | 149.57 / 275.86 | 108.63 / 223.36 | 10,553 |
| Abbasid poems, page 20 | 30.76 / 87.34 | 170.67 / 449.54 | 112.95 / 164.07 | 9,923 |
| Abbasid poets | 34.24 / 56.05 | 124.83 / 451.63 | 110.25 / 165.87 | 10,062 |
| Abbasid opening-verse search | 34.75 / 56.12 | 125.94 / 333.11 | 120.30 / 273.77 | 9,436 |

Four warm scenarios met the 300 ms target. The directory was above it
in the final run and below it in the preliminary run (293 ms warm p95).
It remains the broadest exact aggregation; no stale cache was added to
meet the target. The first burst remains sensitive to connection startup
and concurrency. These measurements are not production response-time
guarantees.

```powershell
node server/db/benchmark-diwan.js --period-pages --warm-pool
$env:DIWAN_SEARCH_TEST_LOCAL='true'
node --test tests/diwanPublic.test.js tests/diwanVerseSearch.test.js tests/diwan.test.js tests/publicationEligibility.test.js
npm run db:publication-preflight
```

The next collection feature should start with independently documented
editions or anthologies, stable collection IDs, and explicit provenance
for membership. Reuse the live publication gate and never infer
membership from a period, date, poet, or similarity alone.

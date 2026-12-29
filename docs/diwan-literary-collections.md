# Diwan literary collections

## Pilot: the seven Muʿallaqat in al-Zawzanī’s commentary

The pilot follows a single historical witness: al-Zawzanī’s *Sharḥ
al-Muʿallaqāt al-Sabʿ*, Dār Saʿādat, 1325 AH, in the
[American University of Beirut copy](https://sites.dlib.nyu.edu/viewer/books/aub_aco000179/display?lang=ar).
Its [printed table of contents, p. 118](https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf#page=126)
establishes the seven positions below. Al-Zawzanī is credited as the
commentator, not as the compiler of every Muʿallaqat tradition. Neither
the order nor the membership is extended using other anthologies.

| Order | Poet in the historical edition | Printed page | Public witness in Diwan |
| ---: | --- | ---: | --- |
| 1 | امرؤ القيس | 2 | No verified eligible link |
| 2 | طرفة بن العبد | 30 | No verified eligible link |
| 3 | زهير بن أبي سلمى | 49 | Excerpt, 61 verses |
| 4 | لبيد بن ربيعة | 62 | No verified eligible link |
| 5 | عمرو بن كلثوم | 83 | No verified eligible link |
| 6 | عنترة بن شداد | 94 | No verified eligible link |
| 7 | الحارث بن حلزة | 107 | Complete in its Diwan edition, 85 verses |

- **Zuhayr:** the eligible Arabic Wikisource witness starts at the
  second verse in [the commentary](https://app.turath.io/book/11253?page=143),
  after the opening verse on [the scanned page](https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf#page=57).
  The historical member is complete; Diwan’s witness is displayed as an
  excerpt in this collection. Its original corpus classification was not changed.
  The closing verse is also attested in the [Columbia facsimile, p. 95](https://mc.dlib.nyu.edu/files/books/columbia_aco000610/columbia_aco000610_lo.pdf#page=101).
- **Al-Ḥārith:** the opening bayt matches [the commentary](https://turath.io/book/11253?page=290)
  and [the scanned page](https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf#page=115).
  The linked Bayanat witness retains Arabic Wikisource revision 436147
  and the corpus’s complete classification. Two later bayts (Diwan
  positions 59 and 61) are also attested, with wording variants, in the
  [Columbia facsimile, p. 140](https://mc.dlib.nyu.edu/files/books/columbia_aco000610/columbia_aco000610_lo.pdf#page=146).
  It is not presented as a transcription of the historical print. The
  Columbia facsimile corroborates poem identity only; it does not govern
  this collection's order or membership.
- The other five positions are documented in the print but have no
  verified public witness link. Pending legacy candidates remain pending;
  Labīd’s candidate also needs review for markup and possible repetitions.
  Incipit quotations and other poems by the same poets were not treated
  as membership. Nothing was copied in or newly accepted.

## Model and publication

The [additive migration](../server/db/migrations/013_literary_collections.sql)
defines a UUID and stable slug for each edition-specific collection. Four
types distinguish historical collections, historical anthologies, collected
works, and future editorial selections. The many-to-many table links
canonical poem and source IDs with review status, optionally ranked source
order, historical member form, Diwan witness form, reference, locator,
comparison link, evidence, and review notes. Multiple collections can cite
the same poem; each supplies its own evidence and scope.

The [collection repository](../server/repositories/diwanCollectionRepository.js)
uses indexed membership lookups with the shared poem publication
predicate and exact source ID. Available totals, search, reverse links,
and sitemap entries reflect current eligibility; documented counts are
independent bibliographic facts. Collections with no eligible witnesses
do not appear in the directory or sitemap and return 404. Existing API
payloads and permanent poem URLs are unchanged.

- `/diwan/collections` and `/diwan/collections/muallaqat-al-zawzani`
  are server-rendered Arabic RTL pages. The pilot links to canonical
  poems, poets, and the pre-Islamic period; all three link back.
- Collection detail has pagination, title/poet filtering and citations.
  Unfiltered pages use the existing canonical/SEO infrastructure, now
  with collection structured data. Search URLs are noindex. Production
  indexing remains opt-in; preview disables sitemap access.
- `/sitemap-collections.xml` is live. A loopback verification with a test
  public origin parsed 19 child sitemaps and 38,444 distinct canonical
  URLs, up by the directory and pilot detail page.

To install on an existing corpus, apply the regular migrations with
`node server/db/migrate.js`, then run `node server/db/seed-diwan-collections.js`.
The [pilot seed](../server/db/seed-diwan-collections.js) checks the target
database and verified source witness before linking it; it never rewrites
existing poems or reviews. An unavailable or changed witness is reported,
not substituted with a title match.

## Performance and verification

Reproduce with `node server/db/benchmark-diwan.js --collection-pages --warm-pool`.
Windows x64, Node 20.16.0, PostgreSQL 18.2, 38,150 public poems, 426,965
verses, 281 profiles. Loopback HTTP; pool max 10; eight mixed workers.
Latencies are median / p95 in ms. Payloads are uncompressed median bytes.

| Scenario | First touch | Serial | Initial mixed | Repeated warm mixed | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Directory | 155.68 | 11.23 / 31.08 | 23.79 / 56.96 | 15.09 / 22.37 | 2,221 |
| Pilot detail | 28.55 | 13.34 / 36.75 | 32.77 / 543.48 | 16.62 / 23.64 | 6,187 |
| Pilot detail filtered by poet | 19.74 | 15.07 / 31.81 | 30.50 / 513.52 | 15.62 / 24.29 | 5,299 |

The serial and mixed runs had zero errors across 210 requests, plus
three first-touch requests. The initial mixed detail outliers coincided
with new-client acquisition of about 398–409 ms; the SQL round-trip p95
in those runs was 102–114 ms. PostgreSQL plan execution measurements
were 0.71 / 1.71 / 3.46 ms for directory / detail / filtered detail.
The warm pilot meets the 300 ms target; the initial connection expansion
does not. This measures one small collection, not large anthologies.
The previous period directory’s 322 ms mixed p95 is a minor watch item;
it was not rebenchmarked or retuned in this pass.

The focused suite passed 19 tests with no skips, including database-backed
checks for overlapping memberships, an anthology excerpt linked to an
otherwise complete poem, pending review and source revocation, live
sitemaps, preview isolation, and existing poem, poet, period and verse
search behavior. Publication preflight found all 38,150 published poems
eligible and zero ineligible. Browser checks at 1,280 and 390 px with
JavaScript disabled covered directory, pilot, poem, poet, period, and
title/poet search navigation.

For the next collection, assess one specific edition of Abū Tammām’s
*Ḥamāsa* or *al-Mufaḍḍaliyyāt* against existing eligible texts. Start with
individually corroborated excerpts and record the anthology’s actual
boundaries; shared attribution or a matching title is not sufficient.

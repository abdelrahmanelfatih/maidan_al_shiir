# Diwan collection coverage and historical anthologies

## Muʿallaqat audit

The [al-Zawzanī pilot](./diwan-literary-collections.md) still follows the
[1325 AH Dār Saʿādat contents](https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf#page=126)
without combining versions. The audit checked legacy Wikisource records,
available alternate titles and incipit fragments (including non-opening
positions), the source and poem publication fields, and persisted acceptance
reason codes. Matching an incipit and attribution can identify the literary
work without identifying the precise edition or proving completeness.

| Position | Poet | Witness and resolution |
| ---: | --- | --- |
| 1 | Imruʾ al-Qays | Legacy Wikisource, 78 bayts, matching *Qifā nabki … wa-manzili* incipit. The legacy witness and matching ten-bayt FannOrFlop excerpt are private and pending. Legacy hold: `sensitive_explicit_sexual`. The *wa-ʿirfāni* incipit is not a substitute. |
| 2 | Ṭarafa ibn al-ʿAbd | Legacy Wikisource, 120 bayts, matching *Li-Khawlata aṭlālun*. The legacy witness and matching ten-bayt FannOrFlop excerpt are private and pending. Legacy hold: `sensitive_explicit_sexual`. |
| 3 | Zuhayr ibn Abī Sulmā | Linked as a 61-bayt alternative **excerpt**: the Wikisource witness starts at the commentary’s second bayt. A separate FannOrFlop opening excerpt is pending. The underlying corpus classification was not rewritten. |
| 4 | Labīd ibn Rabīʿa | Legacy Wikisource, 176 stored rows, a matching incipit with markup and 87 normalized repetitions beyond the first occurrence. Private and pending on `sensitive_explicit_sexual` and `sensitive_wine`; the matching ten-bayt FannOrFlop excerpt is also pending. No reliable full-text claim is made. |
| 5 | ʿAmr ibn Kulthūm | Legacy Wikisource, 103 bayts, matching *Alā hubbī bi-ṣaḥniki*. The legacy witness and matching ten-bayt FannOrFlop excerpt are private and pending. Legacy hold: `sensitive_explicit_sexual`. |
| 6 | ʿAntara ibn Shaddād | Legacy Wikisource, 75 bayts, matching *Hal ghādara al-shuʿarāʾu*. The legacy witness and matching ten-bayt FannOrFlop excerpt are private and pending. Legacy holds: `sensitive_explicit_sexual` and `sensitive_wine`. |
| 7 | al-Ḥārith ibn Ḥilliza | Linked as an alternative Bayanat/Wikisource witness, revision 436147, complete in its own catalogue (85 bayts). The legacy acquisition plan named a separate slug, but there is no row under that slug. The qualifying witness is not an exact transcription of the historical print. |

These are existing reasons for review, not new judgments about the poems.
No alternate candidate passed both work identification and public access for
positions 1, 2, 4, 5, or 6; no membership or acceptance changes were made
to this collection.

## Ḥamāsa pilot

Abū Tammām compiled the selections; Abū ʿAlī al-Marzūqī wrote the commentary.
The one selected edition is [Ghurayd al-Shaykh’s edition, Dār al-Kutub
al-ʿIlmiyya, first printing 1424 AH / 2003 CE](https://shamela.ws/book/26536).
The edition’s contents and section links determine order and chapter placement.
The count of three is the **documented pilot scope**, not a count of the
anthology. Diwan is linking to its admitted Arabic Wikisource/Bayanat
records and does not publish new text from the edition.

| Chapter in this edition | Location and documented selection | Existing Diwan witness |
| --- | --- | --- |
| [باب الحماسة](https://shamela.ws/book/26536/1) | [p. 484](https://shamela.ws/book/26536/463), Qaṭarī ibn al-Fujāʾa, two bayts before the heading for Darrāj. | Revision 441327, both bayts; the whole selection in its local witness. This is **not** Qaṭarī’s other poem beginning *Aqūlu lahā wa-qad ṭārat*. |
| [باب المراثي](https://shamela.ws/book/26536/534) | [pp. 572](https://shamela.ws/book/26536/551)–[573](https://shamela.ws/book/26536/552), Muḥammad ibn Bashīr al-Khārijī, three bayts before the next “he also said” heading. | Revision 468209, all three bayts, with minor transcription variation; no additional verse inferred. |
| [باب الأدب](https://shamela.ws/book/26536/760) | [pp. 869](https://shamela.ws/book/26536/846)–[870](https://shamela.ws/book/26536/847), five bayts under al-Ṣimma al-Qushayrī; the [next selection](https://shamela.ws/book/26536/848) begins under a new heading. | Revision 441081, contiguous Diwan bayts **1–5 of 6**. The sixth is outside the cited selection. Diwan attributes the longer witness to Qays ibn al-Mulawwaḥ; the page shows both attributions without adjudicating them. Wording variants include the third bayt; the five bayts align in order. |

A shared incipit without an ordered passage was not accepted. Bayanat’s
ʿUrwa ibn Udhayna candidate and an alternate attribution in the corpus
were not published as a relationship: the proposed anthology verses
did not align as one contiguous range in the longer witness. A matching
single al-Khansāʾ verse also did not establish the three-bayt excerpt.
No other commentary’s headings, order or extra verses were used for the pilot.

## Architecture and rollout

The [additive migration](../server/db/migrations/014_literary_collection_passages.sql)
adds edition-specific ordered chapters, a coverage note, alternate edition
attribution, and optional inclusive verse ranges anchored by two foreign
keys to that poem’s verse order. Multiple ordered entries can point to
the same poem or repeat a passage, without additional poem records.
Unbounded whole-work links retain their uniqueness. Directory and detail
counts count eligible anthology entries; reverse links remain deduplicated.
Existing eligibility gates still apply to every collection surface.

The [Ḥamāsa seed](../server/db/seed-diwan-hamasa.js) checks eligibility,
edition, exact revision, verse count and each normalized bayt before
inserting a relationship. On a populated database apply
`node server/db/migrate.js`, then run `node server/db/seed-diwan-hamasa.js`.
The permanent URL is `/diwan/collections/hamasa-al-marzuqi`. The detail
page groups eligible entries by chapter, links both passage endpoints,
and links the existing canonical poem and poet. It does not present the
whole underlying poem as anthology content. Indexing remains opt-in.

## Performance and verification

Reproduce with `node server/db/benchmark-diwan.js --collection-pages --warm-pool`.
Measurements used Node 20.16.0 and PostgreSQL 18.2 on Windows x64, loopback
HTTP with uncompressed HTML, the full 38,150-poem corpus, and eight workers
for mixed runs. Values are median / p95 in ms; payload is median bytes.

| Request | Serial | Initial mixed | Repeated warm mixed | Bytes |
| --- | ---: | ---: | ---: | ---: |
| Collection directory | 10.15 / 19.05 | 25.71 / 627.74 | 22.68 / 37.51 | 2,608 |
| Muʿallaqat detail | 15.06 / 43.60 | 37.35 / 237.19 | 28.33 / 41.82 | 6,374 |
| Muʿallaqat filtered | 14.50 / 23.44 | 30.84 / 298.81 | 22.83 / 40.05 | 5,391 |
| Ḥamāsa detail | 14.18 / 25.19 | 32.83 / 54.69 | 23.86 / 35.35 | 7,435 |
| Ḥamāsa filtered to the passage | 14.49 / 30.49 | 31.27 / 58.04 | 23.66 / 34.78 | 5,616 |

All 350 measured serial and mixed requests succeeded, plus five first-touch
requests. New-client acquisition took 363–384 ms in the final initial
mixed run, and the directory missed the 300 ms target during that burst.
All five repeated warm p95s were below 42 ms. The Ḥamāsa detail and
filtered query plans executed in 1.35 and 0.83 ms
respectively; endpoint IDs are resolved only for the selected page.
The timings cover a small pilot and are not estimates for a fully linked
anthology.

All 19 focused regression tests passed; publication preflight found
38,150 eligible public poems and zero ineligible published records.
The tests exercise chapter and passage scope, distinct edition
attributions, repeated ranges without duplicate poem backlinks, source
revocation, live sitemaps, and preview isolation.
The public integration tests were rerun after final display changes.
The sitemap crawl counted 19 child maps and 38,445 distinct canonical
URLs. Browser checks at 1,280 and 390 px with JavaScript disabled
verified RTL chapter grouping, navigation to the last bayt and back,
and GET-based filtering.

## Future candidates

- **Al-Mufaḍḍaliyyāt:** the [existing source audit](./diwan-sources.md)
  records the Wikisource anthology exclusion and the independent Lyall
  edition. A [Shākir–Hārūn facsimile](https://sites.dlib.nyu.edu/viewer/books/aub_aco004627/1?embed=1&lang=ar)
  gives a separate edition option, not a merged table of contents. Choose
  one edition and match individual eligible poems and boundaries first.
- **Al-Aṣmaʿiyyāt:** no edition-to-poem crosswalk was established in this
  pass. Treat overlaps with *Al-Mufaḍḍaliyyāt* as candidates, not evidence
  of membership. Confirm the edition and item locators before linking.
- **Individual dīwāns:** existing OpenITI records with edition identifiers
  and line locators, such as the admitted al-Khansāʾ witnesses, are the
  strongest starting point. Confirm a specific edition’s inventory,
  text boundaries and order. Shared poet IDs and unrelated Bayanat pages
  do not establish that edition’s membership.

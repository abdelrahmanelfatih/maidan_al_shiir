# Diwan final collection pass

## Held Muʿallaqat: recommendations only

This supplements the [seven-position audit](./diwan-historical-anthologies.md).
Locators below are one-based bayt positions in the
[saved Wikisource snapshot](../server/data/corpus/wikisource-classical.json),
not universal editorial numbering. The review uses the existing
[acceptance policy](./diwan-acceptance-policy.md): an automated match is a
review signal, not a decision. None of these recommendations changes a
record, corrects source text, or clears an acceptance hold.

Concrete legacy substring collisions include `أجزنا` at Imruʾ
al-Qays 29, `لفرّج كربي` at Ṭarafa 84, `فرجعت` at ʿAmr 19,
and `الزناد` at ʿAntara 19. These do not carry the sexual meanings
that triggered the old pattern.

| Witness | Recommendation | Context and evidence |
| --- | --- | --- |
| Imruʾ al-Qays | **Further contextual or expert review** | Bayt 67 is in the horse description; the flagged word describes the animal, not a sexual scene. The appeal to Fāṭima (19–22) is an address in the love prelude. By contrast, 16–17 narrate an encounter with a nursing woman in physical detail and 23–30 shift to a furtive visit and intimate physical contact. The issue is how to treat those specific passages for Diwan’s audience, not whether the poem has historical value. |
| Ṭarafa | **Further contextual or expert review** | The legacy substring at 84 means relief from distress, not anatomy. In 53–56 the singer at a gathering is described through physical imagery and tactile language; this is more than chaste address but is not an explicit act. The drinking passage in 57–67 includes both social exclusion and a speaker’s affirmative defense of pleasure against mortality. A curator should review that stance and the singer passage together; clearing the false lexical hit alone is insufficient. |
| Labīd | **Requires source-integrity correction** | In 2 and 11 the bare or emptied thing is the campsite; 48 describes the two possible exits in an animal-escape scene. The wine passage in 57–61 is real: it recalls nocturnal revelry and early drinking, not an instruction to the reader. Its second appearance, 145–149, is part of the duplicated run. Content review must use a verified sequence, not repeated extractor output. See the separate correction proposal below. |
| ʿAmr ibn Kulthūm | **Further contextual or expert review** | In 1–7 the speaker addresses a cupbearer, asking her to serve wine, and describes its effects. This is a historical drinking scene with direct invitation inside the poem; it should not be classified as a mere neutral mention or as a present-day instruction to readers. Bayts 13–18 use sustained, sensual body description, not a narrated sexual act; 19 concerns the grief of a mother camel, not sexuality. Collective threats and superiority claims in 91–103 belong to tribal boasting and combat; they do not by themselves make the poem primarily dehumanizing. The combined drinking and sensual passages warrant an owner decision. |
| ʿAntara | **Eligible for owner approval on contextual grounds** | The flags around 18–20 include the fly comparison and a percussion simile, not sexuality. In 37–40 the wine is real, but the passage recalls expenditure and honor and contrasts drinking with generosity when sober. It does not urge readers to drink. Martial self-description and the wounded horse in 61–70 concern combat rather than generalized group-directed abuse. This recommendation does not change the database or substitute for the owner’s approval. |

### Labīd correction proposal — not applied

All 176 rows in the saved extraction retain MediaWiki apostrophe markup.
Partitioning at the second incipit (row 89) yields two 88-row runs.
Comparing corresponding normalized bayts gives **87 of 88 equal**. The
only difference is rows **13 and 101**, which read `وقرامها` and
`وفرامها` respectively. Thus the earlier count of 87 repeats is
consistent with a duplicated sequence, not an authentic 176-bayt poem.
The duplication is already present in the saved import artifact;
the saved artifact lacks pinned raw Wikisource revision data to establish
whether both representations were in the page or selected by extraction.
The [al-Zawzanī print](https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf#page=70)
is a comparison witness, not a replacement for the digital edition.

Proposed review procedure: locate the raw revision underlying the snapshot;
compare its sequence and both readings at the divergent bayt; record which
representation is authoritative for that revision; and prepare a separate
versioned patch that strips confirmed formatting and preserves the original
record for review. Do not pick a reading from the historical print to patch
the digital text, automatically deduplicate, or infer missing verses. Until
the raw-revision comparison and owner decision, keep the witness on hold.

## Final edition pilots

The [collection seed](../server/db/seed-diwan-final-collections.js) adds
metadata only. It verifies existing public eligibility, source identity,
edition, verse count, local normalized-sequence fingerprint and, for Bayanat,
the source revision. A fingerprint pins the witness reviewed; it is not a
claim that its reading exactly reproduces the cited anthology.

### Al-Mufaḍḍaliyyāt

Selected edition: [Aḥmad Muḥammad Shākir and ʿAbd al-Salām Muḥammad Hārūn,
Dār al-Maʿārif, sixth edition](https://www.islamarchive.cc/ketab_content/5431/p-35).
The pilot is at `/diwan/collections/mufaddaliyyat-shakir-harun` and has
two documented and available entries in original numerical order:

- **No. 11, al-Musayyab ibn ʿAlas.** The [edition entry](https://mizanalarab.com/bab/3200011)
  and [closing page](https://khzanah.com/books/6904?pageIndex=37) establish
  the opening and boundary after bayt 26. The Bayanat witness (revision
  437417) retains the opening, interior sequence and closing bayt, and is
  treated as a complete alternative witness, not a printed transcription.
- **No. 119, ʿAlqama ibn ʿAbada.** The edition starts on p. 391; the
  [end of the entry](https://khzanah.com/books/6904?pageIndex=98) preserves
  the passage through printed bayt 43 before the following entry. Print
  bayt 43 aligns with local bayt 38, and the two witnesses have the same
  incipit and attribution. The 39-bayt Bayanat witness (revision 436677)
  is shorter and is shown as partial relative to the anthology. No
  contiguous verse-range claim was made for this relationship.

No. 120 was identified as a promising candidate but was not linked:
its complete ordered extent was not reconciled. The pilot is not a
catalogue of all numbered texts, supplements, or recensions.

### Al-Khansāʾ’s dīwān

`/diwan/collections/al-khansa-diwan-jk007532` indexes the identified
[OpenITI digital witness, JK007532-ara1](https://github.com/OpenITI/0025AH/blob/master/data/0024TumadirBinCamrKhansa/0024TumadirBinCamrKhansa.Diwan/0024TumadirBinCamrKhansa.Diwan.JK007532-ara1).
The acquisition manifest does not identify a print edition for this file,
so the page names the **digital** edition only. It links three existing
eligible, complete source units in file order:

| Source lines | Bayts | Evidence |
| --- | ---: | --- |
| 39–53 | 11 | Numbered sequence between the headings at lines 39 and 54. |
| 54–63 | 9 | Numbered sequence between lines 54 and 64. |
| 64–71 | 7 | Numbered sequence between lines 64 and 72. |

Reparsing the saved version in memory reproduced all three ordered
normalized witness fingerprints without rewriting any source or database text.

Coverage is three reviewed edition units, not every poem attributed to the
poet. The manifest records 77 extracted candidates, 14 boundary failures
and 49 duplicate outcomes at acquisition, not a reliable full-edition
denominator. Other versions and poems excluded by publication policy are
not implicitly included. The original source attribution and
noncommercial reuse requirements remain unchanged.

Apply existing migrations, then run
`node server/db/seed-diwan-final-collections.js` to reproduce. No new
schema or poetry imports are required. The directory retains Arabic type
labels and distinguishes scoped pilot counts from whole-collection counts.

## Verification and closeout

Four public collections now contain ten eligible links: Muʿallaqat 2/7,
Ḥamāsa 3/3 within its sample, Al-Mufaḍḍaliyyāt 2/2 within its sample,
and al-Khansāʾ 3/3 within its sample. The original 38,150 poems,
426,965 verses, and 281 poet profiles remain unchanged.

The focused suite passed 19 tests; publication preflight independently
found 38,150 eligible and zero ineligible published poems. Integration
coverage includes both new canonical pages, edition order, partial
witness versus whole anthology member, backlinks, publication eligibility
and revocation, repeated memberships, verse anchors and preview isolation.

The collection-only workload (`node server/db/benchmark-diwan.js
--collection-pages --warm-pool`) ran 490 serial and mixed requests with
eight mixed workers, with zero errors. Times are median / p95 in ms.

| Page | Initial mixed | Repeated warm mixed | Median warm HTML bytes |
| --- | ---: | ---: | ---: |
| Collection directory | 22.73 / 119.29 | 20.60 / 33.42 | 3,305 |
| Al-Mufaḍḍaliyyāt | 41.33 / 122.60 | 22.92 / 30.36 | 5,677 |
| Al-Khansāʾ edition | 33.44 / 68.85 | 23.07 / 29.46 | 7,029 |

The prior Muʿallaqat and Ḥamāsa scenarios remained between 29.01 and
32.78 ms warm mixed p95. Occasional new connections still took
295–364 ms; timings describe these pilots, not a fully linked anthology.
There was no separate backend optimization or corpus acquisition.

The live sitemap parsed as 19 child maps and **38,447** distinct canonical
URLs. Desktop (1,280 px) and mobile (390 px) browser checks with JavaScript
disabled verified the Arabic RTL directory, permanent collection-to-poem
navigation and backlinks. Replaying the seed preserved all five links.

This closes initial collection development. Incomplete recensions,
unverified attribution and the held records remain for later work; do not
infer additional edition memberships from poet identity alone.

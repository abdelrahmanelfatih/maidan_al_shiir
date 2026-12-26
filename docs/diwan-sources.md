# Diwan source register

## Bayanat Labs Arabic Wikisource Public-Domain Works

The [dataset](https://huggingface.co/datasets/Bayanat-Labs/arabic-wikisource-pd), [documentation](https://www.bayanatlabs.com/open/arabic-wikisource-pd), [builder](https://github.com/Bayanat-Labs/arabic-wikisource-pd) and [source licences](https://huggingface.co/datasets/Bayanat-Labs/arabic-wikisource-pd/blob/main/LICENSE-sources.md) describe the 2026-10-01 Arabic Wikisource dump. This import uses only works-pd-core, the all-died-by-1955 rule, and excludes translations. The source assessment depends on identified authors and dates. It is not a global copyright guarantee.

Credit Arabic Wikisource contributors and retain the work URL, contributor history and revision. Bayanat converted wikitext and removed editorial markup. Diwan selects standalone verse blocks and separates tab-delimited halves for display. The transcribed texts and these formatting adaptations are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Preserve attribution, indicate changes and share adaptations under the same licence. Credit Bayanat Labs for computed metadata under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Wikidata fields are [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

The import retains title, author, Wikidata ID where present, death year, source revision and history. Periods are estimates based on death year and selected literary affiliations. Complete means the entire continuous poem as transcribed on one source page. Single verses and pages flagged as partial are labelled excerpts. No independent critical-edition comparison was made. Multi-work material such as the 1930 Khansa collection and Al-Mufaddaliyyat was excluded. Unsplit lines and ambiguous headings were excluded rather than reconstructing verse boundaries.

For a fresh installation or interrupted import only, install Python DuckDB and run from the project root with the existing local PostgreSQL configuration and migrations applied.

```powershell
python -m pip install duckdb
python server/db/prepare-bayanat.py
node --max-old-space-size=3072 server/db/import-bayanat.js
```

The preparer checks all eight Parquet files against the cached SHA256SUMS. Keep these inputs together for reproducibility. The importer prefers longer records, suppresses matching source URLs, normalized opening verses, Bayanat near-duplicate groups and normalized poet/title pairs, and commits 200 poems per transaction. It can skip distinct works with identical openings. Stable slugs prevent duplicate inserts on resumption. Battle and standalone flags remain false.

## Leads held outside the public import

- [OpenITI release metadata](https://github.com/OpenITI/RELEASE/tree/master/metadata) lists multiple editions of the diwans of al-Farazdaq, Abu Nuwas, Abu Tammam and al-Buhturi. Compare editions and review poem headings and hemistich markers before extraction. Keep these files in a separate noncommercial workflow under [CC BY-NC-SA 4.0](https://kitab-project.org/docs/openITI).
- Arabic Wikisource pages outside the core include [لعل دنو الحي بعد شسوعه](https://ar.wikisource.org/?curid=93988) and [قد غادر الشعراء من يتردم](https://ar.wikisource.org/?curid=94053). Both use the قصيدة1 template. Resolve the author label عبد الله الخفاجي and verify the edition before release. [البدرية](https://ar.wikisource.org/?curid=63405) is a subpage to compare against its parent collection. The [al-Buhturi index](https://ar.wikisource.org/?curid=39990) points to scans.
- [AlDiwan](https://www.aldiwan.net/) and its [developer program](https://developers.aldiwan.net/) are partnership leads. Obtain explicit permission for persistent storage, display, redistribution and attribution before ingestion. No API corpus was collected.
- [PoetryMTEB meter classification](https://huggingface.co/datasets/PoetryMTEB/ArabicPoetryMeterClassification) derives from MetRec and AlDiwan. Its benchmark licence does not independently establish rights to full poems or reliable boundaries. FannOrFlop remains in migration 005 review status.

## 2026-12-25 continuation investigation

The cached Bayanat shards were inspected without downloading them again. They contain
40,140 `works-pd-core` poetry rows, plus 404 `unclassified` rows; every shard row has
the same CC BY-SA 4.0 source licence. The 404 unclassified rows were not imported:
only 25 have more than one detected poetry line, and those records are mostly prose
books or books containing quoted verse, so poem boundaries are not reliable.

Additional bulk sources were checked against their upstream text rights:

- [OpenITI](https://kitab-project.org/docs/openITI) is CC BY-NC-SA 4.0. It is a
  promising non-commercial research source, but is not eligible for Diwan's public
  corpus without a separate commercial/public redistribution decision or permission.
- [tahaio/arabicpoetry](https://huggingface.co/datasets/tahaio/arabicpoetry) exposes
  about 75,000 rows and declares MIT for the dataset, but its records point to
  AlDiwan URLs. The mirror licence does not supersede AlDiwan's upstream terms, so
  it was not downloaded or imported.
- [Fatimah8Moheeb/Arabic-Poetry-Dataset](https://huggingface.co/datasets/Fatimah8Moheeb/Arabic-Poetry-Dataset)
  and similar large mirrors have no dataset card establishing rights for the poem
  texts; their fields likewise identify AlDiwan-derived material. They remain
  blocked pending upstream permission.
- Hindawi poetry books are presented under Hindawi's all-rights-reserved site and
  book terms, not a bulk-reuse licence. No scraping or import was performed.

No new corpus was imported in this investigation. The next safe continuation is to
obtain a written redistribution licence from AlDiwan/Hindawi, or identify a source
whose upstream text licence explicitly permits public and commercial redistribution.

## 2026-12-25 noncommercial OpenITI and historical-edition continuation

The current platform purpose is free, noncommercial educational public reading.
Under that stated purpose, OpenITI's [documentation](https://openiti.org/documentation/)
allows use, publication and sharing of works based on the corpus under CC BY-NC-SA
4.0, with attribution, a licence link, change notices and share-alike treatment.
This is not commercial permission: future subscriptions, advertising, paid APIs,
or other monetization require a separate rights review before OpenITI records are
commercially exposed. Individual OpenITI version records still retain their source
identifiers and edition/provenance metadata; upstream rights for a particular
edition must be checked rather than treating the author-death date as a blanket
licence.

The project now uses three source-level reuse classes:

- `commercial_reusable`: public and commercial reuse is documented;
- `noncommercial_only`: current free educational publication is compatible, but
  monetization is blocked pending permission or replacement;
- `restricted_pending_review`: do not publish until rights are confirmed.

The first imported OpenITI source is `openiti-abu-nuwas-jk007604`, version
`0198AbuNuwasShacir.Diwan.JK007604-ara1` from the OpenArabic `0200AH` repository.
The release metadata marks it Arabic, primary, cleaned, non-OCR, and tagged as an
Abbasid poetry diwan. The deterministic extractor used `البحر` meter markers and
OpenITI numbered bayt records, took the opening hemistich as the title, preserved
verse order, and split only records with exactly two usable hemistichs. It accepted
202 complete poems (1,245 verses) and held 539 meter-delimited units out because of
ambiguous/corrupt records or unsafe boundaries. No missing verse was reconstructed.
The accepted 202 records were imported as public, licensed, noncommercial-only
records with source attribution and future-monetization notes. The 539 held-out
units remain outside the public corpus.

The same pipeline then processed OpenITI's primary, cleaned al-Mutanabbi version
`0354Mutanabbi.Diwan.JK007610-ara1.completed` from the `0375AH` repository. It
found 97 meter-delimited units, accepted 26 complete poems, held 71 ambiguous
units, and imported 25 new poems after one poet/opening duplicate was skipped.
Those records add 130 public verses and retain the same `noncommercial_only`
classification.

Historical-edition acquisition also identified Internet Archive item
[`diwanibn00ibnauoft`](https://archive.org/details/diwanibn00ibnauoft), an 1881
University of Toronto scan of Ibn al-Nabh's diwan. The scan metadata marks it
`NOT_IN_COPYRIGHT` and supplies Arabic Tesseract OCR plus DjVu XML, but the OCR
contains enough corruption and boundary ambiguity that it was staged for review,
not imported. This is a reusable historical-scan pathway once a stronger OCR or
transcription is found. NYU Arabic Collections Online exposes additional Arabic
poetry scans with public-domain display statements, but each edition still needs
edition/transcription verification before extraction.

## 2026-12-25 quality-first acceptance screening

The reusable acceptance policy is documented in
[`docs/diwan-acceptance-policy.md`](./diwan-acceptance-policy.md). It adds separate
acceptance, authenticity, literary-significance, text-integrity,
content-suitability and boundary statuses without deleting or rewriting records.
The existing 34,281 public poems were screened deterministically. All passed the
technical and rights checks; 29,030 passed the conservative automated content
screen, while 5,251 were moved to private `pending_review` because of contextual
explicit-sexual or wine-poetry signals. These are review flags, not final literary
judgments or automatic genre exclusions.

The batch runner then processed eight documented OpenITI candidates. Seven
collections yielded 1,079 structurally accepted extraction candidates, of which
405 were newly inserted after cross-source poet/opening deduplication. One
al-Maʿarri version yielded no safe units under the current boundary parser and was
staged, not imported. After rescreening the new records, 57 additional poems are
pending contextual review.

## Resuming bulk OpenITI acquisition

The [acquisition manifest](../server/data/corpus/openiti-acquisition-manifest.json)
records discovered works and versions, the selected source path, processing
state, extracted and stored poems, accepted and pending records, duplicates,
and extraction failures. A failed boundary unit is not entered as a poem.
The manifest distinguishes an unprocessed candidate from a completed version,
an alternate edition, and a collection awaiting rights, genre, attribution or
transcription review.

```powershell
node server/db/acquire-openiti-selection.js --import
```

The command uses the existing release index and local source cache. It skips
completed versions unless a newer parser is explicitly applicable. To prepare
without changing the database, omit `--import`. Previously unavailable URLs are
retried only with `--retry-unavailable`; transient fetch errors remain resumable.
Existing imports are seeded from the earlier batch and refreshed from the local
database. New collection imports use a single transaction and stable
source-line slugs. Matching normalized poet/title or the first two full bayts is
treated as duplicate evidence, not as a critical-edition comparison.

Automatic acquisition is restricted to primary, cleaned, non-OCR historical
Arabic poetry in the established JK source family with no contrary edition or
multipart metadata. Potential poems in anthologies, commentaries and prose
works are not attributed to a compiler or treated as a single poem. Other
editions remain visible in the manifest and need separate evidence. OpenITI
records retain version-level attribution and CC BY-NC-SA 4.0
noncommercial-only reuse.

The strict extraction path recognizes al-Maʿarri's leading numbers and
`%~%` delimiter, the legacy JK trailing-number format, and Ibn ʿUnayn's
edition-specific unnumbered `%~%` bayts under explicit meter headings. It
removes identifiable OpenITI editorial markers, checks numbering where present,
and rejects lacunae, incomplete halves, unbounded text and sections under two
verses. Untouched legacy imports keep their existing IDs and text.

## 2026-12-26 final major acquisition pass

The [OpenITI opportunity review](../server/data/corpus/reports/openiti-opportunity-review.json)
records the edition, rights, literary significance, transcription, extraction,
and duplication evidence for all 130 originally outstanding works. The
acquisition manifest remains the authority for what has been processed. Its
legacy recovery run reuses nine previously cleared, cached editions with new
parser evidence, preserves existing records, and records outcomes by source.

Laqīṭ ibn Yaʿmur's primary and alternate versions agree on the four-verse
preface to the letter, identified as a separate section in the
[Umm al-Qura catalog](https://uqu.edu.sa/en/App/Poetry/Divans/35). Only that
preface is eligible, as an excerpt. The numbered ode and trailing fragment are
not extracted. The two witnesses of ʿAmr ibn Kulthūm inspected in this pass do
not supply a clean, corroborated reading for the blocked units and remain held.

The [Hallberg Arabic E-Book Corpus v1](https://researchdata.se/en/catalogue/dataset/2024-145/1)
provides archived Hindawi HTML. It is not a blanket license for Hindawi titles.
The preparer requires an exact XHTML checksum match against the independent
[Bayanat book audit](https://www.bayanatlabs.com/open/open-arabic-books), matching
edition and author evidence, and the edition's public-domain text colophon.
Source records distinguish the original poem text from the licensed digital
presentation and retain both lines of attribution. The extractor requires
explicit chapter, title and complete verse markup. For the independently audited
al-Barudi edition only, a rhyme chapter contains multiple poems: the adapter
requires an original prose rubric with a recognized meter before each verse
block and a second source boundary after it. It titles the resulting poem by its
first hemistich, not by the shared rhyme chapter. It holds translations,
anthologies, uncorroborated editions, quoted verse, and units without trustworthy
independent poem boundaries. Import uses the existing acceptance screen and
cross-source opening-verse deduplication.

With the release HTML ZIP and metadata, the independent Bayanat audit and
checksum files, and the existing Bayanat poetry JSONL in the local raw corpus
cache, run:

```powershell
python server/db/prepare-hallberg.py
node server/db/acquire-hallberg.js --import
```

The Hallberg entries live under `additionalSources.hallberg` in the acquisition
manifest. The runner skips processed books and checkpoints each imported book.
The preparation report records the exact reason an edition or chapter was held.

Additional leads include the [NYU al-Mufaḍḍaliyyāt facsimile](https://sites.dlib.nyu.edu/viewer/books/nyu_aco000090/1)
and [Lyall's 1918 edition at Internet Archive](https://archive.org/details/mufaddaliyatanth01mufa).
The scanned editions are useful witnesses, but the sampled machine OCR is too
noisy for an unattended import. The [St Andrews analytical database](https://research-portal.st-andrews.ac.uk/en/datasets/analytical-database-of-arabic-poetry/)
has structured poetry data, but this pass did not establish redistribution
permission. These are leads for transcription or rights work, not cleared
sources. Pending content reviews also remain separate from source-level rights
holds; neither is cleared by a better extraction parser.

At the close of this pass the public corpus contained 38,150 poems (36,440
complete and 1,710 excerpts), 426,965 verses, and 281 poets. This pass added 1,065
public poems: 932 from 17 Hallberg collections, 132 from legacy OpenITI recovery,
and the one Laqīṭ excerpt. Of 9,080 records in the pending-review queue, 6,962 had undocumented
FannOrFlop reuse rights, 39 lacked source attribution, and 2,079 were held for
contextual content review with documented sources. Other review dimensions
overlap these categories; the counts cannot be added again. A dry recalibration
found no eligible restorations.


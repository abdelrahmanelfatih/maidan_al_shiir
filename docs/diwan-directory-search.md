# Diwan directory and full-verse search

See [final backend stabilization](./diwan-backend-stabilization.md) for the
instrumented follow-up, current pool behavior, and search admission limits.

## Directory queries

- The [directory migration](../server/db/migrations/011_diwan_directory_index.sql)
  adds a publication-status partial covering index ordered by period, complete
  before excerpt, title, and poem ID. It includes the poem-side evidence flags
  and the maintained verse count. The index is not an eligibility decision:
  every response still evaluates source attribution, license, URL, and notes
  in the same PostgreSQL snapshot. There is no count cache.
- The period directory groups by period and poet before counting distinct
  poets. The poet directory aggregates by poet ID before attaching display
  metadata. Poem listing counts remain exact; only selected poem IDs are
  enriched with display metadata and their first verse. An ordered slice
  from each applicable period keeps cross-period pagination deterministic.
  Local preview keeps its original, separate eligibility predicate.

## Full-verse search

`GET /api/diwan/verse-search` accepts `q`, `period`, `poet`, `meter`,
`page`, `limit`, and `matchLimit`. The [collection interface](../public/collection.js)
opts into this endpoint with a separate search toggle; default opening/title/
poet search stays on its existing endpoint. Responses contain one row per
poem, an exact matching-verse count, and up to three original contexts by
default (configurable to 20), with verse IDs, ordinals, and a poem link.
Full-bayt equality ranks first, then exact hemistich or exact poet label,
then literal substring matches. Contexts are ordered by match quality and
verse position. This foundation does not implement fuzzy spelling or
edit-distance expansion.

The [verse index migration](../server/db/migrations/012_diwan_full_verse_search.sql)
uses the stored, normalized verse copy and a built-in GIN trigram-array index.
A small set of necessary trigrams selects candidates; PostgreSQL checks the
entire phrase, including its order and contiguity. Short terms use the same
literal verification without the index. Arabic alef/ya variants, marks,
tatweel and whitespace retain the existing normalizer's semantics.
The search does not change any displayed text. Canonical poet names and
documented alternative names/transliterations match across verified identity
links, without merging the original poet or attribution rows. Unfiltered
meter search includes all poems; `meter=unknown` selects poems without
source-backed meter evidence. No verse-level meter, genre, or collection
classification is inferred. The full-verse endpoint is public-only even
with local preview enabled.

## Index size and write cost

| Index | Size |
| --- | ---: |
| Directory covering index | 5,226,496 bytes (4.98 MiB) |
| Full-verse GIN index | 78,815,232 bytes (75.16 MiB) |

The indexes are maintained by PostgreSQL in the write transaction. Updating
normalized verse text regenerates its trigrams and maintains GIN membership;
changes to indexed poem fields maintain the covering index. The full-verse
index covers 550,881 stored verses, including inactive rows so publication
changes require no index rebuild; the query applies the live public gate.
Five test batches of 1,000 stored normalized verses inserted into temporary
tables took a median 0.66 ms without an index and 343.30 ms with the GIN index
(range 270–1,306 ms with GIN). This isolates the index expression and pending
list maintenance; it excludes production WAL, other indexes, corpus import
validation, and concurrent writes. It is not an import-throughput estimate.

## Existing workload: before and after

The prior optimization run is the **before** baseline, not the initial audit.
Both runs used 38,150 public poems, 426,965 public verses and 281 public poets:
Windows x64, Node 20.16.0, PostgreSQL 18.2 with 128 MiB shared buffers, a
10-connection pool, and uncompressed loopback HTTP. The same eight requests
used three warmups apiece, 30 measured serial samples per scenario, then 20
per scenario in the eight-worker mixed workload. All 400 measured requests
in each run succeeded. Payload bytes are the same before and after.

| Scenario | Serial before median / p95 (ms) | Serial after median / p95 (ms) | Mixed before median / p95 (ms) | Mixed after median / p95 (ms) | Bytes | First touch after (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Poem detail | 11.15 / 27.74 | 13.32 / 21.37 | 21.53 / 46.00 | 28.67 / 41.23 | 4,341 | 48.94 |
| Poet directory | 355.29 / 672.53 | 37.17 / 58.65 | 1,052.80 / 1,316.61 | 104.69 / 260.63 | 8,301 | 34.54 |
| Poet's poems | 9.82 / 23.84 | 10.82 / 15.37 | 17.78 / 39.75 | 27.65 / 289.14 | 10,014 | 19.56 |
| Period directory | 318.28 / 523.40 | 40.20 / 64.21 | 862.78 / 1,111.13 | 108.76 / 201.85 | 1,330 | 46.00 |
| Abbasid poems, page 1 | 189.48 / 354.37 | 21.58 / 32.68 | 617.84 / 776.35 | 54.67 / 96.59 | 11,747 | 23.79 |
| Opening-verse search | 23.82 / 80.98 | 23.95 / 32.65 | 58.60 / 154.90 | 66.26 / 92.23 | 10,976 | 30.91 |
| Opening verse + Abbasid | 24.84 / 50.45 | 22.53 / 32.13 | 56.48 / 113.11 | 65.31 / 165.60 | 10,511 | 18.82 |
| Abbasid poems, page 20 | 237.64 / 440.71 | 23.43 / 35.26 | 723.78 / 1,029.17 | 65.70 / 168.63 | 11,068 | 18.54 |

First touch is one request in a fresh app/pool process with PostgreSQL left
running. It is not a cold database or OS-cache sample. Warm timings and
`EXPLAIN (ANALYZE, BUFFERS)` plans are separate measurements; the latter are
single executions, not HTTP latency. See the [benchmark harness](../server/db/benchmark-diwan.js).

The final plans scan 38,150 covering index entries with no heap fetches in
each directory, then group the eligible results. The two Abbasid pages use
ordered, index-only scans of 25 and 500 rows, respectively, plus a separate
18,535-row covering scan for the exact count. Plans took about 34 ms for
each directory and 14–16 ms for the two pages. All four specified directory
bottlenecks met the mixed target in this run. Deep offsets still grow with
the offset, and exact live directory counts still grow with the corpus.
The mixed tails for poet detail and combined opening search worsened in
this run despite unchanged coverage and single-query plans of 3.6 and
12.9 ms. This harness does not isolate scheduling, pool wait or connection
setup, so the regression should be remeasured before attributing it to a
single cause.

## Separate full-verse benchmark

The selective workload used 30 serial and 20 mixed samples per scenario.
A second 20-sample mixed run reused the eight PostgreSQL connections.
The broad workload used five serial and eight mixed samples per scenario;
its tails are stress observations, not stable percentile estimates. All
samples succeeded; payloads below are median uncompressed response sizes.

| Query | Serial median / p95 (ms) | First mixed median / p95 (ms) | Warm-pool mixed median / p95 (ms) | Bytes | First touch (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exact non-opening bayt | 32.32 / 89.49 | 68.26 / 265.80 | 67.81 / 156.88 | 1,297 | 253.45 |
| Exact non-opening ajuz | 38.10 / 80.47 | 85.75 / 1,040.18 | 79.38 / 177.18 | 1,309 | 50.29 |
| Strict substring of ajuz | 32.74 / 60.40 | 76.89 / 1,063.94 | 64.97 / 151.62 | 5,264 | 48.13 |
| Opening phrase + poet and period filters | 38.68 / 84.94 | 74.68 / 1,080.98 | 76.76 / 186.04 | 889 | 103.63 |
| Broad indexed word | 97.23 / 136.46 | 418.14 / 1,524.88 | Not measured | 20,935 | 202.44 |
| Common two-character term | 2,010.07 / 2,316.53 | 5,766.07 / 7,263.70 | Not measured | 28,933 | 1,683.64 |

All four selective scenarios met 300 ms with eight warm workers. The
first mixed run went from one to eight open pool connections; three tails
exceeded one second. Timing from request arrival to response headers
accounted for most of those latencies (1,016–1,056 ms p95 on those three
scenarios), and dropped to 150–183 ms on the repeated run. This localizes
the wait to the server side and associates it with pool expansion; it does
not prove which part of connection creation or concurrent execution caused it.

The selective SQL plans took 10–26 ms and checked 3–9 verse candidates
using GIN. Indexed long-phrase queries looked up candidate poems by primary
key instead of scanning the public directory. The broad indexed term had
4,172 index candidates, 4,088 confirmed verse matches before the public
gate, and 2,443 eligible poems. The two-character term could not use
trigrams: it matched 198,086 stored verses before the public gate, read
14,466 shared blocks in the verse scan, and yielded 31,091 eligible poems
including name matches. Neither query truncates its candidate set. The
remaining priorities are to profile connection expansion and investigate
short-term search and live counts with measured workloads before adding
new storage or caching.

To reproduce from the repository root after migrations:

```powershell
node server/db/benchmark-diwan.js
node server/db/benchmark-diwan.js --full-verses
node server/db/benchmark-diwan.js --broad-verses
$env:DIWAN_SEARCH_TEST_LOCAL='true'
node --test tests/diwanVerseSearch.test.js
npm run db:publication-preflight
```

The JSON outputs include the actual bound-scenario query plans; redirect
them to local report files if needed. No PostgreSQL or OS caches were
flushed for these measurements.

## Verification

The [local corpus test](../tests/diwanVerseSearch.test.js) compares indexed
poem totals and verse-match counts with an independent literal scan under
the original public predicate. Cases include famous openings, an interior
full bayt, a final hemistich, vocalization and spelling normalization,
partial text and ranking, repeated matches within one poem, identical verses
across poems, literary/poet filters, and nonpublic data. The directory
checks independently recompute totals and ordered pages, including a broad
period category and an empty page beyond the end. Temporary fixtures prove
that private, copyright-restricted and source-revoked records affect
neither search results nor directory counts. Every populated public
hemistich was found within its stored original verse text.

Publication preflight checked 38,150 published candidates: all eligible,
none rejected. Whole-table before/after fingerprints matched for poems
(excluding the two new generated flags), original verse rows, poets, and
sources. This covers original text, attribution, provenance and existing
publication state. The existing 4,396 poem-level meter evidence records and
five verified poet identity links remain in place. The 38,135 missing
opening-verse meter assignments were not filled by inference.

The local corpus tests passed (3/3). A loopback browser smoke test verified
the opt-in toggle, a non-opening result with its original verse and position,
and navigation from that result to the original poem. With the corpus test
enabled, the full suite ran 70 tests: 69 passed, and the existing
owner-verification test failed in the unrelated
[scansion fixture](../tests/fixtures/scansion.json), which was not changed.

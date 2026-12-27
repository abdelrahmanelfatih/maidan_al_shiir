# Diwan backend stabilization

The corpus stayed at 38,150 public poems, 426,965 public verses and 281 public
poet profiles. No migrations or corpus writes were needed. The
[directory and search report](./diwan-directory-search.md) covers the
initial optimization and index design.

## Startup and connection attribution

The [benchmark](../server/db/benchmark-diwan.js) now distinguishes fresh
connection acquisition, reused checkout, capacity queueing, driver query
round trip, and time to HTTP headers. The driver span includes planning,
execution and transfer; single SQL executions are measured independently
with `EXPLAIN (ANALYZE, BUFFERS)`.

- **Cold app:** Loading the Express app took 420–503 ms in two ordinary
  cold-process samples and 2,985 ms in another. Process start through
  database readiness took 826–1,047 ms in the first two and 3,693 ms in that
  outlier, excluding benchmark-only corpus inspection and HTTP bind.
- **Cold pool:** One controlled run with the new search query but without
  extra warmup opened the first client in 219 ms and ran `SELECT 1`
  in 2.4 ms. When that pool grew from one to eight, the slow selective
  requests spent 471–569 ms acquiring new clients and 351–511 ms in the SQL
  round trip. No full-pool wait was observed; the eight workers did not
  saturate the ten-client pool. This separates startup from query cost.
- **Readiness with a bounded warmup:** The first authenticated client must
  pass `SELECT 1` before the app listens. By default the app then opens
  three more connections in parallel. Extra warmup took 197–361 ms across
  the measured runs. It is bounded by the existing five-second client
  acquisition deadline; an optional client's failure does not prevent
  readiness after the required check succeeds. Set `PGPOOL_WARMUP=1` to
  opt out; 1–4 are allowed. The pool still caps at ten, idles excess
  connections out after 30 seconds, retaining up to two idle clients after
  the timeout. It does not proactively recreate lost clients.
- **Warm serve:** With established connections the eight-worker selective
  workload took 109–148 ms p95; normal pool acquisition p95 on its first
  warmup-enabled burst was at most 0.08 ms. Remaining individual startup
  outliers reached 582–659 ms when the four warmed clients expanded to eight.
  The small 20-sample per-scenario p95 must not be interpreted as eliminating
  those outliers. No PostgreSQL restart or OS-cache flush was performed.

## Existing eight scenarios

Windows x64, Node 20.16.0, local PostgreSQL 18.2, loopback HTTP,
uncompressed JSON, 30 serial samples and 20 per scenario in each mixed
run at eight workers. The baseline started its mixed burst with one
connection; the stabilized run started with four. The warm repeat reused
eight. All 400 serial/first-mixed samples and all 160 warm-repeat samples
succeeded in each run. Response sizes were unchanged.

| Scenario | Baseline first mixed p95 (ms) | After serial median / p95 (ms) | After first mixed median / p95 (ms) | After warm mixed p95 (ms) | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Poem retrieval | 52.12 | 14.67 / 43.68 | 28.07 / 73.12 | 47.10 | 4,341 |
| Poet directory | 275.75 | 48.64 / 68.63 | 99.75 / 244.82 | 184.85 | 8,301 |
| Poet’s poems | 60.52 | 13.59 / 28.50 | 27.43 / 93.73 | 49.57 | 10,014 |
| Period directory | 187.61 | 48.11 / 83.66 | 107.22 / 216.03 | 207.77 | 1,330 |
| Abbasid page 1 | 107.48 | 27.26 / 65.39 | 54.25 / 120.24 | 95.03 | 11,747 |
| Opening verse | 146.02 | 30.91 / 53.96 | 63.66 / 168.07 | 112.92 | 10,976 |
| Opening verse + Abbasid | 116.36 | 28.18 / 66.33 | 55.84 / 205.35 | 121.49 | 10,511 |
| Abbasid page 20 | 130.66 | 28.50 / 59.40 | 59.08 / 171.04 | 111.44 | 11,068 |

**Poet-page finding:** The 289 ms tail did not reproduce on the unchanged
query (60.52 ms first mixed p95, 50.29 ms warm). Its slowest baseline
request, which the p95 excluded, took 751 ms, including 504 ms opening a
connection and 229 ms on the driver query span. The previous, baseline
and stabilized plans used the same poet-oriented access path, indexed
verse lookups for 30 selected poems, and the existing matched-poet
aggregation. Single-query execution was 3.6, 5.1 and 5.9 ms respectively.
There is no evidence of an index or aggregation regression; the endpoint
SQL was left unchanged. Mixed-run variability remains visible.

## Full-corpus searches

The SQL groups matching verses directly by poem instead of materializing
all hits and rescanning them for context. Only the selected poems retrieve
ranked original verses through the existing poem/verse-order index. Exact
verification, counts, ordering, publication filters and alias coverage
are unchanged.

| Query | After serial median / p95 (ms) | Cold one-client mixed p95 (ms) | First mixed after bounded warmup p95 (ms) | Warm eight-client mixed p95 (ms) | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exact non-opening bayt | 23.61 / 35.94 | 206.26 | 145.27 | 108.68 | 1,297 |
| Exact non-opening hemistich | 28.99 / 42.50 | 977.32 | 136.91 | 148.24 | 1,309 |
| Partial hemistich | 29.17 / 44.05 | 940.24 | 132.96 | 129.94 | 5,264 |
| Opening phrase with poet and period filters | 27.81 / 43.47 | 977.23 | 133.64 | 133.06 | 889 |

No errors in the selective workloads (30 serial, 20 first mixed and 20
warm mixed per scenario, eight mixed workers). Single-query plans took
12.8–23.4 ms with the warmup-enabled run, using GIN to find selective verse
candidates. A broad indexed word still has about 4,088 raw matches; the
common two-character case cannot use trigrams and still checks 550,881
stored rows. The latter returns 31,091 public poem matches including
author-only matches. Neither query truncates candidates or counts.

| Stress case | Before serial p95 | After serial p95 | Before mixed HTTP p95 | After mixed HTTP p95 | After mixed SQL round-trip p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Common indexed word | 118 ms | 140 ms | 1,624 ms | 1,311 ms | 498 ms |
| Common two-character term | 1,748 ms | 1,946 ms | 7,124 ms | 9,529 ms | 3,194 ms |

Five serial and eight mixed samples per stress case, eight workers and
zero errors; payloads stayed 20,935 and 28,933 bytes. The common short
scan's single SQL plan was about 1.60 s. Its mixed driver span fell from
6.61 s to 3.19 s, but intentionally queueing that work increased its
end-to-end tail. The slowest short request spent 2.76 s in its driver
query and less than 1 ms acquiring a client; about 6.77 s elapsed outside
those spans, predominantly admission waiting. This protects capacity,
not the broad search's latency. Sample counts are too small for a general
stress SLO.

The full search admits up to eight active searches, including up to three
single-word/short searches and at most two unindexed short scans per
process. Up to eight requests can wait for an eligible slot for eight
seconds. Indexed words and phrases can pass queued short scans. A full
or expired queue returns an explicit retryable 503, not partial results.
A browser abort removes queued work; once SQL has started, it finishes
while holding its slot, and the disconnected client gets no response.
The controls separate live directory/opening suggestions from the explicit
full-verse submit (button or Enter), with loading/retry feedback. Keep that
distinction on future pages; suggest adding an author, period or a longer
phrase for very broad searches, without requiring it.

## Index maintenance and handoff

- Directory covering index: **5,226,496 bytes**. Full-verse GIN:
  **78,815,232 bytes**. Five temporary batches of 1,000 eligible poems
  took 8.91 ms without the directory index versus 25.54 ms with its exact
  index definition (median). Previous GIN scratch measurements were
  0.66 ms versus 343.30 ms median per 1,000 verses without/with the index.
  These isolate index costs, not production import throughput.
- For a future authorized import, stage and validate before merging,
  commit bounded batches through the normal acceptance and publication
  flow, keep production indexes and constraints enabled, and monitor
  batch latency, WAL, storage, autovacuum and browse/search p95. For a
  genuinely new staging table, benchmark `COPY` then index the staged
  data; do not apply that shortcut by dropping live indexes. Refresh
  planner statistics after large merges. See [PostgreSQL bulk loading](https://www.postgresql.org/docs/18/populate.html).
- The local GIN pending-list limit is 4 MiB and there are no per-index
  overrides. PostgreSQL may fold the pending list into the main index
  during maintenance or when it fills. Test update throughput and
  search latency before any tuning; schedule targeted cleanup or
  maintenance only if measurements justify it. Do not set a fuzzy
  candidate limit for this exact-count endpoint. See [PostgreSQL GIN](https://www.postgresql.org/docs/18/gin.html).

### Reproduce

```powershell
node server/db/benchmark-diwan.js --warm-pool
node server/db/benchmark-diwan.js --warm-pool --full-verses
node server/db/benchmark-diwan.js --warm-pool --broad-verses
node server/db/benchmark-diwan.js --full-verses
$env:DIWAN_SEARCH_TEST_LOCAL='true'
npm test
npm run db:publication-preflight
```

Baseline and final JSON timing and plans are in the local ignored raw
report files prefixed `diwan-stabilization-`. The harness resets its app
process, not PostgreSQL or filesystem caches.

Independent reference tests passed for selective and broad terms, short
terms including alias-only poems, stable page ordering, exact counts,
and private, restricted, and revoked-source cases. Browser testing
verified that typing does not submit a full search, and that clicking
a non-opening match opens the original poem. Preflight found 38,150 of
38,150 published candidates eligible. Original-text, poet, source and
poem-row fingerprints matched; 4,396 source-backed meter labels and five
identity links remain. The full suite ran 71 tests: 70 passed, with the
unchanged owner-verification assertion failing for
[the scansion fixture](../tests/fixtures/scansion.json).

Backend stabilization ends here. Continue with permanent public poem
and poet URLs, server-visible metadata, and crawlability checks in the
next phase. Do not move exhaustive queries into live suggestions or
hide broad-search failures with partial counts.

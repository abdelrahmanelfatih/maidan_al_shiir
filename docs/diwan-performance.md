# Diwan performance and metadata baseline

## Reproduce

From the project root with the local PostgreSQL corpus and the usual database
configuration, run:

```powershell
node server/db/benchmark-diwan.js
```

Redirect stdout to retain the JSON report. The harness binds an ephemeral
loopback port, turns private preview off, and exercises the actual Express
routes with no concurrent imports. It uses no account, proxy, CDN or public
cache. It makes three serial warm-up requests per case, measures 30 serial
requests per case, then mixes 20 requests per case across eight worker loops.
Timing covers the request through consumption of the response body, but not
browser rendering. Successful response times use nearest-rank median and p95;
body sizes are uncompressed bytes excluding headers. Errors are reported
separately; a run with errors exits nonzero. Run on an otherwise idle host and
compare only like-for-like samples, recording dataset and environment changes.

The sample is a deterministic, approximately ten-verse complete poem from a
fixed window of ordered public slugs. The search fixture is `يا ليل`. Today the
public search matches titles, poet names and **opening** verse text, not every
verse. The combined filter is query plus Abbasid period; it does not measure
meter, genre or collection facets that the current API does not expose.
Pagination compares page 1 and page 20 at 25 poems per page with the same period
filter. The emitted scenario URLs identify the exact parameters.

After HTTP timing, the harness captures each route's actual SQL on a separate
request, then runs `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` with the same
parameters in a read-only transaction. The JSON includes the full plans and
PostgreSQL row estimates and analyze timestamps. Do not include EXPLAIN in
latency measurements: it executes the queries and introduces its own overhead.

## Measured baseline — 2026-12-27

Windows x64 (build 26300), 12 logical CPUs, 16 GiB RAM, Node 20.16.0,
PostgreSQL 18.2 with 128 MB shared buffers, and a 10-connection pool.
The public predicate matched 38,150 poems, 426,965 verses and 281 poets.
PostgreSQL estimated 47,244 total poem rows and 550,881 total verse rows;
the poem, verse and poet tables last auto-analyzed on December 26.
The detail sample was `bayanat-arwikisource-100565` (11 verses).

| API scenario | Serial median / p95 (ms) | Mixed, 8 workers median / p95 (ms) | Body bytes |
| --- | ---: | ---: | ---: |
| Individual poem by slug | 54.56 / 355.62 | 123.68 / 327.21 | 4,341 |
| Poet directory, first 36 | 2,268.97 / 3,540.36 | 6,272.59 / 6,909.75 | 8,301 |
| Poet's poems, first 30 | 20.52 / 44.88 | 40.94 / 148.34 | 10,014 |
| Period directory | 916.81 / 1,375.40 | 2,746.66 / 3,111.04 | 1,330 |
| Abbasid poems, first page | 1,769.40 / 2,759.68 | 5,237.36 / 5,921.71 | 11,747 |
| Arabic opening-verse/title/poet search | 1,287.26 / 1,924.92 | 3,823.70 / 4,338.08 | 10,976 |
| Same search + Abbasid period | 995.92 / 1,509.11 | 2,511.64 / 2,952.66 | 10,511 |
| Abbasid poems, page 20 | 1,840.92 / 2,729.84 | 5,428.29 / 6,192.92 | 11,068 |

Body sizes were constant for each fixture. Error rate was 0% for every case
(0/240 serial and 0/160 mixed). Poem retrieval and search missed their 150 ms
and 300 ms p95 targets on this run. Serial ran before mixed, and the corpus
and buffers were not reset. The poem detail's lower mixed p95 is not evidence
that concurrency improves latency. These are single-host, warm repeated-query
measurements, not projected production capacity.

### What the query plans show

| Scenario | Observed plan evidence | Next query-level experiment |
| --- | --- | --- |
| Poem detail | The UUID-to-text-or-slug lookup used a bitmap heap scan (30.3 ms; 4,590 shared hits). Navigation sorted and returned 163 siblings internally to select two. | Compare indexable ID and slug lookups and fetch only neighboring rows in the current ordering. Preserve compatibility with both address types. |
| Poet directory | Count and list took 492 and 1,485 ms. The list aggregated all eligible poems; the correlated verse totals ran 36 times and performed 20,788 verse index probes. | Aggregate eligible counts once per request instead of rerunning work for each poet; consider public counters only after measuring the revised query. |
| Period directory | The plan aggregated a sequential scan of 550,881 verse rows before joining public poems; 24,656 shared blocks were read in the sampled plan (838 ms total). | Aggregate over eligible poems first; measure whether publication-aware cached totals would remove enough work to justify invalidation. |
| Period paging | Both page queries bitmap-scanned 38,150 poems and joined 18,535 Abbasid candidates. The page-20 plan decorated 500 rows to return 25, versus 25 on page 1. | Page the stable eligible IDs before fetching per-row verse metadata. Benchmark deeper offsets before considering a cursor API. |
| Arabic search and combined filter | Count and list each probed opening verses per candidate: 38,098 loops for unfiltered search and 18,512 with the selected period. The unfiltered count and list took 490 and 479 ms in EXPLAIN. | Test set-based matching over normalized text with an index suited to substring semantics; the current poem-first B-tree is used for per-poem probes, not global term lookup. Compare results and plans before adding indexes or expanding to all verses. |

These measurements point first to query shape, work before pagination, and
repeated aggregate computation; they do not yet justify new infrastructure.

## After query and index optimization

Same local Windows host, Node 20.16.0, PostgreSQL 18.2, public dataset, sample
routes, warm-ups, and worker counts as the baseline. Both runs measured 400
requests. Each row shows **median / p95 in ms**. Every scenario had a 0% error
rate in both runs; the uncompressed body size for each fixture was unchanged.

| Scenario | Serial before | Serial after | Eight workers before | Eight workers after | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Poem by slug | 54.56 / 355.62 | 11.15 / 27.74 | 123.68 / 327.21 | 21.53 / 46.00 | 4,341 |
| Poet directory | 2,268.97 / 3,540.36 | 355.29 / 672.53 | 6,272.59 / 6,909.75 | 1,052.80 / 1,316.61 | 8,301 |
| Poet's poems | 20.52 / 44.88 | 9.82 / 23.84 | 40.94 / 148.34 | 17.78 / 39.75 | 10,014 |
| Period directory | 916.81 / 1,375.40 | 318.28 / 523.40 | 2,746.66 / 3,111.04 | 862.78 / 1,111.13 | 1,330 |
| Abbasid poems, page 1 | 1,769.40 / 2,759.68 | 189.48 / 354.37 | 5,237.36 / 5,921.71 | 617.84 / 776.35 | 11,747 |
| Arabic opening-verse/title/poet search | 1,287.26 / 1,924.92 | 23.82 / 80.98 | 3,823.70 / 4,338.08 | 58.60 / 154.90 | 10,976 |
| Same search + Abbasid period | 995.92 / 1,509.11 | 24.84 / 50.45 | 2,511.64 / 2,952.66 | 56.48 / 113.11 | 10,511 |
| Abbasid poems, page 20 | 1,840.92 / 2,729.84 | 237.64 / 440.71 | 5,428.29 / 6,192.92 | 723.78 / 1,029.17 | 11,068 |

The tested poem and Arabic search paths met their respective p95 targets under
both workloads. No HTTP results or public aggregates are cached. Per-poem
verse counts are maintained in the same transaction as verse changes; reads
re-evaluate publication and source restrictions. There is no application-cache
cold/warm split; PostgreSQL buffer state was not reset and cold latency remains
unmeasured. Opening-verse search and the combined query are representative
fixtures, not claims about all queries or deployment environments.

### Query changes and remaining costs

- Search now unions candidate IDs from titles, poet names and opening verses,
  deduplicates once, gates publication, and paginates before retrieving
  display metadata. The old fixture performed 38,098 correlated opening-verse
  probes per count/list query; the new single statement used the GIN index
  once (102 opening-verse candidates, 78 after the original substring check).
  Both title indexes participated. Search SQL took 18.9 ms in EXPLAIN.
- The application DB role could not install `pg_trgm`. Built-in `text[]`
  GIN indexes over three-character windows provide an exact-match candidate
  prefilter for literal Arabic terms. The original substring predicate still
  verifies order and contiguity. Short, wildcard, mixed-script and non-Arabic
  queries retain the unfiltered substring path. No similarity results are
  mixed into exact results or ranked ahead of them. A future expansion to
  non-opening verses, richer aliases or fuzzy matching should be benchmarked
  separately and keep fuzzy candidates in a lower tier.
- Poem retrieval uses the unique slug index (or native UUID lookup), returns
  only the requested poem's verses and two neighbor summaries in one database
  statement, and does not send the full sibling list to Node. The sample plan
  took 4.6 ms.
- Period/poet directories no longer scan the verses relation for totals.
  They aggregate the eligible poem rows and stored verse counts; the sampled
  plans took 277 and 367 ms. With eight workers, both still exceed one second
  at p95. Period poem lists still count and sort up to 18,535 candidates for
  the tested period. Only the 25 requested page entries fetch opening text,
  including on page 20. These live eligible-set aggregates and sorts are the
  next measured bottleneck. Benchmark a publication-aware summary or ordered
  pagination before introducing a shared cache or external service.

## Metadata organization

Treat this as an evidence-first phase. Use existing IDs and source evidence for
cross-space references. Keep normalized strings derived and preserve display
spellings, original verse text, and source notes. Review period, poet-name
collisions and meter evidence separately: a poet's primary period need not
equal every poem's period, normalized names can collide, and verse-level meter
coverage is not a verified poem-level classification. Do not infer genres from
themes or expose unresolved labels as established facts.

The baseline found no eligible poem assigned to the explicit `unknown`
period, five normalized spellings shared by multiple publicly represented
poet IDs, and 38,135 eligible poems with an opening verse but no meter on
that verse. Start author cleanup by reviewing those five collision groups as
identity candidates, not automatic merges. Audit sourced period assignments
despite the absence of `unknown`; defer a public meter facet until coverage and
verification can be shown. The harness reruns these diagnostics without
changing the corpus.

The collision audit compares the poet profiles, not the periods of
their individual poems:

| Public profile variants | Public poems by profile | Primary period evidence to review |
| --- | ---: | --- |
| أبو إسحاق الإلبيري / أبو اسحاق الالبيري | 7 / 2 | Both Andalusian |
| الخبز أرزي / الخُبز أَرزي | 350 / 1 | Both Abbasid |
| الوأواء الدمشقي / الواواء الدمشقي | 311 / 58 | Both Abbasid |
| زهير بن أبي سلمى / زهير بن أبي سُلمى | 8 / 1 | Pre-Islamic vs. unknown |
| معروف الرُّصافي / معروف الرصافي | 161 / 80 | Nahda vs. modern |

All ten profiles lack dates and recorded aliases. Review the underlying
attributions before establishing aliases or redirects. For the last two
groups, resolve the profile-level period discrepancy with evidence rather than
propagating either value to all poems.

### Implemented metadata foundation

All five collision groups now have a canonical identity link. It is a
non-destructive merge at the identity layer: existing public profile UUIDs
and poem attribution links still work and the directory still counts 281
published profiles. New internal consumers can resolve the reviewed variants
through the canonical links. Each link records the source anchors and author
identifier; no link was inferred from normalized spelling alone.

- Al-Ilbīrī and al-Waʾwāʾ match the single-author OpenITI diwans and the Bayanat
  author identifiers Q11903899 and Q6738660. Both variants of al-Khubz Arzī
  have Bayanat author Q12186911 and the same reported death year, 938.
- Zuhayr's legacy muʿallaqa profile had an unknown **profile** period; its
  poem was already pre-Islamic. The canonical profile is pre-Islamic, in
  agreement with OpenITI and the [biographical authority](https://islamansiklopedisi.org.tr/zuheyr-b-ebu-sulma).
- Al-Ruṣāfī's Bayanat author Q4164543 and the [audited Hindawi diwan](https://www.hindawi.org/books/51703160/)
  identify the same poet, who died in 1945. [His biography](https://islamansiklopedisi.org.tr/maruf-er-rusafi)
  supports the identity link but does not establish a unique boundary between
  Nahda and modern. Both source period assignments are preserved.

Recovered **4,396 poem-level meter labels**: 4,308 OpenITI source headings
and 88 previously admitted al-Barudi blocks from Hallberg's audited Hindawi
witness. The reconciliation uses cached editions only, requires an exact
match of all ordered hemistichs, and preserves the printed label, source
location and witness checksum. Recognized labels resolve to the existing
meter families, with named forms such as [مخلع البسيط](https://drshabansalah.com/books/almfyd-fy-ozn-alksyd/read#page=54)
retained verbatim in the evidence. These are source attestations, not fresh
scansions. No verse-level meter was assigned.

Of the 5,028 examined complete public poems, 383 had placeholders or a
non-registry form and 249 lacked an exact unique witness match. Across the
entire public corpus, 33,754 poems have no recovered poem-level evidence in
this pass, and 38,135 still lack an opening-verse meter assignment in the
verse records. The cached Bayanat schema has no structured meter column.
Its genre evidence is generally the broad label “poetry”; the eight
nonempty genre-label arrays in the poetry subset included only two works
with more specific category labels. Do not promote those heterogeneous
category labels into a shared genre taxonomy. No new genre or collection
memberships were inferred; existing edition membership stays in source
and edition metadata.

To repeat the evidence pass without writing, run against the local corpus
after migrations, from an environment with the existing Hallberg
preparation dependencies:

```powershell
python -B server/db/prepare-hallberg.py --barudi-meter-evidence |
  Set-Content -Encoding utf8 server/data/corpus/raw/diwan-barudi-meter-evidence.json
node server/db/recover-diwan-meters.js --hallberg-evidence server/data/corpus/raw/diwan-barudi-meter-evidence.json
```

The reconciliation writes only with `--apply` and never replaces an existing
evidence row. Do not rerun corpus imports to recover metadata.

### Correctness checks

Compared 29 full repository responses with the old implementation, including
diacritics, partial phrases, explicit wildcards, combined filters, later and
empty pages, and UUID/slug retrieval. A private UUID and slug still returned
no poem. All 47,244 maintained counts matched the underlying verse rows.
Count triggers passed insert, update, move and delete checks in rolled-back
temporary tables.

For future facets, define the controlled vocabulary and provenance before
backfilling. Publish corrections only through the existing eligibility and
review rules. Benchmark proposed facet queries against the public predicate and
current corpus before adding indexes, caches or precomputed counts. No metadata
records or publication states were changed by this measurement.

## Browser verification

LCP ≤2.5 s and INP ≤200 ms are engineering targets, not results from this harness.
Measure LCP on a public poem deep link and INP on search/filter and pagination
interactions with a documented browser, device and network profile. Report
lab traces separately from real-user p75 if field data becomes available. Do
not infer these metrics from API latency. The current collection page is
client-rendered; verify crawler-visible poem URLs separately before claiming
independent indexability.

## Follow-up

See [directory optimization and full-verse search](./diwan-directory-search.md)
for the next benchmark run, publication checks, and search index costs.

# Diwan permanent public pages

## Recovery check

The worktree was clean at the start of this phase. The existing
[stabilization report](./diwan-backend-stabilization.md), bounded PostgreSQL
warm-up, search admission queue, abort handling, and explicit exhaustive
search controls were present. The local migration ledger matched all 12
migration files, and 12 targeted stabilization tests passed. No recovery
patch or new migration was needed, and the performance investigation was
not repeated.

## URL contract

| URL | Purpose |
| --- | --- |
| `/diwan` and `/diwan?page=2` | Crawlable, paginated poet directory |
| `/diwan/poems/<poem-uuid>` | Permanent poem page |
| `/diwan/poems/<poem-uuid>#verse-<verse-uuid>` | Link to a specific stored verse; the canonical remains the poem URL |
| `/diwan/poets/<poet-uuid>` and `?page=2` | Permanent poet profile and its paginated poem list |

Existing UUIDs avoid title and name collisions. Keep poem, poet, and
verse UUIDs immutable through editorial changes. Legacy public
`/collection.html?poemId=…` and `?poetId=…` URLs redirect with 301 to the
verified public record; existing corpus slugs and noncanonical UUID casing
redirect to the same poem UUID. The main interactive collection remains
available, and full-verse matches link directly to their verse anchors.
Verified poet identity variants retain their original profiles and
attributions, with a link to the connected public canonical identity.
Future periods and collections can take their own resource namespaces
under `/diwan` without changing these URLs.

## Rendering and crawler controls

Express renders the Arabic RTL HTML using the existing repositories,
including the original Arabic verses, separate stacked sadr and ajuz,
poet attribution, availability as complete or excerpt, period and
source-backed poem meter when known, source edition, license and attribution.
Bayanat/Wikisource records include the verified source revision and
contributor history links. No new classification is inferred.
Poet pages render the available biography/aliases and only the selected
page of eligible poems. Breadcrumbs, previous/next links, and the directory
work without client JavaScript.

Titles, descriptions, canonical URLs, Open Graph metadata and escaped
JSON-LD derive from the same visible records; the poem uses
[Schema.org CreativeWork](https://schema.org/CreativeWork). Poet listing
pages beyond page one are self-canonical so their poem links are available
to crawlers. No search-query or facet combinations are generated as SEO
pages. As literary reference pages rather than keyword permutations, the
templates have a strong structural fit: each contains distinct text or
documented authorship, source provenance and an actual browsing task.
Search demand, crawl coverage and ranking were not assessed.

Public HTML uses the existing publication predicate (including live source
rights checks) with preview always off. Missing, unpublished, restricted,
and newly revoked records return the same 404. Preview-only work can
still be inspected through its existing authorized loopback path, with
no sitemap output or indexable response.

`/sitemap.xml` is a [protocol sitemap index](https://www.sitemaps.org/protocol.html).
It advertises the poet/directory file and 16 poem shards by UUID prefix.
Each child is computed on its own request using a bounded, ID-only SQL
query under the live public gate. Ordinary poem and poet requests neither
enumerate the corpus nor build sitemaps. The index itself does not query
the database. HTML and sitemaps are sent with `Cache-Control: no-store`,
so there is no persisted snapshot to serve after a rights revocation.
The present XML contains 38,150 poem URLs, 281 poet URLs and the library
directory, without duplicates or a preview record.

## Deployment

1. Configure the confirmed HTTPS origin in `PUBLIC_BASE_URL`. Do not use
   an incoming Host header as canonical metadata. Redirect HTTP or
   alternate hostnames at the deployment edge to the confirmed host.
2. Set `NODE_ENV=production` and only then opt in with
   `PUBLIC_INDEXING=true`. Without that combination and a valid,
   non-loopback HTTPS origin, the app sends noindex headers, serves a
   disallow-all robots file, and does not serve sitemap children.
3. Preserve the no-store headers at the edge. Robots directives are not
   an access-control mechanism; the database eligibility gate remains
   mandatory even on preview and crawler requests.
4. Check production status codes, canonical metadata, sitemap contents
   and proxy behavior before submitting the sitemap. If a poem shard
   approaches 50,000 URLs, set `PUBLIC_SITEMAP_PREFIX_LENGTH=2` to split
   into 256 smaller ranges. An over-limit file fails rather than
   silently omitting poems. Monitor the much smaller poet file as the
   catalog grows.

## Verification

The focused HTTP, search, admission and publication suites passed, and
preflight passed for all 38,150 published candidates. Sitemap poem IDs were
compared against a separate query using the original publication policy.
All 17 child files were parsed with an XML parser and contained 38,432
unique absolute URLs on the configured test origin. Source revocation
and nonpublic statuses were exercised in transaction-local fixture tables,
not on the corpus. Browser tests checked stacked verse geometry at 1,280
and 390 px, navigation from a poem to a poet and another poem with script
execution disabled, and navigation from a non-opening search match to
its exact verse anchor.

### Local HTML performance

Windows x64, Node 20.16.0, PostgreSQL 18.2, uncompressed loopback HTTP.
The final run used the full published corpus, 30 serial samples per route
and two 20-sample mixed runs with eight workers. Four connections were
opened on startup; the repeated burst reused the pool. All 280 measured
requests succeeded. Single-query plans are single executions, not
estimates of end-to-end response time.

| HTML page | First touch (ms) | Serial median / p95 (ms) | First mixed median / p95 (ms) | Warm mixed median / p95 (ms) | Bytes | SQL plan (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 11-verse poem | 58.24 | 18.93 / 45.63 | 30.92 / 108.06 | 28.14 / 79.51 | 7,163 | 13.54 |
| Poet profile | 37.41 | 19.33 / 44.66 | 27.07 / 212.21 | 31.92 / 88.30 | 7,033 | 21.86 |
| Poet profile, page 2 | 23.18 | 20.84 / 47.95 | 29.88 / 97.50 | 27.95 / 95.21 | 7,122 | 11.39 |
| Poet directory | 58.51 | 60.16 / 154.47 | 87.91 / 169.94 | 110.16 / 251.22 | 6,965 | 141.74 |

Each page issued one SQL statement. The directory retained its exact
live aggregation and remains the heaviest route. The first burst still
had individual 596–642 ms requests while the pool expanded; the
slowest spent 381 ms acquiring a new client. A preliminary run also
observed first-burst p95 of 1.20 s for the poem and 439 ms for the directory
with warm p95 below 96 ms for all routes. These are localhost figures, not
production guarantees.

Reproduce from the repository root:

```powershell
node server/db/benchmark-diwan.js --public-pages --warm-pool
$env:DIWAN_SEARCH_TEST_LOCAL='true'
node --test tests/diwanPublic.test.js tests/diwanVerseSearch.test.js tests/diwan.test.js tests/publicationEligibility.test.js
npm run db:publication-preflight
```

The local ignored report `server/data/corpus/raw/diwan-public-html-final.json`
contains unrounded measurement context and captured SQL plans.

Next: build the library discovery experience on top of the existing
stable URLs, starting with literary-period browsing and documented
collections. Verify production crawlability after the real origin is
configured rather than claiming indexing or rankings from local tests.

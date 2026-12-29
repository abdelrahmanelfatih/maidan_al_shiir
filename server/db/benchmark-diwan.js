// Run against the local PostgreSQL corpus, not a production service.
process.env.DATA_BACKEND = "postgres";
process.env.DIWAN_LOCAL_PREVIEW = "false";
require("dotenv").config();

const os = require("node:os");
const { once } = require("node:events");
const { performance } = require("node:perf_hooks");
const { createServer } = require("node:http");
const { AsyncLocalStorage } = require("node:async_hooks");
const moduleStarted = performance.now();
const app = require("../index");
const appModuleMs = performance.now() - moduleStarted;
const { getPool, preparePostgres, closePool } = require("./pool");
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require("../lib/publicationEligibility");

const WARMUPS = 3;
const SERIAL_SAMPLES = 30;
const MIXED_SAMPLES = 20;
const CONCURRENCY = 8;
const VERSE_QUERY = "يا ليل";
const timings = new AsyncLocalStorage();

function instrumentPool(pool) {
  const newClients = new WeakSet();
  pool.on("connect", client => newClients.add(client));
  const connect = pool.connect;
  pool.connect = function (callback) {
    const spans = timings.getStore();
    if (!spans || typeof callback !== "function") return connect.apply(this, arguments);
    const started = performance.now();
    const queued = this.idleCount === 0 && this.totalCount >= this.options.max;
    return connect.call(this, (err, client, release) => {
      const acquired = performance.now() - started;
      const key = client && newClients.delete(client) ? "newClient" : queued ? "poolQueue" : "reuse";
      spans[key] += acquired;
      spans.acquire += acquired;
      callback(err, client, release);
    });
  };
  const query = pool.query;
  pool.query = async function (...args) {
    const spans = timings.getStore();
    if (!spans) return query.apply(this, args);
    const started = performance.now();
    const acquireBefore = spans.acquire;
    try {
      return await query.apply(this, args);
    } finally {
      spans.sql += performance.now() - started - (spans.acquire - acquireBefore);
    }
  };
}

const publicPoems = `
  FROM poems p LEFT JOIN sources s ON s.id = p.source_id
  WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}
`;

async function describeCorpus(pool) {
  const { rows: [info] } = await pool.query(`
    WITH eligible AS (
      SELECT p.id, p.poet_id, p.literary_period_id ${publicPoems}
    )
    SELECT
      (SELECT count(*)::int FROM eligible) AS poems,
      (SELECT count(*)::int FROM verses v JOIN eligible e ON e.id = v.poem_id) AS verses,
      (SELECT count(DISTINCT poet_id)::int FROM eligible) AS poets,
      (SELECT count(*)::int FROM eligible e JOIN literary_periods lp ON lp.id = e.literary_period_id
       WHERE lp.slug = 'unknown') AS "unknownPeriod",
      (SELECT count(*)::int FROM eligible e JOIN verses v ON e.id = v.poem_id
       WHERE v.verse_order = 1 AND v.bahr_id IS NULL) AS "missingOpeningMeter",
      (SELECT count(*)::int FROM (
        SELECT po.normalized_name FROM poets po JOIN eligible e ON e.poet_id = po.id
        GROUP BY po.normalized_name HAVING count(DISTINCT po.id) > 1
      ) aliases) AS "sharedNormalizedPoetNames",
      current_setting('server_version') AS "postgresVersion",
      current_setting('shared_buffers') AS "sharedBuffers"
  `);
  const { rows: stats } = await pool.query(`
    SELECT relname, n_live_tup, n_dead_tup, last_analyze, last_autoanalyze
    FROM pg_stat_user_tables WHERE relname IN ('poems', 'verses', 'poets')
    ORDER BY relname
  `);
  const { rows: [sample] } = await pool.query(`
    SELECT candidate.id AS "poemId", corpus_slug, candidate.poet_id::text AS "poetId"
    FROM (SELECT p.id, p.corpus_slug, p.poet_id ${publicPoems}
      AND p.completeness_status = 'complete' AND p.corpus_slug IS NOT NULL
      ORDER BY p.corpus_slug LIMIT 100 OFFSET 500) candidate
    JOIN verses v ON v.poem_id = candidate.id
    GROUP BY candidate.id, candidate.corpus_slug, candidate.poet_id
    ORDER BY abs(count(*) - 10), candidate.corpus_slug
    LIMIT 1
  `);
  if (!sample) throw new Error("The benchmark requires at least 501 eligible complete poems with corpus slugs.");
  return { info, stats, sample };
}

async function request(origin, route) {
  const started = performance.now();
  try {
    const endpoint = route.startsWith("/diwan") ? route : "/api/diwan" + route;
    const response = await fetch(origin + endpoint, { signal: AbortSignal.timeout(15_000) });
    const bytes = (await response.arrayBuffer()).byteLength;
    const server = Object.fromEntries((response.headers.get("server-timing") || "").split(", ")
      .filter(Boolean).map(entry => {
        const [name, duration] = entry.split(";dur=");
        return [name, Number(duration)];
      }));
    return { ms: performance.now() - started, server, bytes, status: response.status };
  } catch (error) {
    return { ms: performance.now() - started, bytes: null, status: error.name };
  }
}

function summarize(results) {
  const percentile = (values, p) => {
    const ordered = [...values].sort((a, b) => a - b);
    return ordered.length ? ordered[Math.ceil(p * ordered.length) - 1] : null;
  };
  const successes = results.filter(result => result.status === 200);
  const latencies = successes.map(result => result.ms);
  const times = key => successes.map(result => result.server[key]).filter(Number.isFinite);
  const sizes = successes.map(result => result.bytes);
  const rounded = number => number === null ? null : Number(number.toFixed(2));
  const errors = {};
  for (const { status } of results) {
    if (status !== 200) errors[status] = (errors[status] || 0) + 1;
  }
  return {
    requests: results.length,
    medianMs: rounded(percentile(latencies, 0.5)),
    p95Ms: rounded(percentile(latencies, 0.95)),
    p95ToHeadersMs: rounded(percentile(times("handler"), 0.95)),
    p95SqlRoundTripMs: rounded(percentile(times("sql"), 0.95)),
    p95PoolAcquireMs: rounded(percentile(times("acquire"), 0.95)),
    newClientAcquireMs: times("newClient").filter(Boolean),
    queuedAcquireMs: times("poolQueue").filter(Boolean),
    slowestRequests: [...successes].sort((a, b) => b.ms - a.ms).slice(0, 2)
      .map(result => ({ ms: rounded(result.ms), ...result.server })),
    medianBodyBytes: percentile(sizes, 0.5),
    maxBodyBytes: sizes.length ? Math.max(...sizes) : null,
    errorRate: (results.length - successes.length) / results.length,
    errors
  };
}

async function measure(origin, scenarios, repetitions, concurrency) {
  const results = Object.fromEntries(scenarios.map(({ name }) => [name, []]));
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < scenarios.length * repetitions) {
      const { name, route } = scenarios[next++ % scenarios.length];
      results[name].push(await request(origin, route));
    }
  }));
  return Object.fromEntries(Object.entries(results).map(([name, samples]) => [name, summarize(samples)]));
}

async function explain(pool, origin, scenarios) {
  // Capture the actual route SQL and bound parameters after measuring latency.
  const originalQuery = pool.query;
  const captured = {};
  let statements;
  pool.query = function (sql, params) {
    statements.push({ sql, params });
    return originalQuery.apply(this, arguments);
  };
  try {
    for (const { name, route } of scenarios) {
      statements = [];
      const { status } = await request(origin, route);
      if (status === 200) captured[name] = statements;
    }
  } finally {
    pool.query = originalQuery;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    await client.query("SET LOCAL statement_timeout = '15s'");
    const plans = {};
    for (const [name, queries] of Object.entries(captured)) {
      plans[name] = [];
      for (const { sql, params } of queries) {
        const { rows } = await client.query("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + sql, params);
        // Parameters can be recovered from the scenario URLs; don't print returned rows.
        plans[name].push(rows[0]["QUERY PLAN"][0]);
      }
    }
    await client.query("ROLLBACK");
    return plans;
  } finally {
    // Destroy this dedicated connection even if EXPLAIN failed in its transaction.
    client.release(true);
  }
}

async function run() {
  const pool = getPool();
  const readyStarted = performance.now();
  const useWarmup = process.argv.includes("--warm-pool");
  const startup = useWarmup ? await preparePostgres() : await (async () => {
    const client = await pool.connect();
    const firstConnectMs = performance.now() - readyStarted;
    const probe = performance.now();
    try {
      await client.query("SELECT 1");
      return { firstConnectMs, probeSqlMs: performance.now() - probe, warmClients: 1 };
    } finally {
      client.release();
    }
  })();
  const coldPoolProbeMs = performance.now() - readyStarted;
  const warmupReadySinceProcessMs = process.uptime() * 1000;
  const { info, stats, sample } = await describeCorpus(pool);
  const search = encodeURIComponent(VERSE_QUERY);
  let scenarios = [
    { name: "poem", route: "/poems/" + encodeURIComponent(sample.corpus_slug) },
    { name: "poets", route: "/poets?page=1&limit=36" },
    { name: "poetPoems", route: "/poets/" + sample.poetId + "?page=1&limit=30" },
    { name: "periods", route: "/periods" },
    { name: "periodPoems", route: "/poems?period=abbasid&page=1&limit=25" },
    { name: "openingVerseSearch", route: "/poems?q=" + search + "&page=1&limit=25" },
    { name: "combined", route: "/poems?q=" + search + "&period=abbasid&page=1&limit=25" },
    { name: "laterPage", route: "/poems?period=abbasid&page=20&limit=25" }
  ];
  const fullVerses = process.argv.includes("--full-verses");
  const broadVerses = process.argv.includes("--broad-verses");
  const publicPages = process.argv.includes("--public-pages");
  const periodPages = process.argv.includes("--period-pages");
  const collectionPages = process.argv.includes("--collection-pages");
  const meterPages = process.argv.includes("--meter-pages");
  const purposePages = process.argv.includes("--purpose-pages");
  const summaryOnly = process.argv.includes("--summary-only");
  if ([fullVerses, broadVerses, publicPages, periodPages, collectionPages, meterPages, purposePages].filter(Boolean).length > 1) {
    throw new Error("Choose one benchmark workload.");
  }
  const verseRoute = (q, filters = {}) => "/verse-search?" + new URLSearchParams({ q, ...filters });
  if (collectionPages) {
    const collection = "/diwan/collections/muallaqat-al-zawzani";
    const hamasa = "/diwan/collections/hamasa-al-marzuqi";
    scenarios = [
      { name: "collectionDirectoryHtml", route: "/diwan/collections" },
      { name: "collectionHtml", route: collection },
      { name: "collectionFilteredHtml", route: collection + "?q=" + encodeURIComponent("زهير") },
      { name: "hamasaHtml", route: hamasa },
      { name: "hamasaPassageSearchHtml", route: hamasa + "?q=" + encodeURIComponent("العيس") },
      { name: "mufaddaliyyatHtml", route: "/diwan/collections/mufaddaliyyat-shakir-harun" },
      { name: "khansaEditionHtml", route: "/diwan/collections/al-khansa-diwan-jk007532" }
    ];
  } else if (periodPages) {
    scenarios = [
      { name: "periodDirectoryHtml", route: "/diwan/periods" },
      { name: "abbasidHtml", route: "/diwan/periods/abbasid" },
      { name: "abbasidPage20Html", route: "/diwan/periods/abbasid?page=20" },
      { name: "abbasidPoetsHtml", route: "/diwan/periods/abbasid?view=poets" },
      { name: "abbasidSearchHtml", route: "/diwan/periods/abbasid?q=" + search }
    ];
  } else if (meterPages) {
    scenarios = [
      { name: "meterDirectoryHtml", route: "/diwan/meters" },
      { name: "meterDetailHtml", route: "/diwan/meters/tawil" },
      { name: "meterCombinedFilterHtml", route: "/diwan/meters/tawil?q=" + search + "&period=abbasid" }
    ];
  } else if (purposePages) {
    scenarios = [
      { name: "purposeDirectoryHtml", route: "/diwan/purposes" },
      { name: "purposeDetailHtml", route: "/diwan/purposes/hamasa" },
      { name: "purposeCombinedFilterHtml", route: "/diwan/purposes/hamasa?q=" + search + "&period=abbasid&meter=tawil" }
    ];
  } else if (publicPages) {
    scenarios = [
      { name: "poemHtml", route: "/diwan/poems/" + sample.poemId },
      { name: "poetHtml", route: "/diwan/poets/" + sample.poetId },
      { name: "poetPageTwoHtml", route: "/diwan/poets/" + sample.poetId + "?page=2" },
      { name: "libraryHtml", route: "/diwan" }
    ];
  } else if (fullVerses) {
    const { rows: [interior] } = await pool.query(`
      SELECT v.sadr, v.ajuz FROM poems p JOIN verses v ON v.poem_id = p.id
      WHERE p.corpus_slug = $1 AND v.verse_order > 1 AND v.sadr IS NOT NULL AND v.ajuz IS NOT NULL
      ORDER BY v.verse_order DESC LIMIT 1`, [sample.corpus_slug]);
    const { normalizeText } = require("../lib/textSearch");
    const hemistich = normalizeText(interior.ajuz);
    const words = hemistich.split(" ");
    const partial = words.length > 1
      ? words.slice(0, Math.min(3, words.length - 1)).join(" ")
      : [...hemistich].slice(0, -1).join("");
    if (!partial) throw new Error("The benchmark requires a nonempty partial hemistich.");
    scenarios = [
      { name: "exactBayt", route: verseRoute(interior.sadr + " " + interior.ajuz) },
      { name: "exactAjuz", route: verseRoute(interior.ajuz) },
      { name: "partialAjuz", route: verseRoute(partial) },
      { name: "filteredOpening", route: verseRoute("على قدر أهل العزم", { period: "abbasid", poet: "المتنبي" }) }
    ];
  } else if (broadVerses) {
    scenarios = [
      { name: "broadIndexed", route: verseRoute("الليل") },
      { name: "shortFallback", route: verseRoute("من") }
    ];
  }
  instrumentPool(pool);
  // Only the isolated harness exposes these timing headers.
  const server = createServer((req, res) => {
    const started = performance.now();
    const spans = { acquire: 0, newClient: 0, poolQueue: 0, reuse: 0, sql: 0 };
    const writeHead = res.writeHead;
    res.writeHead = function (...args) {
      this.setHeader("Server-Timing", Object.entries({ ...spans, handler: performance.now() - started })
        .map(([key, duration]) => key + ";dur=" + duration.toFixed(2)).join(", "));
      return writeHead.apply(this, args);
    };
    timings.run(spans, () => app(req, res));
  }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    // A fresh process first touch, not a claim of cold PostgreSQL buffers.
    const firstTouch = await measure(origin, scenarios, 1, 1);
    const warmups = broadVerses ? 1 : WARMUPS;
    if (warmups > 1) await measure(origin, scenarios, warmups - 1, 1);
    const serial = await measure(origin, scenarios, broadVerses ? 5 : SERIAL_SAMPLES, 1);
    const poolBeforeMixed = pool.totalCount;
    const mixed = await measure(origin, scenarios, broadVerses ? 8 : MIXED_SAMPLES, CONCURRENCY);
    const poolAfterMixed = pool.totalCount;
    const repeatedMixed = !broadVerses ? await measure(origin, scenarios, MIXED_SAMPLES, CONCURRENCY) : null;
    const report = {
      measuredAt: new Date().toISOString(),
      environment: {
        node: process.version, os: os.platform() + " " + os.release(), arch: os.arch(),
        logicalCpus: os.cpus().length, memoryGiB: Math.round(os.totalmem() / 2 ** 30),
        poolMax: pool.options.max,
        transport: `local loopback HTTP, uncompressed ${publicPages || periodPages || collectionPages || meterPages || purposePages ? "HTML" : "JSON"}, preview disabled`
      },
      corpus: info,
      postgresTableStats: stats,
      coldPoolProbeMs,
      startup: { ...startup, appModuleMs, readySinceProcessMs: warmupReadySinceProcessMs, configuredWarmup: useWarmup },
      warmupsPerScenario: warmups,
      scenarios,
      firstTouch,
      serial: { concurrency: 1, results: serial },
      mixed: { concurrency: CONCURRENCY, poolBeforeMixed, poolAfterMixed, results: mixed },
      repeatedMixed: repeatedMixed && { concurrency: CONCURRENCY, results: repeatedMixed },
      plans: summaryOnly ? undefined : await explain(pool, origin, scenarios)
    };
    console.log(JSON.stringify(summaryOnly ? { measuredAt: report.measuredAt, serial: report.serial, mixed: report.mixed, repeatedMixed: report.repeatedMixed } : report, null, 2));
    if ([...Object.values(serial), ...Object.values(mixed), ...Object.values(repeatedMixed || {})]
      .some(result => result.errorRate > 0)) {
      process.exitCode = 1;
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => {
  console.error("Diwan benchmark failed:", error.code || error.message);
  process.exitCode = 1;
}).finally(closePool);

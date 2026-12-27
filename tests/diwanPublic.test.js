const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { publicSite, poemPath, poetPath } = require('../server/lib/diwanPublicUrls');
const { poemPage, escape } = require('../server/views/diwanPublic');

test('indexing requires an explicit public HTTPS origin, not preview or an untrusted origin', () => {
  const env = { PUBLIC_INDEXING: 'true', NODE_ENV: 'production' };
  assert.deepEqual(publicSite({ ...env, PUBLIC_BASE_URL: 'https://diwan.example' }),
    { origin: 'https://diwan.example', indexable: true });
  for (const bad of [undefined, 'http://diwan.example', 'https://127.0.0.1', 'https://user@diwan.example', 'https://diwan.example/a']) {
    assert.equal(publicSite({ ...env, PUBLIC_BASE_URL: bad }).indexable, false);
  }
  assert.equal(publicSite({ ...env, NODE_ENV: 'development', PUBLIC_BASE_URL: 'https://diwan.example' }).indexable, false);
});

test('public poem template escapes text, attributes and structured data', () => {
  const attack = '</script><img src=x onerror=alert(1)>';
  const html = poemPage({ origin: 'https://diwan.example', indexable: true }, {
    poem: { id: 'poem', poetId: 'poet', title: attack, poetName: attack, editionUrl: 'javascript:alert(1)' },
    verses: [{ id: 'verse', verseOrder: 1, text: attack, unitType: 'stanza' }]
  });
  assert.ok(html.includes(escape(attack)));
  assert.ok(!html.includes(attack));
  assert.ok(!html.includes('javascript:'));
  const script = html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1];
  assert.equal(JSON.parse(script)['@graph'][0].name, attack);
  assert.ok(html.includes('id="verse-verse"'));
  assert.ok(html.includes('href="#verse-verse"'));
});

test('public literary HTML and sitemaps are live views of the published corpus',
  { skip: process.env.DIWAN_SEARCH_TEST_LOCAL !== 'true' }, async (t) => {
    require('dotenv').config();
    Object.assign(process.env, {
      DATA_BACKEND: 'postgres', NODE_ENV: 'production',
      PUBLIC_BASE_URL: 'https://diwan.example', PUBLIC_INDEXING: 'true',
      PUBLIC_SITEMAP_PREFIX_LENGTH: '1'
    });
    const app = require('../server/index');
    const repo = require('../server/repositories/diwanRepository');
    const { getPool, closePool } = require('../server/db/pool');
    const pool = getPool();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      await closePool();
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    const get = path => fetch(origin + path, { redirect: 'manual' });
    const sample = await repo.getDiwanPoemById('bayanat-arwikisource-100565');
    assert.ok(sample.verses.length > 1);
    const poemUrl = poemPath(sample.poem.id);
    const poetUrl = poetPath(sample.poem.poetId);
    const verse = sample.verses.at(-1);
    let response = await get(poemUrl);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-robots-tag'), null);
    const html = await response.text();
    assert.match(html, /<html lang="ar" dir="rtl">/);
    assert.ok(html.includes('href="https://diwan.example' + poemUrl + '"'));
    assert.ok(html.includes('href="' + poetUrl + '"'));
    assert.ok(html.includes('id="verse-' + verse.id + '"'));
    assert.ok(html.includes(escape(verse.sadr || verse.text)));
    assert.ok(html.includes(escape(verse.ajuz || verse.text)));
    assert.ok(html.includes(escape(sample.poem.sourceEdition)));
    assert.ok(html.includes('سجل المساهمين'));
    assert.equal((await get(poetUrl)).status, 200);
    assert.equal((await get('/diwan')).status, 200);
    assert.equal((await get(poetUrl + '?page=90000')).status, 404);
    for (const old of ['/collection.html?poemId=' + sample.poem.corpusSlug, '/diwan/poems/' + sample.poem.corpusSlug,
      poemUrl.toUpperCase(), poemUrl + '/']) {
      response = await get(old);
      assert.equal(response.status, 301, old);
      assert.equal(response.headers.get('location'), poemUrl);
    }
    response = await get('/collection.html?poetId=' + sample.poem.poetId + '&page=2');
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), poetUrl + '?page=2');
    response = await get(poetUrl + '?page=2');
    assert.ok((await response.text()).includes('href="https://diwan.example' + poetUrl + '?page=2"'));

    const { rows: [privatePoem] } = await pool.query("SELECT id FROM poems WHERE visibility = 'private' LIMIT 1");
    assert.equal((await get(poemPath(privatePoem.id))).status, 404);
    assert.equal((await get('/collection.html?poemId=' + privatePoem.id)).status, 404);
    assert.equal((await get('/api/diwan/poems/' + sample.poem.id)).status, 200);
    const opening = await get('/api/diwan/poems?q=' + encodeURIComponent('يا ليل'));
    assert.ok((await opening.json()).total > 0);
    const nonOpening = await get('/api/diwan/verse-search?q=' + encodeURIComponent(verse.ajuz));
    assert.ok((await nonOpening.json()).poems.some(poem => poem.id === sample.poem.id));

    const shard = '/sitemap-poems-' + sample.poem.id[0] + '.xml';
    response = await get('/sitemap.xml');
    assert.match(response.headers.get('content-type'), /application\/xml/);
    const index = await response.text();
    const shards = [...index.matchAll(/<loc>https:\/\/diwan\.example(\/sitemap-poems-[0-9a-f]\.xml)<\/loc>/g)];
    assert.equal(shards.length, 16);
    assert.ok(index.includes('https://diwan.example/sitemap-poets.xml'));
    const sitemapBodies = [];
    // Crawl sequentially so the test does not create a burst of DB connections.
    for (const [, path] of shards) {
      const xml = await get(path);
      assert.equal(xml.status, 200);
      sitemapBodies.push(await xml.text());
    }
    const published = sitemapBodies.flatMap(xml => [...xml.matchAll(/<loc>https:\/\/diwan\.example\/diwan\/poems\/([0-9a-f-]+)<\/loc>/g)].map(match => match[1]));
    const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../server/lib/publicationEligibility');
    const { rows: eligible } = await pool.query(`SELECT p.id FROM poems p JOIN sources s ON s.id = p.source_id
      WHERE p.poet_id IS NOT NULL AND ${PUBLIC_POEM_ELIGIBILITY_SQL} ORDER BY p.id`);
    assert.deepEqual(published, eligible.map(row => row.id));
    const poetMap = await (await get('/sitemap-poets.xml')).text();
    assert.ok(poetMap.includes('https://diwan.example' + poetUrl));
    assert.ok((await (await get('/robots.txt')).text()).includes('https://diwan.example/sitemap.xml'));

    // Change only temporary copies on a dedicated connection, never the corpus.
    const client = await pool.connect();
    const originalQuery = pool.query;
    try {
      await client.query('BEGIN');
      await client.query('CREATE TEMP TABLE poems AS SELECT * FROM public.poems WHERE id = $1', [sample.poem.id]);
      await client.query('CREATE TEMP TABLE sources AS SELECT s.* FROM public.sources s JOIN pg_temp.poems p ON p.source_id = s.id');
      pool.query = client.query.bind(client);
      assert.equal((await get(poemUrl)).status, 200);
      assert.ok((await (await get(shard)).text()).includes(poemUrl));
      await client.query("UPDATE pg_temp.poems SET publication_status = 'pending_review', copyright_status = 'restricted'");
      assert.equal((await get(poemUrl)).status, 404);
      assert.ok(!(await (await get(shard)).text()).includes(poemUrl));
      await client.query(`UPDATE pg_temp.poems p SET
        publication_status = original.publication_status, copyright_status = original.copyright_status
        FROM public.poems original WHERE original.id = p.id`);
      await client.query("UPDATE pg_temp.sources SET license_information = ''");
      assert.equal((await get(poemUrl)).status, 404);
      assert.equal((await get(poetUrl)).status, 404);
      assert.ok(!(await (await get(shard)).text()).includes(poemUrl));
      assert.ok(!(await (await get('/sitemap-poets.xml')).text()).includes(poetUrl));
    } finally {
      pool.query = originalQuery;
      await client.query('ROLLBACK').finally(() => client.release());
    }

    process.env.NODE_ENV = 'development';
    process.env.DIWAN_LOCAL_PREVIEW = 'true';
    const { rows: [previewPoem] } = await pool.query(`
      SELECT p.id FROM poems p JOIN sources s ON s.id = p.source_id
      WHERE s.slug = 'fannorflop-emnlp-2025' AND p.visibility = 'private'
        AND p.publication_status = 'pending_review' ORDER BY p.id LIMIT 1
    `);
    assert.ok(previewPoem);
    assert.equal((await get('/api/diwan/poems/' + previewPoem.id)).status, 200);
    assert.equal((await get(poemPath(previewPoem.id))).status, 404);
    assert.equal((await get(poemUrl)).headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal((await get(poemPath(privatePoem.id))).status, 404);
    assert.equal((await get('/collection.html?poemId=' + privatePoem.id)).status, 200);
    assert.equal((await get('/sitemap.xml')).status, 404);
    assert.match(await (await get('/robots.txt')).text(), /Disallow: \//);
  });

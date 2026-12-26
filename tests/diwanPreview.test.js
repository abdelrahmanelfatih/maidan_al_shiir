const test = require('node:test');
const assert = require('node:assert/strict');
const { enabled, allowsRequest } = require('../server/lib/diwanPreview');

test('preview requires explicit development opt-in', () => {
  assert.equal(enabled({ NODE_ENV: 'development' }), false);
  for (const NODE_ENV of [undefined, 'test', 'production', 'development']) {
    assert.equal(enabled({ NODE_ENV, DIWAN_LOCAL_PREVIEW: 'true' }), NODE_ENV === 'development');
  }
});

test('preview rejects wildcard listeners, remote peers, forwarding and foreign origins', t => {
  const old = process.env;
  process.env = { ...old, NODE_ENV: 'development', DIWAN_LOCAL_PREVIEW: 'true' };
  t.after(() => { process.env = old; });
  const allowed = (headers = {}, address = '127.0.0.1', remoteAddress = '127.0.0.1') =>
    allowsRequest({
      headers: { host: '127.0.0.1:3000', ...headers },
      socket: { remoteAddress, server: { address: () => ({ address, port: 3000 }) } }
    });
  assert.equal(allowed(), true);
  assert.equal(allowed({}, '0.0.0.0'), false);
  assert.equal(allowed({}, '::'), false);
  assert.equal(allowed({}, undefined, '192.0.2.1'), false);
  assert.equal(allowed({ host: 'example.org:3000' }), false);
  assert.equal(allowed({ 'x-forwarded-for': '127.0.0.1' }), false);
  assert.equal(allowed({ origin: 'https://example.org' }), false);
  assert.equal(allowed({ 'sec-fetch-site': 'cross-site' }), false);
});

// Opt in separately so ordinary unit tests never need a local corpus.
test('local corpus preview stays isolated from public APIs', {
  skip: !enabled()
}, async t => {
  const app = require('../server/index');
  const { getPool, closePool } = require('../server/db/pool');
  const { once } = require('node:events');
  const server = app.listen(0, '127.0.0.1');
  const old = process.env;
  process.env = { ...old };
  t.after(async () => {
    process.env = old;
    server.close();
    await closePool();
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/diwan/';
  const { rows: [held] } = await getPool().query(
    "SELECT id, corpus_slug FROM poems WHERE corpus_slug LIKE 'fannorflop-%' AND publication_status = 'pending_review' LIMIT 1"
  );
  assert.ok(held);
  const route = 'poems/' + held.corpus_slug;
  async function read(path) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    return response.json();
  }
  const { poem, verses } = await read(route);
  assert.equal(poem.id, held.id);
  assert.ok(verses.length);
  assert.ok((await read('periods')).periods.some(p => p.slug === poem.periodSlug));
  const poets = await read('poets?q=' + encodeURIComponent(poem.poetName));
  assert.ok(poets.poets.some(p => p.id === poem.poetId));
  const search = await read('poems?q=' + encodeURIComponent(poem.title) + '&limit=100');
  assert.ok(search.poems.some(p => p.id === held.id));
  const poetPath = 'poets/' + poets.poets[0].id + '?limit=1';
  const first = await read(poetPath);
  if (first.totalPages > 1) {
    assert.notEqual(first.poems[0].id, (await read(poetPath + '&page=2')).poems[0].id);
  }
  const { rows: excluded } = await getPool().query(
    "SELECT DISTINCT ON (publication_status) id FROM poems WHERE visibility = 'private' AND COALESCE(corpus_slug, '') NOT LIKE 'fannorflop-%'"
  );
  for (const row of excluded) assert.equal((await fetch(base + 'poems/' + row.id)).status, 404);
  const repo = require('../server/repositories/poetryRepository');
  const ids = new Set(verses.map(v => v.id));
  for (const list of [await repo.listPublicVerses({ standaloneOnly: true }), await repo.listBattleVerses()]) {
    assert.equal(list.some(v => ids.has(v.id)), false);
  }
  process.env.DIWAN_LOCAL_PREVIEW = 'false';
  assert.equal((await fetch(base + route + '?preview=true')).status, 404);
  assert.equal((await fetch(base + 'poems/' + held.id)).status, 404);
  const results = await (await fetch(base + 'poems?limit=100')).json();
  assert.ok(results.poems.length);
  assert.equal(results.poems.some(p => p.corpusSlug?.startsWith('fannorflop-')), false);
  process.env.NODE_ENV = 'production';
  process.env.DIWAN_LOCAL_PREVIEW = 'true';
  assert.equal((await fetch(base + route)).status, 404);
});

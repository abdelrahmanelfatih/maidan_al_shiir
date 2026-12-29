const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { publicSite, poemPath, poetPath, metersPath, meterPath } = require('../server/lib/diwanPublicUrls');
const { poemPage, escape } = require('../server/views/diwanPublic');
const { periodNote } = require('../server/lib/diwanPeriods');
const { METER_TAXONOMY, normalizeMeterLabel } = require('../server/lib/diwanMeters');

test('meter taxonomy normalizes source labels without treating verse analysis as evidence', () => {
  assert.equal(METER_TAXONOMY.length, 16);
  assert.equal(new Set(METER_TAXONOMY.map(meter => meter.slug)).size, 16);
  assert.equal(normalizeMeterLabel('بحر الطويل'), 'tawil');
  assert.equal(normalizeMeterLabel('مجزوء الكامل'), 'kamil');
  assert.equal(normalizeMeterLabel('not a meter'), null);
});

test('historical context is editorial, cited, and separate from period membership', () => {
  assert.equal(periodNote('andalusian').kind, 'تقليد أدبي إقليمي');
  assert.equal(periodNote('nahda').kind, 'حركة ثقافية وأدبية');
  assert.match(periodNote('andalusian').context, /٧١١/);
  assert.ok(periodNote('andalusian').references.every(([, source]) => new URL(source).protocol === 'https:'));
  assert.equal(periodNote('contemporary').context, undefined);
  assert.equal(periodNote('unknown'), null);
  assert.equal(periodNote('constructor'), null);
});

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
    assert.equal((await get('/diwan/purposes')).status, 200);
    response = await get('/diwan/purposes/hamasa');
    assert.equal(response.status, 200);
    assert.match(await response.text(), /الحماسة/);
    assert.equal((await get('/diwan/purposes/hamasa?q=' + encodeURIComponent('ÙŠØ§ Ù„ÙŠÙ„') + '&period=abbasid&meter=tawil')).status, 200);
    assert.equal((await get('/sitemap-purposes.xml')).status, 200);
    assert.equal((await get('/diwan/rhymes')).status, 200);
    assert.equal((await get('/diwan/rhymes/alif')).status, 200);
    assert.equal((await get('/diwan/rhymes/alif?period=abbasid&meter=tawil&purpose=hamasa')).status, 200);
    assert.equal((await get('/sitemap-rhymes.xml')).status, 200);
    const { rows: [purposePoem] } = await pool.query('SELECT poem_id FROM poem_purpose_evidence LIMIT 1');
    assert.ok((await get(poemPath(purposePoem.poem_id))).status === 200);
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

    const collectionsBase = '/diwan/collections';
    const pilotPath = collectionsBase + '/muallaqat-al-zawzani';
    const collectionRepo = require('../server/repositories/diwanCollectionRepository');
    const pilot = await collectionRepo.readPublicCollection('muallaqat-al-zawzani');
    assert.equal(pilot.collection.documentedCount, 7);
    assert.equal(pilot.availableCount, 7);
    assert.deepEqual(pilot.members.map(member => member.position), [1, 2, 3, 4, 5, 6, 7]);
    assert.ok(pilot.members.every(member => member.memberForm === 'complete' && member.witnessForm === 'complete'));
    const zuhayr = pilot.members.find(member => member.position === 3);
    const { rows: [legacyExcerpt] } = await pool.query(`
      SELECT p.id, p.completeness_status, p.verse_count FROM poems p JOIN sources s ON s.id=p.source_id
      WHERE p.corpus_slug='zuhayr-muallaqa' AND ${PUBLIC_POEM_ELIGIBILITY_SQL}`);
    assert.deepEqual([legacyExcerpt.completeness_status, legacyExcerpt.verse_count], ['excerpt', 61]);
    assert.notEqual(zuhayr.id, legacyExcerpt.id);
    assert.equal((await get(poemPath(legacyExcerpt.id))).status, 200);
    assert.match(zuhayr.witnessEdition, /532026/);
    const { rows: archival } = await pool.query(`
      SELECT p.corpus_slug, p.verse_count, p.battle_eligible, p.ranked_battle_eligible, p.is_standalone_eligible,
        EXISTS (SELECT 1 FROM verses v WHERE v.poem_id=p.id AND v.is_standalone_eligible) AS standalone_verse
      FROM poem_archival_reviews r JOIN poems p ON p.id=r.poem_id JOIN sources s ON s.id=p.source_id
      WHERE p.id=ANY($1::uuid[]) AND ${PUBLIC_POEM_ELIGIBILITY_SQL}`, [pilot.members.map(member => member.id)]);
    assert.deepEqual(archival.map(row => row.verse_count).sort((a,b) => a-b), [62, 75, 78, 88, 103, 120]);
    assert.ok(archival.every(row => !row.battle_eligible && !row.ranked_battle_eligible &&
      !row.is_standalone_eligible && !row.standalone_verse));
    assert.match(pilot.members.find(member => member.position === 4).witnessEdition, /613112/);
    const { rows: originalLabid } = await pool.query(`
      SELECT id, verse_count FROM poems WHERE corpus_slug='labid-muallaqa' AND visibility='private'`);
    assert.equal(originalLabid[0].verse_count, 176);
    assert.equal((await get(poemPath(originalLabid[0].id))).status, 404);
    const { rows: reviewedVerses } = await pool.query(`
      SELECT v.id FROM verses v JOIN poem_archival_reviews r ON r.poem_id=v.poem_id`);
    const reviewedIds = new Set(reviewedVerses.map(row => row.id));
    const { listPublicVerses, listBattleVerses } = require('../server/repositories/poetryRepository');
    const pools = await Promise.all([listPublicVerses({ standaloneOnly: true }),
      listBattleVerses('mixed', 'casual'), listBattleVerses('mixed', 'ranked')]);
    assert.ok(pools.every(list => list.every(verse => !reviewedIds.has(verse.id))));
    for (const member of pilot.members) {
      assert.ok(member.referenceUrl.includes('aub_aco000179'));
      assert.ok(member.evidence && member.sourceLocator && member.comparisonUrl);
      assert.ok((await (await get(poemPath(member.id))).text()).includes('href="' + pilotPath + '"'));
      assert.ok((await (await get(poetPath(member.poetId))).text()).includes('href="' + pilotPath + '"'));
    }
    assert.equal((await get(collectionsBase)).status, 200);
    assert.equal((await get(pilotPath + '?page=2')).status, 404);
    assert.equal((await get(collectionsBase + '/not-a-collection')).status, 404);
    const pilotHtml = await (await get(pilotPath)).text();
    assert.ok(pilotHtml.includes('data-documented-count="7" data-available-count="7"'));
    assert.ok(pilotHtml.includes('href="/diwan/periods/pre_islamic"'));
    assert.ok((await (await get('/diwan/periods/pre_islamic')).text()).includes('href="' + pilotPath + '"'));
    const filteredCollection = await get(pilotPath + '?q=' + encodeURIComponent('زهير'));
    assert.equal(filteredCollection.headers.get('x-robots-tag'), 'noindex, follow');
    const filteredHtml = await filteredCollection.text();
    assert.ok(filteredHtml.includes(poemPath(zuhayr.id)));
    assert.ok(!filteredHtml.includes(poemPath(pilot.members[0].id)));
    const collectionMap = await (await get('/sitemap-collections.xml')).text();
    assert.ok(index.includes('/sitemap-collections.xml'));
    assert.ok(collectionMap.includes('https://diwan.example' + pilotPath));

    const hamasaSlug = 'hamasa-al-marzuqi';
    const hamasaPath = collectionsBase + '/' + hamasaSlug;
    const hamasa = await collectionRepo.readPublicCollection(hamasaSlug);
    assert.equal(hamasa.collection.documentedCount, 3);
    assert.equal(hamasa.availableCount, 3);
    assert.deepEqual(hamasa.members.map(row => [row.chapterName, row.memberForm, row.firstVerse, row.lastVerse]), [
      ['باب الحماسة', 'complete', null, null],
      ['باب المراثي', 'complete', null, null],
      ['باب الأدب', 'excerpt', 1, 5]
    ]);
    const passage = hamasa.members[2];
    assert.equal(passage.poemForm, 'complete');
    assert.equal(passage.editionAttribution, 'الصمّة بن عبد الله القشيري');
    assert.equal(passage.referenceUrl, 'https://shamela.ws/book/26536/846');
    const hamasaResponse = await get(hamasaPath);
    assert.equal(hamasaResponse.status, 200);
    const hamasaHtml = await hamasaResponse.text();
    assert.match(hamasaHtml, /باب الحماسة[\s\S]*باب المراثي[\s\S]*باب الأدب/);
    assert.ok(hamasaHtml.includes('موثّق ضمن العيّنة'));
    for (const verseId of [passage.firstVerseId, passage.lastVerseId]) {
      assert.ok(hamasaHtml.includes(poemPath(passage.id) + '#verse-' + verseId));
    }
    const passagePoemHtml = await (await get(poemPath(passage.id))).text();
    assert.ok(passagePoemHtml.includes('id="verse-' + passage.lastVerseId + '"'));
    assert.ok(passagePoemHtml.includes('href="' + hamasaPath + '"'));
    assert.ok(collectionMap.includes('https://diwan.example' + hamasaPath));

    const mufaddaliyyatSlug = 'mufaddaliyyat-shakir-harun';
    const khansaSlug = 'al-khansa-diwan-jk007532';
    const mufaddaliyyat = await collectionRepo.readPublicCollection(mufaddaliyyatSlug);
    const khansa = await collectionRepo.readPublicCollection(khansaSlug);
    assert.equal(mufaddaliyyat.collection.kind, 'anthology');
    assert.equal(khansa.collection.kind, 'collected_works');
    assert.equal(mufaddaliyyat.availableCount, 2);
    assert.equal(khansa.availableCount, 3);
    assert.deepEqual(mufaddaliyyat.members.map(row => [row.position, row.memberForm, row.witnessForm, row.firstVerse]), [
      [11, 'complete', 'complete', null], [119, 'complete', 'excerpt', null]
    ]);
    assert.deepEqual(khansa.members.map(row => row.position), [39, 54, 64]);
    assert.ok(khansa.members.every(row => row.witnessEdition.includes('JK007532-ara1')));
    for (const [slug, data] of [[mufaddaliyyatSlug, mufaddaliyyat], [khansaSlug, khansa]]) {
      const path = collectionsBase + '/' + slug;
      const detail = await get(path);
      assert.equal(detail.status, 200);
      assert.ok((await detail.text()).includes('موثّق ضمن العيّنة'));
      assert.ok(collectionMap.includes('https://diwan.example' + path));
      assert.ok((await (await get(poemPath(data.members[0].id))).text()).includes('href="' + path + '"'));
    }

    // A second temporary tradition reuses the canonical poem and includes
    // only an excerpt. No permanent second collection or poem is inserted.
    const collectionClient = await pool.connect();
    const poolQuery = pool.query;
    const secondPath = collectionsBase + '/test-excerpt-anthology';
    const reused = zuhayr;
    try {
      await collectionClient.query('BEGIN');
      await collectionClient.query('CREATE TEMP TABLE literary_collections (LIKE public.literary_collections INCLUDING ALL)');
      await collectionClient.query('CREATE TEMP TABLE literary_collection_members (LIKE public.literary_collection_members INCLUDING ALL)');
      await collectionClient.query('INSERT INTO pg_temp.literary_collections SELECT * FROM public.literary_collections');
      await collectionClient.query('INSERT INTO pg_temp.literary_collection_members SELECT * FROM public.literary_collection_members');
      await collectionClient.query('CREATE TEMP TABLE poems AS SELECT * FROM public.poems WHERE id = ANY($1::uuid[])',
        [[...pilot.members, ...hamasa.members, ...mufaddaliyyat.members, ...khansa.members].map(member => member.id)]);
      await collectionClient.query('CREATE TEMP TABLE sources AS SELECT * FROM public.sources');
      await collectionClient.query(`
        WITH inserted AS (
          INSERT INTO pg_temp.literary_collections
            (slug, name_ar, kind, publication_status, edition, reference_url, documented_count)
          VALUES ('test-excerpt-anthology', 'مختارات اختبارية', 'anthology', 'published', 'Test edition',
            'https://example.test/edition', 2) RETURNING id
        ) INSERT INTO pg_temp.literary_collection_members
          (collection_id, poem_id, source_id, position, first_verse, last_verse, member_form, witness_form, verification_status,
           reference_url, source_locator, evidence, verified_at)
        SELECT inserted.id, p.id, p.source_id, position, 1, 2, 'excerpt', 'complete', 'verified',
          'https://example.test/p11', 'p. 11', 'Synthetic excerpt witness', now()
        FROM inserted, pg_temp.poems p CROSS JOIN (VALUES (11), (12)) slots(position) WHERE p.id = $1`, [reused.id]);
      pool.query = collectionClient.query.bind(collectionClient);
      const secondHtml = await (await get(secondPath)).text();
      assert.equal((await collectionRepo.readPublicCollection('test-excerpt-anthology')).availableCount, 2);
      assert.ok(secondHtml.includes('في المجموعة: مقتطف'));
      assert.ok(secondHtml.includes(poemPath(reused.id)));
      const backlinks = await (await get(poemPath(reused.id))).text();
      assert.ok(backlinks.includes(pilotPath) && backlinks.includes(secondPath));
      assert.equal(backlinks.split('href="' + secondPath + '"').length, 2);
      await collectionClient.query(`UPDATE pg_temp.literary_collection_members m SET verification_status='pending'
        FROM pg_temp.literary_collections c WHERE c.id=m.collection_id AND c.slug='test-excerpt-anthology'`);
      assert.equal((await get(secondPath)).status, 404);
      assert.ok(!(await (await get('/sitemap-collections.xml')).text()).includes(secondPath));
      await collectionClient.query(`UPDATE pg_temp.sources SET license_information=''
        WHERE id = (SELECT source_id FROM pg_temp.poems WHERE id=$1)`, [reused.id]);
      assert.equal((await get(poemPath(reused.id))).status, 404);
      const reduced = await (await get(pilotPath)).text();
      assert.ok(reduced.includes('data-documented-count="7" data-available-count="1"'));
      assert.ok(!reduced.includes(poemPath(reused.id)));
      assert.ok((await (await get(pilotPath + '?q=' + encodeURIComponent('زهير'))).text()).includes('لا توجد نتائج.'));
      await collectionClient.query("UPDATE pg_temp.sources SET license_information=''");
      assert.equal((await get(pilotPath)).status, 404);
      assert.equal((await get(hamasaPath)).status, 404);
      assert.equal((await get(collectionsBase + '/' + mufaddaliyyatSlug)).status, 404);
      assert.equal((await get(collectionsBase + '/' + khansaSlug)).status, 404);
      const revokedMap = await (await get('/sitemap-collections.xml')).text();
      assert.ok(!revokedMap.includes(pilotPath) && !revokedMap.includes(hamasaPath));
      assert.ok(!revokedMap.includes(mufaddaliyyatSlug) && !revokedMap.includes(khansaSlug));
    } finally {
      pool.query = poolQuery;
      await collectionClient.query('ROLLBACK').finally(() => collectionClient.release());
    }

    const periodBase = '/diwan/periods';
    const { rows: counts } = await pool.query(`
      SELECT lp.slug, count(*)::int AS poems, count(DISTINCT p.poet_id)::int AS poets
      FROM poems p JOIN sources s ON s.id = p.source_id JOIN literary_periods lp ON lp.id = p.literary_period_id
      WHERE p.verse_count > 0 AND p.poet_id IS NOT NULL AND ${PUBLIC_POEM_ELIGIBILITY_SQL}
      GROUP BY lp.slug ORDER BY min(lp.display_order)
    `);
    const periodIndex = await get(periodBase);
    assert.equal(periodIndex.status, 200);
    assert.ok((await periodIndex.text()).includes('التقاليد الإقليمية'));
    assert.equal((await get(periodBase + '/unknown')).status, 404);
    assert.equal((await get(periodBase + '/abbasid?page=99999')).status, 404);
    const expectedPeriods = counts.filter(period => periodNote(period.slug));
    const periodMap = await (await get('/sitemap-periods.xml')).text();
    assert.ok(index.includes('/sitemap-periods.xml'));
    assert.deepEqual([...periodMap.matchAll(/<loc>https:\/\/diwan\.example(\/diwan\/periods[^<]*)<\/loc>/g)].map(match => match[1]),
      [periodBase, ...expectedPeriods.map(period => periodBase + '/' + period.slug)]);
    const modern = counts.find(period => period.slug === 'modern');
    const modernHtml = await (await get(periodBase + '/modern')).text();
    assert.ok(modernHtml.includes('data-poem-count="' + modern.poems + '" data-poet-count="' + modern.poets + '"'));
    const research = await (await get(periodBase + '/andalusian')).text();
    assert.ok(research.includes('https://www.cambridge.org/core/books/abs/literature-of-alandalus/muwashshah/'));
    assert.ok(research.includes('href="' + periodBase + '/abbasid"'));
    const poetDirectory = await get(periodBase + '/modern?view=poets');
    assert.equal(poetDirectory.status, 200);
    assert.match(await poetDirectory.text(), /href="\/diwan\/poets\/[0-9a-f-]+"/);
    const later = await get(periodBase + '/abbasid?page=20');
    assert.equal(later.status, 200);
    assert.ok((await later.text()).includes('href="https://diwan.example' + periodBase + '/abbasid?page=20"'));
    const filtered = await get(periodBase + '/abbasid?q=' + encodeURIComponent('يا ليل'));
    assert.equal(filtered.status, 200);
    assert.equal(filtered.headers.get('x-robots-tag'), 'noindex, follow');
    assert.match(await filtered.text(), /عدد النتائج: [١-٩][٠-٩]*/);

    const meters = await repo.listDiwanMeters(false);
    assert.equal(meters.length, 16);
    assert.equal(meters.reduce((sum, meter) => sum + meter.poemCount, 0), 4396);
    assert.equal((await get(metersPath)).status, 200);
    const meter = meters.find(item => item.poemCount > 0);
    assert.ok(meter);
    let meterResponse = await get(meterPath(meter.slug));
    assert.equal(meterResponse.status, 200);
    assert.ok((await meterResponse.text()).includes(meter.arabicName));
    const meterData = await repo.getDiwanMeter(meter.slug, { page: 1 });
    assert.ok(meterData.poems.poems.length > 0);
    const firstMeterPoem = meterData.poems.poems[0];
    meterResponse = await get(meterPath(meter.slug, { q: 'ليل', poet: firstMeterPoem.poetName, period: firstMeterPoem.periodSlug }));
    assert.equal(meterResponse.status, 200);
    assert.equal(meterResponse.headers.get('x-robots-tag'), 'noindex, follow');
    const meterIndex = await (await get('/sitemap-meters.xml')).text();
    assert.ok(index.includes('/sitemap-meters.xml'));
    assert.equal((meterIndex.match(/<loc>/g) || []).length, 17);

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
      assert.equal((await get(periodBase + '/' + sample.poem.periodSlug)).status, 404);
      assert.ok(!(await (await get('/sitemap-periods.xml')).text()).includes(periodBase + '/' + sample.poem.periodSlug));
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
    assert.equal((await get('/sitemap-periods.xml')).status, 404);
    assert.equal((await get('/sitemap-collections.xml')).status, 404);
    assert.equal((await get(pilotPath)).headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal((await get(periodBase + '/modern')).headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.match(await (await get('/robots.txt')).text(), /Disallow: \//);
  });

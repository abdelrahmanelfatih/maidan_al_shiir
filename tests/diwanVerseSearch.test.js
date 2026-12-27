const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeText } = require('../server/lib/textSearch');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../server/lib/publicationEligibility');
const { searchDiwanVerses, searchDiwanPoems, listDiwanPeriods, listDiwanPoets } = require('../server/repositories/diwanRepository');
const { getPool, closePool } = require('../server/db/pool');

test('Arabic search folds marks, alef, ya and Arabic whitespace without rewriting verse text', () => {
  assert.equal(normalizeText(' إِلَى\u00a0ٱلْحُبّـ '), 'الي الحب');
});

test('local full-verse index agrees with a literal public-corpus reference',
  { skip: process.env.DIWAN_SEARCH_TEST_LOCAL !== 'true' }, async (t) => {
    require('dotenv').config();
    const db = getPool();
    t.after(closePool);
    const publicFrom = `FROM poems p JOIN sources s ON s.id = p.source_id
      JOIN literary_periods lp ON lp.id = p.literary_period_id
      WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`;
    const { rows: [fixture] } = await db.query(`
      SELECT p.id, (SELECT json_agg(row_to_json(v) ORDER BY v.verse_order)
                    FROM verses v WHERE v.poem_id=p.id) AS verses
      ${publicFrom} AND p.corpus_slug='bayanat-arwikisource-100565'`);
    assert.ok(fixture.verses.length > 2);
    const middle = fixture.verses[Math.floor(fixture.verses.length / 2)];
    const ending = fixture.verses.at(-1);
    for (const row of [middle, ending]) assert.ok(row.sadr && row.ajuz);

    async function reference(q, { period = 'all', poet = '', meter = 'all' } = {}) {
      // Independent correctness oracle: no gram predicate or production ranking.
      // Fixtures in this comparison are verse phrases, not author queries.
      const { rows } = await db.query(`
        WITH public_ids AS MATERIALIZED (
          SELECT p.id ${publicFrom}
            AND ($2 = 'all' OR lp.slug = $2 OR lp.broad_category = $2)
            AND ($3 = '' OR p.poet_id::text = $3)
            AND ($4 = 'all' OR ($4 = 'unknown' AND NOT EXISTS (
              SELECT 1 FROM poem_meter_evidence e WHERE e.poem_id = p.id AND e.source_id = p.source_id)))
        )
        SELECT v.poem_id, count(*)::int AS n
        FROM verses v JOIN public_ids p ON p.id = v.poem_id
        WHERE strpos(v.normalized_text, $1) > 0 GROUP BY v.poem_id
      `, [normalizeText(q), period, poet, meter]);
      return new Map(rows.map(row => [row.poem_id, row.n]));
    }

    async function compare(q, options, check) {
      const expected = await reference(q, options);
      const actual = await searchDiwanVerses({ q, limit: 40, ...options });
      assert.equal(actual.total, expected.size, q);
      assert.equal(actual.poems.length, Math.min(40, expected.size));
      assert.equal(new Set(actual.poems.map(p => p.id)).size, actual.poems.length);
      for (const poem of actual.poems) {
        assert.equal(poem.matchCount, expected.get(poem.id), q);
        assert.equal(poem.poemHref, '/collection.html?poemId=' + poem.id);
        assert.ok(poem.matches.every(v => normalizeText(v.text).includes(normalizeText(q))));
      }
      if (check) check(actual, expected);
    }

    await compare('قفا نبك من ذكرى', {}, actual => assert.ok(actual.total > 0));
    await compare(middle.normalized_text, {}, actual => {
      const found = actual.poems.find(p => p.id === fixture.id);
      assert.ok(found.matches.some(v => v.verseOrder === middle.verse_order && v.matchType === 'exact_verse'));
    });
    await compare(ending.ajuz, {}, actual => {
      const found = actual.poems.find(p => p.id === fixture.id);
      assert.ok(found.matches.some(v => v.id === ending.id && v.ajuz === ending.ajuz
        && v.matchType === 'exact_hemistich'));
    });
    const partialAjuz = normalizeText(ending.ajuz).split(' ').slice(0, -1).join(' ');
    assert.ok(partialAjuz);
    await compare(partialAjuz, {}, actual => {
      const found = actual.poems.find(p => p.id === fixture.id);
      assert.ok(found.matches.some(v => v.id === ending.id && v.matchType === 'partial'));
      const ranks = actual.poems.map(p => ['exact_verse', 'exact_hemistich', 'partial'].indexOf(p.matches[0].matchType));
      assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
    });
    await compare('عَلَى قَدْرِ أَهْلِ العَزْمِ', { period: 'abbasid', meter: 'unknown' });
    await compare('يا ليل', { matchLimit: 2 }, (actual, expected) => {
      assert.ok([...expected.values()].some(n => n > 1));
      assert.ok(actual.poems.every(p => p.matches.length === Math.min(2, p.matchCount)));
    });
    await compare('الليل', {});

    // In a two-character search, include author-only matches independently
    // of the production candidate query, then check the complete total.
    const short = 'من';
    const shortVerses = await reference(short);
    const { rows: authors } = await db.query(`
      SELECT po.id, normalized_name, transliterated_name, alternative_names,
             COALESCE(link.canonical_poet_id, po.id) AS identity
      FROM poets po LEFT JOIN poet_identity_links link ON link.variant_poet_id = po.id
    `);
    const identities = new Set(authors.filter(author =>
      [author.normalized_name, author.transliterated_name, ...(author.alternative_names || [])]
        .some(label => normalizeText(label).includes(short))
    ).map(author => author.identity));
    const authorIds = authors.filter(author => identities.has(author.identity)).map(author => author.id);
    const { rows: shortAuthorPoems } = await db.query(`
      SELECT p.id ${publicFrom} AND p.poet_id = ANY($1::uuid[])
    `, [authorIds]);
    for (const { id } of shortAuthorPoems) if (!shortVerses.has(id)) shortVerses.set(id, 0);
    const shortPage = await searchDiwanVerses({ q: short, page: 2, limit: 20 });
    assert.equal(shortPage.total, shortVerses.size);
    assert.equal(new Set(shortPage.poems.map(p => p.id)).size, 20);
    for (const poem of shortPage.poems) assert.equal(poem.matchCount, shortVerses.get(poem.id));
    assert.deepEqual(await searchDiwanVerses({ q: short, page: 2, limit: 20 }), shortPage);

    const { rows: [duplicate] } = await db.query(`
      WITH eligible AS (SELECT p.id ${publicFrom})
      SELECT v.normalized_text FROM verses v JOIN eligible e ON e.id = v.poem_id
      WHERE v.verse_order > 1 AND char_length(v.normalized_text) > 20
      GROUP BY v.normalized_text HAVING count(DISTINCT v.poem_id) >= 2
      ORDER BY v.normalized_text LIMIT 1`);
    await compare(duplicate.normalized_text, {}, actual => {
      assert.ok(actual.poems.filter(p => p.matches.some(v => v.matchType === 'exact_verse')).length >= 2);
    });

    const { rows: [hidden] } = await db.query(`
      SELECT v.normalized_text, p.id FROM poems p JOIN verses v ON v.poem_id = p.id
      WHERE (p.visibility = 'private' OR p.copyright_status = 'restricted')
        AND char_length(v.normalized_text) BETWEEN 20 AND 200
      ORDER BY p.id, v.verse_order LIMIT 1`);
    await compare(hidden.normalized_text, {}, actual => assert.ok(actual.poems.every(p => p.id !== hidden.id)));

    const { rows: [author] } = await db.query("SELECT poet_id, lp.slug FROM poems p JOIN literary_periods lp ON lp.id = p.literary_period_id WHERE p.id = $1", [fixture.id]);
    await compare(middle.normalized_text, { period: author.slug, poet: author.poet_id },
      actual => assert.ok(actual.poems.some(p => p.id === fixture.id)));

    const named = await searchDiwanVerses({ q: 'مَعْرُوف الرُّصافي', period: 'modern' });
    assert.ok(named.total > 0);
    assert.ok(named.poems.every(poem => ['modern', 'nahda'].includes(poem.periodSlug)));
    const alias = await searchDiwanVerses({ q: 'على قدر أهل العزم', period: 'abbasid', poet: 'المتنبي' });
    assert.ok(alias.total > 0 && alias.poems.every(p => normalizeText(p.poetName).includes('المتنبي')));

    const { rows: samples } = await db.query(`
      SELECT original, diwan_normalize_arabic(original) AS normalized FROM
      unnest($1::text[]) AS t(original)`, [[middle.text, ending.ajuz, ' إِلَى\u00a0ٱلْحُبّـ ', 'ى\r\n أَ']]);
    for (const row of samples) assert.equal(row.normalized, normalizeText(row.original));

    const { rows: periods } = await db.query(`
      SELECT lp.slug, count(*)::int AS "poemCount", sum(p.verse_count)::int AS "verseCount",
        count(DISTINCT p.poet_id)::int AS "poetCount"
      ${publicFrom} AND p.verse_count > 0 GROUP BY lp.id ORDER BY lp.display_order
    `);
    const directory = await listDiwanPeriods();
    assert.deepEqual(directory.map(({ slug, poemCount, verseCount, poetCount }) =>
      ({ slug, poemCount, verseCount, poetCount })), periods);

    const { rows: poetRows } = await db.query(`
      SELECT p.poet_id AS id, count(*)::int AS "poemCount", sum(p.verse_count)::int AS "verseCount"
      ${publicFrom} AND p.poet_id IS NOT NULL GROUP BY p.poet_id
    `);
    const poets = await listDiwanPoets({ page: 2, limit: 25 });
    const expectedPoets = new Map(poetRows.map(poet => [poet.id, poet]));
    assert.equal(poets.total, expectedPoets.size);
    assert.equal(poets.poets.length, 25);
    for (const { id, poemCount, verseCount } of poets.poets) {
      assert.deepEqual({ id, poemCount, verseCount }, expectedPoets.get(id));
    }

    const { rows: ordered } = await db.query(`
      SELECT p.id ${publicFrom} AND lp.slug = 'abbasid' AND p.poet_id IS NOT NULL
      ORDER BY CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END, p.title, p.id
    `);
    for (const page of [1, 20, 10000]) {
      const result = await searchDiwanPoems({ period: 'abbasid', page, limit: 25 });
      assert.equal(result.total, ordered.length);
      assert.deepEqual(result.poems.map(p => p.id), ordered.slice((page - 1) * 25, page * 25).map(p => p.id));
    }
    const { rows: modern } = await db.query(`
      SELECT p.id ${publicFrom} AND (lp.slug = 'modern' OR lp.broad_category = 'modern') AND p.poet_id IS NOT NULL
      ORDER BY CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END, p.title, p.id
    `);
    const modernPage = await searchDiwanPoems({ period: 'modern', page: 20, limit: 25 });
    assert.equal(modernPage.total, modern.length);
    assert.deepEqual(modernPage.poems.map(p => p.id), modern.slice(475, 500).map(p => p.id));

    await t.test('private, restricted and source-revoked fixtures do not affect public results or counts', async () => {
      // Shadow only these two tables on a dedicated transaction connection.
      // The real corpus has no restricted rows to use as a positive fixture.
      const client = await db.connect();
      const originalQuery = db.query;
      try {
        await client.query('BEGIN');
        await client.query('CREATE TEMP TABLE poems AS SELECT p.* FROM public.poems p WHERE p.id = $1', [fixture.id]);
        await client.query('CREATE TEMP TABLE sources AS SELECT s.* FROM public.sources s JOIN pg_temp.poems p ON p.source_id = s.id');
        db.query = client.query.bind(client);
        const resultCounts = async () => {
          const searches = await searchDiwanVerses({ q: middle.normalized_text });
          const listings = await searchDiwanPoems();
          const periods = await listDiwanPeriods();
          const poets = await listDiwanPoets();
          return [searches.total, listings.total, periods.length, poets.total, searches.poems.length];
        };
        assert.deepEqual(await resultCounts(), [1, 1, 1, 1, 1]);
        await client.query("UPDATE pg_temp.poems SET visibility = 'private'");
        assert.deepEqual(await resultCounts(), [0, 0, 0, 0, 0]);
        await client.query("UPDATE pg_temp.poems SET visibility = 'public', copyright_status = 'restricted'");
        assert.deepEqual(await resultCounts(), [0, 0, 0, 0, 0]);
        await client.query(`
          UPDATE pg_temp.poems p SET copyright_status = original.copyright_status
          FROM public.poems original WHERE p.id = original.id
        `);
        await client.query("UPDATE pg_temp.sources SET license_information = ''");
        assert.deepEqual(await resultCounts(), [0, 0, 0, 0, 0]);
      } finally {
        db.query = originalQuery;
        try {
          await client.query('ROLLBACK');
        } finally {
          client.release();
        }
      }
    });
  });

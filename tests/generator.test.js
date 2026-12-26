const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

process.env.DATA_BACKEND = 'file';
const VERSES = require('../server/data/seed/curated-verses');
const { requestRandomVerse, formatVerseDisplay } = require('../public/app');
const {
  isPublicVerse,
  getPublicVerses,
  selectRandomVerse,
  selectChallenge,
  formatPoetryVerse
} = require('../server/routes/poetry');

const PERSONAL_TITLES = [
  'العصفور',
  'سافرتُ وحدي',
  'منو علّمك',
  'كيف لي أن أعتاد',
  'يا إلهي',
  'ما لي أجد نفسي',
  'في سكون الليل'
];

test('curated seed retains all 39 source entries without changing their shape', () => {
  assert.ok(Array.isArray(VERSES));
  assert.equal(VERSES.length, 39);

  for (const v of VERSES) {
    assert.ok(v.id, 'Every verse must have an id');
    assert.ok(v.type === 'bayt' || v.type === 'stanza', 'Type must be bayt or stanza');
    assert.ok(v.poet !== undefined, 'Poet field must exist');
    assert.notEqual(v.provenance, 'user_generated', 'Personal verses must not be in the curated seed');
    assert.notEqual(v.poet, 'الشاعر', 'Personal poet marker must not be in the curated seed');
    assert.notEqual(v.poet, '—', 'Personal dash marker must not be in the curated seed');
    assert.equal(PERSONAL_TITLES.includes(v.poem), false, `Personal poem "${v.poem}" leaked into the curated seed`);
    if (v.type === 'bayt') {
      assert.ok(v.sadr, 'Bayt must have sadr');
      assert.ok(v.ajuz, 'Bayt must have ajuz');
    } else {
      assert.ok(v.text, 'Stanza must have text');
    }
  }
});

test('private storage preserves all 7 personal poems and 21 stanzas verbatim', () => {
  const privatePath = path.join(__dirname, '..', 'server', 'data', 'personal-poems.json');
  assert.equal(fs.existsSync(privatePath), true, 'personal-poems.json must exist');

  const data = JSON.parse(fs.readFileSync(privatePath, 'utf8'));
  assert.equal(data.visibility, 'private');
  assert.equal(data.poems.length, 7);
  assert.deepEqual(data.poems.map(p => p.title), PERSONAL_TITLES);

  const stanzas = data.poems.flatMap(p => p.stanzas);
  assert.equal(stanzas.length, 21);

  for (const stanza of stanzas) {
    assert.ok(stanza.id >= 100 && stanza.id <= 120);
    assert.equal(stanza.provenance, 'user_generated');
    assert.equal(stanza.type, 'stanza');
    assert.ok(typeof stanza.text === 'string' && stanza.text.includes('\n'), 'Line breaks must be preserved');
  }

  // Spot-check diacritics, punctuation, and Sudanese dialect preservation
  const bird1 = data.poems[0].stanzas[0];
  assert.ok(bird1.text.includes('في القفصِ طيرٌ، وفي عينيهِ نافذةٌ\n'));
  assert.ok(bird1.text.includes('\n\nتمرُّ صورُهم'));
  const sudanese = data.poems.find(p => p.title === 'منو علّمك');
  assert.equal(sudanese.languageVariant, 'sudanese_arabic');
  assert.equal(sudanese.stanzas.length, 2);
});

test('public poetry guards reject user_generated and private markers', () => {
  const fakePersonal = {
    id: 999,
    type: 'stanza',
    poet: 'الشاعر',
    poem: 'العصفور',
    text: 'سطر أول\nسطر ثاني',
    standalone: true,
    provenance: 'user_generated'
  };
  const fakeDash = {
    id: 998,
    type: 'bayt',
    poet: '—',
    poem: 'تجربة',
    sadr: 'صدر',
    ajuz: 'عجز',
    standalone: true,
    provenance: 'curated'
  };

  assert.equal(isPublicVerse(fakePersonal), false);
  assert.equal(isPublicVerse(fakeDash), false);
});

test('unapproved curated entries remain unavailable to public challenges', () => {
  for (const source of ['mixed', 'curated', 'existing_generator']) {
    assert.equal(selectChallenge({ source, mode: 'casual' }), null);
  }
});

test('selectChallenge does not offer ranked mode without owner-approved meter data', () => {
  const rankedChallenge = selectChallenge({ source: 'curated', mode: 'ranked' });
  assert.equal(rankedChallenge, null);
});

test('selectChallenge handles source filtering accurately', () => {
  const curated = selectChallenge({ source: 'curated', mode: 'casual' });
  assert.equal(curated, null);
});

test('selectRandomVerse withholds curated entries until approval', () => {
  const publicList = getPublicVerses();
  assert.equal(publicList.length, 0);

  assert.equal(selectRandomVerse(), null);
});

test('generator requests random poetry from the API and preserves Arabic text', async () => {
  const verse = {
    id: 'public-verse-1',
    type: 'bayt',
    poet: 'شاعر تجريبي',
    poem: 'قصيدة تجريبية',
    sadr: 'في القفصِ طيرٌ، وفي عينيهِ نافذةٌ',
    ajuz: 'بيتٌ يحفظ النصَّ العربيَّ كما هو'
  };
  let requestUrl;
  const requestedVerse = await requestRandomVerse('سابق/1', async (url, options) => {
    requestUrl = url;
    assert.equal(options.headers.Accept, 'application/json');
    return { ok: true, json: async () => ({ verse }) };
  });
  assert.equal(requestUrl, `/api/poetry/random?excludeId=${encodeURIComponent('سابق/1')}`);
  assert.deepEqual(requestedVerse, verse);

  const baytDisplay = formatVerseDisplay(requestedVerse);
  assert.equal(baytDisplay.mode, 'bayt');
  assert.equal(baytDisplay.sadr, verse.sadr);
  assert.equal(baytDisplay.ajuz, verse.ajuz);
  assert.equal(baytDisplay.stanza, '');

  const stanzaSample = {
    id: 500,
    type: 'stanza',
    poet: 'شاعر تجريبي',
    poem: 'قصيدة حرة',
    text: 'السطر الأول\nالسطر الثاني\n\nالسطر الثالث\nالسطر الرابع\n'
  };
  const stanzaDisplay = formatVerseDisplay(stanzaSample);
  assert.equal(stanzaDisplay.mode, 'stanza');
  assert.equal(stanzaDisplay.sadr, '');
  assert.equal(stanzaDisplay.ajuz, '');
  assert.equal(stanzaDisplay.stanza, stanzaSample.text);
  assert.equal(stanzaDisplay.attribution, 'شاعر تجريبي — قصيدة حرة');

  const emptyDisplay = formatVerseDisplay(null);
  assert.equal(emptyDisplay.mode, 'empty');
  assert.match(emptyDisplay.sadr, /لا توجد أبيات منشورة/);
});

test('generator reports empty API results and server errors without static fallback', async () => {
  await assert.rejects(
    requestRandomVerse(null, async () => { throw new Error('network failure'); }),
    /تعذر الاتصال بالخادم/
  );
  await assert.rejects(
    requestRandomVerse(null, async () => ({
      ok: false,
      json: async () => ({
        error: { code: 'NO_VERSE_AVAILABLE', message: 'لا توجد أبيات متاحة حاليًا' }
      })
    })),
    error => error.code === 'NO_VERSE_AVAILABLE'
  );
  await assert.rejects(
    requestRandomVerse(null, async () => ({
      ok: false,
      json: async () => ({ error: { code: 'INTERNAL_ERROR', message: 'تعذر الاتصال بقاعدة البيانات' } })
    })),
    /تعذر الاتصال بقاعدة البيانات/
  );
});

test('formatPoetryVerse normalizes legacy personal marker to anonymous-safe shape if ever passed', () => {
  const formatted = formatPoetryVerse({
    id: 1,
    type: 'bayt',
    poet: 'الشاعر',
    poem: 'عنوان',
    sadr: 'صدر البيت',
    ajuz: 'عجز البيت',
    provenance: 'curated'
  });
  assert.equal(formatted.type, 'bayt');
  assert.equal(formatted.poet, 'مجهول');
  assert.equal(formatted.sadr, 'صدر البيت');
  assert.equal(formatted.ajuz, 'عجز البيت');
});

test('HTTP routes serve generator page, block private file access, and isolate endpoints', async () => {
  const tempStorePath = path.join(os.tmpdir(), `maidan-gen-test-${process.pid}.json`);
  const previousStorePath = process.env.STORE_PATH;
  process.env.STORE_PATH = tempStorePath;

  const app = express();
  app.use(express.json());
  app.use(require('../server/index')); // real app: API and static files
  app.use('/api/poetry', require('../server/routes/poetry'));
  app.use('/api/battles', require('../server/routes/battles'));

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const homeHtml = await fetch(`${baseUrl}/index.html`).then(r => r.text());
    assert.equal(homeHtml.includes('href="generator.html"'), true);
    assert.equal(homeHtml.includes('href="battle.html"'), true);

    const genRes = await fetch(`${baseUrl}/generator.html`);
    assert.equal(genRes.status, 200);
    const genHtml = await genRes.text();
    assert.equal(genHtml.includes('id="bayt"'), true);
    assert.equal(genHtml.includes('id="stanza"'), true);
    assert.equal(genHtml.includes('src="verses.js"'), false);
    assert.equal(genHtml.includes('src="app.js"'), true);

    assert.equal((await fetch(`${baseUrl}/verses.js`)).status, 404);

    const privateRes1 = await fetch(`${baseUrl}/personal-poems.json`);
    assert.equal(privateRes1.status, 404);
    const privateRes2 = await fetch(`${baseUrl}/data/personal-poems.json`);
    assert.equal(privateRes2.status, 404);

    assert.equal((await fetch(`${baseUrl}/api/poetry/random`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/poetry/challenge?source=mixed&mode=casual`)).status, 404);

    const battleRes = await fetch(`${baseUrl}/api/battles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'casual', source: 'mixed', difficulty: 'beginner' })
    });
    assert.equal(battleRes.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (previousStorePath === undefined) delete process.env.STORE_PATH;
    else process.env.STORE_PATH = previousStorePath;
    try { fs.unlinkSync(tempStorePath); } catch (_) {}
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

const VERSES = require('../public/verses');
const {
  isPublicStandaloneVerse,
  getPublicPool,
  pickRandomFromPool,
  formatVerseDisplay
} = require('../public/app');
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

test('verses.js exports non-empty array of public-only valid verses', () => {
  assert.ok(Array.isArray(VERSES));
  assert.equal(VERSES.length, 39);

  for (const v of VERSES) {
    assert.ok(v.id, 'Every verse must have an id');
    assert.ok(v.type === 'bayt' || v.type === 'stanza', 'Type must be bayt or stanza');
    assert.ok(v.poet !== undefined, 'Poet field must exist');
    assert.notEqual(v.provenance, 'user_generated', 'Personal verses must not be in verses.js');
    assert.notEqual(v.poet, 'الشاعر', 'Personal poet marker must not be in verses.js');
    assert.notEqual(v.poet, '—', 'Personal dash marker must not be in verses.js');
    assert.equal(PERSONAL_TITLES.includes(v.poem), false, `Personal poem "${v.poem}" leaked into verses.js`);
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

test('personal-poetry isolation guards reject user_generated and private markers', () => {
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
  assert.equal(isPublicStandaloneVerse(fakePersonal), false);
  assert.equal(isPublicStandaloneVerse(fakeDash), false);

  const pool = getPublicPool([...VERSES, fakePersonal, fakeDash]);
  assert.equal(pool.some(v => v.id === 999 || v.id === 998), false);
});

test('selectChallenge selects valid challenges for casual mode and excludes personal poems in all sources', () => {
  for (const source of ['mixed', 'curated', 'existing_generator']) {
    for (let i = 0; i < 60; i++) {
      const challenge = selectChallenge({ source, mode: 'casual' });
      assert.ok(challenge);
      assert.equal(challenge.type, 'bayt');
      assert.ok(challenge.sadr);
      assert.ok(challenge.ajuz);
      assert.notEqual(challenge.provenance, 'user_generated');
      assert.equal(PERSONAL_TITLES.includes(challenge.poemTitle), false);
      assert.ok(Number(challenge.id) < 100);
    }
  }
});

test('selectChallenge does not offer ranked mode without owner-approved meter data', () => {
  const rankedChallenge = selectChallenge({ source: 'curated', mode: 'ranked' });
  assert.equal(rankedChallenge, null);
});

test('selectChallenge handles source filtering accurately', () => {
  const curated = selectChallenge({ source: 'curated', mode: 'casual' });
  assert.equal(curated.provenance, 'curated');
});

test('selectRandomVerse returns public standalone verses and respects excludeId', () => {
  const publicList = getPublicVerses();
  assert.equal(publicList.length, 39);

  for (let i = 0; i < 50; i++) {
    const verse = selectRandomVerse({ excludeId: 1 });
    assert.ok(verse);
    assert.notEqual(verse.id, 1);
    assert.notEqual(verse.provenance, 'user_generated');
    assert.equal(PERSONAL_TITLES.includes(verse.poem), false);
  }
});

test('app.js formatVerseDisplay renders bayts and multi-line stanzas accurately', () => {
  const baytDisplay = formatVerseDisplay(VERSES[0]);
  assert.equal(baytDisplay.mode, 'bayt');
  assert.equal(baytDisplay.sadr, VERSES[0].sadr);
  assert.equal(baytDisplay.ajuz, VERSES[0].ajuz);
  assert.equal(baytDisplay.stanza, '');

  const stanzaSample = {
    id: 500,
    type: 'stanza',
    poet: 'شاعر تجريبي',
    poem: 'قصيدة حرة',
    text: 'السطر الأول\nالسطر الثاني\n\nالسطر الثالث\nالسطر الرابع'
  };
  const stanzaDisplay = formatVerseDisplay(stanzaSample);
  assert.equal(stanzaDisplay.mode, 'stanza');
  assert.equal(stanzaDisplay.sadr, '');
  assert.equal(stanzaDisplay.ajuz, '');
  assert.equal(stanzaDisplay.stanza, stanzaSample.text);
  assert.equal(stanzaDisplay.attribution, 'شاعر تجريبي — قصيدة حرة');

  const emptyDisplay = formatVerseDisplay(null);
  assert.equal(emptyDisplay.mode, 'empty');
  assert.equal(pickRandomFromPool([]), null);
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
  app.use(express.static(path.join(__dirname, '..', 'public')));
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
    assert.equal(genHtml.includes('src="verses.js"'), true);
    assert.equal(genHtml.includes('src="app.js"'), true);

    const privateRes1 = await fetch(`${baseUrl}/personal-poems.json`);
    assert.equal(privateRes1.status, 404);
    const privateRes2 = await fetch(`${baseUrl}/data/personal-poems.json`);
    assert.equal(privateRes2.status, 404);

    for (let i = 0; i < 20; i++) {
      const randData = await fetch(`${baseUrl}/api/poetry/random`).then(r => r.json());
      assert.ok(randData.verse);
      assert.notEqual(randData.verse.provenance, 'user_generated');
      assert.equal(PERSONAL_TITLES.includes(randData.verse.poem), false);

      const chalData = await fetch(`${baseUrl}/api/poetry/challenge?source=mixed&mode=casual`).then(r => r.json());
      assert.ok(chalData.verse);
      assert.notEqual(chalData.verse.provenance, 'user_generated');
      assert.equal(PERSONAL_TITLES.includes(chalData.verse.poemTitle), false);
    }

    const battleRes = await fetch(`${baseUrl}/api/battles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'casual', source: 'mixed', difficulty: 'beginner' })
    });
    assert.equal(battleRes.status, 201);
    const battleData = await battleRes.json();
    assert.notEqual(battleData.sourceVerse.provenance, 'user_generated');
    assert.equal(PERSONAL_TITLES.includes(battleData.sourceVerse.poemTitle), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (previousStorePath === undefined) delete process.env.STORE_PATH;
    else process.env.STORE_PATH = previousStorePath;
    try { fs.unlinkSync(tempStorePath); } catch (_) {}
  }
});

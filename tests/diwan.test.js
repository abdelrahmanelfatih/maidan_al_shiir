const test = require('node:test');
const assert = require('node:assert/strict');
const { acquireVerseSearch } = require('../server/lib/diwanSearchAdmission');
const { adapt, opening } = require('../server/db/import-bayanat');

test('verse search bounds broad work, bypasses broad waiters for phrases, and cancels abandoned waits', async () => {
  const controllers = Array.from({ length: 8 }, () => new AbortController());
  const signal = new AbortController().signal;
  const releaseShort = await acquireVerseSearch('من', signal);
  const releaseOtherShort = await acquireVerseSearch('في', signal);
  const queued = controllers.map(controller => acquireVerseSearch('من', controller.signal));
  let releasePhrase;
  let releaseWord;
  try {
    assert.equal(await acquireVerseSearch('عن', signal), null);
    releaseWord = await acquireVerseSearch('الليل', signal);
    assert.equal(typeof releaseWord, 'function');
    releasePhrase = await acquireVerseSearch('يا ليل', signal);
    assert.equal(typeof releasePhrase, 'function');
    for (const controller of controllers.slice(0, -1)) controller.abort();
    assert.deepEqual(await Promise.all(queued.slice(0, -1)), Array(7).fill(null));
  } finally {
    releasePhrase?.();
    releaseWord?.();
    releaseShort();
    releaseOtherShort();
    controllers.at(-1).abort();
    const releaseLast = await queued.at(-1);
    releaseLast?.();
  }
});

test('Bayanat retains original halves, order, source revision and excerpt status', () => {
  const row = {
    key: 'arwikisource-1', title: 'عنوان', author: 'ابن زيدون', revision: 12,
    year: 1071, url: 'https://ar.wikisource.org/wiki/example', complete: false,
    lines: ['صَدْرٌ\tعَجُزٌ', 'ثانٍ\tآخر']
  };
  const poem = adapt(row);
  assert.deepEqual(poem.verses.map(v => v.sadr + '\t' + v.ajuz), row.lines);
  assert.equal(poem.literaryPeriod, 'andalusian');
  assert.equal(poem.completenessStatus, 'excerpt');
  assert.equal(JSON.parse(poem.attributionNotes).revision, 12);
  assert.equal(opening(row.lines[0]), opening('صدر، عجز'));
  assert.throws(() => adapt({ ...row, lines: ['غير مقسوم'] }));
  assert.throws(() => adapt({ ...row, year: 1980 }));
});
const { validatePoemRecord, validateCorpusDataset } = require('../server/db/import-corpus');

test('validatePoemRecord rejects missing metadata and incomplete hemistichs', () => {
  const errs = validatePoemRecord({
    corpusSlug: 'bad-1',
    title: '',
    poet: 'المتنبي',
    literaryPeriod: 'invalid_period',
    sourceUrl: 'not-a-url',
    verses: [{ verseOrder: 1, sadr: 'شطر أول', ajuz: '' }]
  }, 0);

  assert.ok(errs.some(e => e.includes('missing title')));
  assert.ok(errs.some(e => e.includes('invalid literaryPeriod')));
  assert.ok(errs.some(e => e.includes('missing or invalid sourceUrl')));
  assert.ok(errs.some(e => e.includes('missing reusePermission')));
  assert.ok(errs.some(e => e.includes('missing sadr or ajuz')));
});

test('validateCorpusDataset detects duplicate slugs and duplicate poet+title pairs', () => {
  const validBase = {
    corpusSlug: 'slug-1',
    title: 'وا حر قلباه',
    poet: 'المتنبي',
    literaryPeriod: 'abbasid',
    sourceUrl: 'https://ar.wikisource.org/wiki/test',
    reusePermission: 'CC-BY-SA-4.0',
    verses: [{ verseOrder: 1, sadr: 'وا حر قلباه ممن قلبه شبم', ajuz: 'ومن بجسمي وحالي عنده سقم' }]
  };

  const report = validateCorpusDataset({
    poems: [
      validBase,
      { ...validBase }, // duplicate slug + poet/title
      { ...validBase, corpusSlug: 'slug-2' } // duplicate poet/title
    ]
  });

  assert.equal(report.validPoems.length, 1);
  assert.equal(report.duplicates.length, 2);
  assert.equal(report.invalidRecords.length, 0);
});

test('FannOrFlop keeps verse order, preserves unsplit lines and distinguishes excerpts', () => {
  const { adaptFannOrFlopDataset } = require('../server/db/import-corpus');
  const record = {
    id: 1, title: 'Title', author: 'Author', verse_count: 2,
    explanation: [{ verse: 'first\nsecond' }, { verse: 'unsplit' }]
  };
  const { poems, adapterRejected } = adaptFannOrFlopDataset([
    record, { ...record, id: 2, verse_count: 3 },
    { ...record, id: 3, explanation: [{ verse: 'a\nb\nc' }] }
  ]);
  assert.equal(poems[0].copyrightStatus, 'unknown');
  assert.equal(poems[0].reusePermission, null);
  assert.deepEqual(validatePoemRecord(poems[0], 0), []);
  assert.deepEqual(poems.map(p => p.completenessStatus), ['complete', 'excerpt']);
  assert.deepEqual(poems[0].verses, [
    { verseOrder: 1, unitType: 'bayt', sadr: 'first', ajuz: 'second' },
    { verseOrder: 2, unitType: 'stanza', sadr: null, ajuz: null, text: 'unsplit' }
  ]);
  assert.equal(adapterRejected[0].reason, 'malformed_verse_structure');
});

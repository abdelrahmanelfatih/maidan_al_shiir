const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { scanVerse } = require('../server/lib/prosody/syllabify');

const fixturePath = path.join(__dirname, 'fixtures', 'scansion.json');
const fixtures = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const verifiedFixtures = fixtures.filter(fixture => fixture.verifiedBy === 'owner');
const skippedFixtures = fixtures.filter(fixture => fixture.verifiedBy !== 'owner');

test('scansion fixtures use only owner-verified entries', () => {
  if (verifiedFixtures.length === 0) {
    console.log(`[analyzer] no verified fixtures; skipped ${skippedFixtures.length}`);
    return;
  }

  for (const fixture of verifiedFixtures) {
    assert.equal(scanVerse(fixture.sadr).pattern, fixture.expectedPatternSadr, fixture.id);
    assert.equal(scanVerse(fixture.ajuz).pattern, fixture.expectedPatternAjuz, fixture.id);
  }
});

test('arudi articles follow initial and connected pronunciation', () => {
  assert.equal(scanVerse('السَّيْفُ').letterPattern, '/o/o/o');
  assert.equal(scanVerse('القَمَرُ').letterPattern, '/o///o');
  assert.equal(scanVerse('مِنَ السَّيْفِ').letterPattern, '//o/o/o');
  assert.equal(scanVerse('مِنَ الكُتُبِ').letterPattern, '//o///o');
  assert.equal(scanVerse('فَالسَّيْفُ').letterPattern, '/o/o/o');
  assert.equal(scanVerse('فَاسْتَغْفِرْ').letterPattern, '/o/o/o');
});

test('hamzat al-wasl after a non-vowel ending remains explicit', () => {
  const result = scanVerse('مِنْ الكُتُبِ');
  assert.ok(result.warnings.includes('همزة الوصل بعد كلمة غير منتهية بحركة تحتاج مراجعة'));
});

test('shadda and tanwin expand into their documented letter sequences', () => {
  assert.equal(scanVerse('مُدَّ').letterPattern, '/o/o');
  assert.equal(scanVerse('جَدٌّ').letterPattern, '/o/o');
  assert.equal(scanVerse('جَالٍ').letterPattern, '/o/o');
});

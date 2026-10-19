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
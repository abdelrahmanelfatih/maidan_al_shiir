const test = require('node:test');
const assert = require('node:assert/strict');
const { assess } = require('../server/db/assess-archival-reconciliation');

const verse = {
  verseOrder: 1, unitType: 'bayt',
  sadr: 'سقنيها سلافا',
  ajuz: 'فقد حجبت في دناها حقبا',
  text: 'سقنيها سلافا\nفقد حجبت في دناها حقبا'
};

function row(overrides = {}) {
  return {
    slug: 'historical-witness', title: 'Ø¹Ù†ÙˆØ§Ù†', poet: 'Ø´Ø§Ø¹Ø±',
    recordedCodes: ['sensitive_wine_context'], authenticityStatus: 'accepted',
    textIntegrityStatus: 'accepted', boundaryStatus: 'accepted', completenessStatus: 'complete',
    provenanceStatus: 'verified_historical', copyrightStatus: 'public_domain', sourceId: 1,
    sourceUrl: 'https://example.test/witness', sourceSlug: 'edition',
    attributionEvidence: 'edition attribution', licenseEvidence: 'reuse permission',
    provenanceEvidence: 'edition and witness provenance', verseCount: 1, verses: [verse], ...overrides
  };
}

test('Group A is evidence-driven rather than hard-coded, and licensed works are not rejected for rights alone', () => {
  assert.equal(assess(row({ slug: 'bayanat-arwikisource-88971' })).group, 'A');
  const licensed = assess(row({ copyrightStatus: 'licensed' }));
  assert.equal(licensed.group, 'B');
  assert.equal(licensed.status, 'accepted');
});

test('ordinary contextual signals become a documented unresolved question, not a rejection', () => {
  const result = assess(row({ recordedCodes: ['sensitive_explicit_sexual'], verses: [{
    ...verse, sadr: 'ذكروا الزنا والفاحشة',
    text: 'ذكروا الزنا والفاحشة\nفقد حجبت في دناها حقبا'
  }] }));
  assert.equal(result.group, 'C');
  assert.equal(result.status, 'unresolved');
  assert.match(result.rationale, /curator or subject-matter expert/);
  assert.ok(result.evidence.wholeWitnessDigest);
});

test('independent technical blockers remain effective', () => {
  const result = assess(row({ textIntegrityStatus: 'pending_review', verses: [{ ...verse, text: 'ms095' }] }));
  assert.equal(result.group, 'D');
  assert.equal(result.status, 'blocked');
  assert.ok(result.blockers.codes.length);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const development = require('./fixtures/rhyme-reference-development.json');
const heldout = require('./fixtures/rhyme-reference-heldout.json');
const { normalizeRhymeText, finalWrittenCharacter, analyzeRhymeEndings } = require('../server/lib/diwanRhymeAnalysis');

test('rhyme analysis preserves source text and normalizes only analytical endings', () => {
  const source = 'سَلامٌ على الدنيا';
  assert.equal(finalWrittenCharacter({ text: source }), 'ا');
  assert.equal(source, 'سَلامٌ على الدنيا');
  assert.equal(normalizeRhymeText('إلىٰ'), 'الي');
});

test('development reference set measures safe ending extraction without claiming rawi accuracy', () => {
  const results = development.map(item => analyzeRhymeEndings(item.verses));
  assert.equal(results.filter((result, index) => result.finalWrittenCharacters[0] === development[index].expectedFinal).length, development.length);
  assert.ok(results.every(result => result.rawi === null && result.evidenceKind === 'computational_diagnostic'));
});

test('held-out reference set abstains on multiple patterns and remains conservative', () => {
  const results = heldout.map(item => analyzeRhymeEndings(item.verses));
  assert.equal(results[1].status, 'multiple');
  assert.ok(results.every(result => ['ambiguous', 'multiple'].includes(result.status)));
  const abstentions = results.filter(result => result.rawi === null).length;
  assert.equal(abstentions / results.length, 1);
});

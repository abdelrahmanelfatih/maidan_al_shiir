const test = require('node:test');
const assert = require('node:assert/strict');
const {
  RUBRIC_WEIGHTS,
  RUBRIC_VERSION,
  calculateVerseScore,
  calculateMatchMean,
  determineWinner
} = require('../server/lib/scorer');

test('RUBRIC_WEIGHTS sum to 100 and RUBRIC_VERSION is 1.0', () => {
  const sum = Object.values(RUBRIC_WEIGHTS).reduce((a, b) => a + b, 0);
  assert.equal(sum, 100);
  assert.equal(RUBRIC_VERSION, '1.0');
});

test('calculateVerseScore computes correct score when all categories scored', () => {
  const categories = {
    languageExpression: { rating: 0.8, status: 'scored' },
    imageryOriginality: { rating: 0.8, status: 'scored' },
    coherenceMeaning: { rating: 0.8, status: 'scored' },
    rhythmMetre: { rating: 1.0, status: 'scored' },
    rhymeStructure: { rating: 1.0, status: 'scored' },
    emotionalImpact: { rating: 0.8, status: 'scored' }
  };
  const result = calculateVerseScore(categories);
  assert.equal(result.score, 86);
  assert.equal(result.normalized, false);
  assert.equal(result.availableWeight, 100);
});

test('calculateVerseScore proportionally normalizes when some categories not_scored', () => {
  const categories = {
    languageExpression: { rating: 1.0, status: 'scored' },
    imageryOriginality: { rating: 1.0, status: 'scored' },
    coherenceMeaning: { rating: 1.0, status: 'scored' },
    rhythmMetre: { rating: 0, status: 'not_scored' },
    rhymeStructure: { rating: 0, status: 'not_scored' },
    emotionalImpact: { rating: 1.0, status: 'scored' }
  };
  const result = calculateVerseScore(categories);
  assert.equal(result.normalized, true);
  assert.equal(result.availableWeight, 70);
  assert.equal(result.score, 100.0);
});

test('calculateVerseScore caps uncertain category rating at 0.5', () => {
  const categories = {
    languageExpression: { rating: 0.0, status: 'not_scored' },
    imageryOriginality: { rating: 0.0, status: 'not_scored' },
    coherenceMeaning: { rating: 0.0, status: 'not_scored' },
    rhythmMetre: { rating: 0.9, status: 'uncertain' },
    rhymeStructure: { rating: 0.0, status: 'not_scored' },
    emotionalImpact: { rating: 0.0, status: 'not_scored' }
  };
  const result = calculateVerseScore(categories);
  assert.equal(result.categoryBreakdown.rhythmMetre.rating, 0.5);
  assert.equal(result.categoryBreakdown.rhythmMetre.points, 10);
});

test('calculateMatchMean computes arithmetic mean rounded to 1 decimal', () => {
  assert.equal(calculateMatchMean([75.5, 80.2, 85.0]), 80.2);
  assert.equal(calculateMatchMean([70, 75]), 72.5);
  assert.equal(calculateMatchMean([]), 0);
});

test('determineWinner correctly determines outcome', () => {
  assert.equal(determineWinner(85.0, 80.0), 'player');
  assert.equal(determineWinner(75.2, 82.1), 'ai');
  assert.equal(determineWinner(77.5, 77.5), 'draw');
});

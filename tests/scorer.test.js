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
    meter: { rating: 1.0, status: 'scored' },
    rhyme: { rating: 1.0, status: 'scored' },
    poeticQuality: { rating: 0.8, status: 'scored' },
    relevance: { rating: 0.8, status: 'scored' },
    originality: { rating: 0.8, status: 'scored' },
    wit: { rating: 0.8, status: 'scored' }
  };
  // 25*1 + 15*1 + 20*0.8 + 15*0.8 + 15*0.8 + 10*0.8 = 25 + 15 + 16 + 12 + 12 + 8 = 88.0
  const result = calculateVerseScore(categories);
  assert.equal(result.score, 88.0);
  assert.equal(result.normalized, false);
  assert.equal(result.availableWeight, 100);
});

test('calculateVerseScore proportionally normalizes when some categories not_scored', () => {
  const categories = {
    meter: { rating: 0, status: 'not_scored' }, // weight 25 excluded
    rhyme: { rating: 0, status: 'not_scored' }, // weight 15 excluded
    poeticQuality: { rating: 1.0, status: 'scored' }, // 20 * 1 = 20
    relevance: { rating: 1.0, status: 'scored' }, // 15 * 1 = 15
    originality: { rating: 1.0, status: 'scored' }, // 15 * 1 = 15
    wit: { rating: 1.0, status: 'scored' } // 10 * 1 = 10
  };
  // Available weight = 60, points = 60. Normalized = 100 * 60 / 60 = 100.0
  const result = calculateVerseScore(categories);
  assert.equal(result.normalized, true);
  assert.equal(result.availableWeight, 60);
  assert.equal(result.score, 100.0);
});

test('calculateVerseScore caps uncertain category rating at 0.5', () => {
  const categories = {
    meter: { rating: 0.9, status: 'uncertain' }, // capped at 0.5 -> 25 * 0.5 = 12.5
    rhyme: { rating: 0.0, status: 'not_scored' },
    poeticQuality: { rating: 0.0, status: 'not_scored' },
    relevance: { rating: 0.0, status: 'not_scored' },
    originality: { rating: 0.0, status: 'not_scored' },
    wit: { rating: 0.0, status: 'not_scored' }
  };
  const result = calculateVerseScore(categories);
  assert.equal(result.categoryBreakdown.meter.rating, 0.5);
  assert.equal(result.categoryBreakdown.meter.points, 12.5);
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

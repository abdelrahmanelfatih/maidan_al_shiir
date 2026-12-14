const RUBRIC_WEIGHTS = Object.freeze({
  languageExpression: 20,
  imageryOriginality: 20,
  coherenceMeaning: 20,
  rhythmMetre: 20,
  rhymeStructure: 10,
  emotionalImpact: 10
});

const RUBRIC_VERSION = '1.0';

/**
 * Calculates verse score from category evaluations.
 * @param {Object} categories - Map of category name to { rating, status, confidence, reason }
 * @returns {Object} Score details and breakdown
 */
function calculateVerseScore(categories = {}) {
  let sumCategoryPoints = 0;
  let availableWeight = 0;
  const totalWeight = 100;
  const categoryBreakdown = {};

  for (const [cat, weight] of Object.entries(RUBRIC_WEIGHTS)) {
    const catData = categories[cat] || { rating: 0, status: 'not_scored', confidence: 'unavailable' };
    const status = catData.status || 'scored';
    let rating = typeof catData.rating === 'number' ? catData.rating : 0;
    const confidence = catData.confidence || 'unknown';

    if (status === 'not_scored') {
      categoryBreakdown[cat] = {
        weight,
        rating: 0,
        status: 'not_scored',
        confidence,
        points: 0,
        reason: catData.reason || ''
      };
      continue;
    }

    if (status === 'uncertain') {
      // 'uncertain' categories: include but cap rating at 0.5
      rating = Math.min(rating, 0.5);
    }

    // Clamp rating between 0 and 1
    rating = Math.max(0, Math.min(1, rating));

    const points = weight * rating;
    sumCategoryPoints += points;
    availableWeight += weight;

    categoryBreakdown[cat] = {
      weight,
      rating,
      status,
      confidence,
      points: Math.round(points * 10) / 10,
      reason: catData.reason || ''
    };
  }

  const rawPoints = Math.round(sumCategoryPoints * 10) / 10;
  const normalized = availableWeight < totalWeight;

  let score = 0;
  if (availableWeight > 0) {
    if (normalized) {
      score = Math.round((100 * sumCategoryPoints / availableWeight) * 10) / 10;
    } else {
      score = rawPoints;
    }
  }

  return {
    score,
    rawPoints,
    availableWeight,
    totalWeight,
    normalized,
    rubricVersion: RUBRIC_VERSION,
    categoryBreakdown
  };
}

/**
 * Calculates arithmetic mean of array of numbers rounded to 1 decimal place.
 * @param {number[]} scores
 * @returns {number}
 */
function calculateMatchMean(scores = []) {
  const validScores = scores.filter(s => typeof s === 'number' && !isNaN(s));
  if (validScores.length === 0) return 0;
  const sum = validScores.reduce((acc, curr) => acc + curr, 0);
  return Math.round((sum / validScores.length) * 10) / 10;
}

/**
 * Determines winner between player mean and ai mean.
 * @param {number} playerMean
 * @param {number} aiMean
 * @returns {'player' | 'ai' | 'draw'}
 */
function determineWinner(playerMean, aiMean) {
  if (playerMean > aiMean) return 'player';
  if (aiMean > playerMean) return 'ai';
  return 'draw';
}

module.exports = {
  RUBRIC_WEIGHTS,
  RUBRIC_VERSION,
  calculateVerseScore,
  calculateMatchMean,
  determineWinner
};

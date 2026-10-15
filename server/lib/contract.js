const { RUBRIC_VERSION } = require('./scorer');
const { ANALYZER_VERSION } = require('./analyzer');

/**
 * Creates an immutable battle contract.
 * @param {Object} sourceVerse
 * @param {'casual'|'ranked'} mode
 * @param {'beginner'|'intermediate'|'advanced'} difficulty
 * @param {boolean} hintsEnabled
 * @returns {Readonly<Object>}
 */
function createContract(sourceVerse = {}, mode = 'casual', difficulty = 'beginner', hintsEnabled = true) {
  const isRanked = mode === 'ranked';
  const bahrStatus = sourceVerse.bahrStatus || 'unknown';

  const contract = {
    requiredBahr: sourceVerse.bahr || null,
    meterEnforced: isRanked && bahrStatus !== 'unknown',
    meterSourceStatus: bahrStatus,
    rhymePolicy: 'player_establishes',
    hintsEnabled: !isRanked ? (hintsEnabled ?? true) : false,
    rubricVersion: RUBRIC_VERSION || '1.0',
    analyzerVersion: ANALYZER_VERSION || 'heuristic-0.1',
    validationPolicyVersion: '1.0'
  };

  return Object.freeze(contract);
}

/**
 * Validates integrity of contract between stored and incoming.
 * @param {Object} stored
 * @param {Object} incoming
 * @returns {boolean}
 */
function validateContractIntegrity(stored, incoming) {
  if (!stored || !incoming || typeof stored !== 'object' || typeof incoming !== 'object') {
    return false;
  }
  const storedKeys = Object.keys(stored);
  const incomingKeys = Object.keys(incoming);
  if (storedKeys.length !== incomingKeys.length) {
    return false;
  }
  for (const key of storedKeys) {
    if (stored[key] !== incoming[key]) {
      return false;
    }
  }
  return true;
}

module.exports = {
  createContract,
  validateContractIntegrity
};

const { normalizeForAnalysis } = require('./normalizer');

const ANALYZER_VERSION = 'heuristic-0.1';

/**
 * Heuristic meter analysis (Phase 1).
 * @param {string} text
 * @param {string|null} requestedBahr
 * @returns {Promise<Object>}
 */
async function analyzeMeter(text, requestedBahr) {
  return {
    requestedBahr: requestedBahr || null,
    detectedBahr: null,
    status: 'unknown',
    confidence: 'low',
    explanation: 'تحليل العروض الحالي تجريبي ولا يمكنه التحقق من الوزن بدقة. سيتم تطوير محلل أكثر دقة في مراحل قادمة.',
    analyzerVersion: ANALYZER_VERSION
  };
}

/**
 * Heuristic rhyme analysis (Phase 1).
 * @param {string} text
 * @param {string} [ajuzText]
 * @param {string|null} [expectedRhyme]
 * @returns {Promise<Object>}
 */
async function analyzeRhyme(text, ajuzText, expectedRhyme) {
  let target = ajuzText;
  if (!target && text) {
    if (text.includes('/')) {
      const parts = text.split('/');
      target = parts[parts.length - 1];
    } else if (text.includes('\n')) {
      const lines = text.trim().split('\n');
      target = lines[lines.length - 1];
    } else {
      target = text;
    }
  }

  const normalized = normalizeForAnalysis(target || '').replace(/[^\u0600-\u06FF]/g, '');
  const detectedRhyme = normalized.length >= 2 ? normalized.slice(-2) : (normalized || null);

  let status = 'unknown';
  if (expectedRhyme) {
    const normExpected = normalizeForAnalysis(expectedRhyme).replace(/[^\u0600-\u06FF]/g, '');
    const basicStringMatch = Boolean(
      detectedRhyme && normExpected && (
        detectedRhyme === normExpected ||
        detectedRhyme.endsWith(normExpected) ||
        normExpected.endsWith(detectedRhyme)
      )
    );
    status = basicStringMatch ? 'pass' : 'possible_error';
  }

  return {
    detectedRhyme,
    expectedRhyme: expectedRhyme || null,
    status,
    confidence: 'low',
    explanation: 'مقارنة أساسية للحروف الأخيرة — ليست تحليلًا صوتيًا كاملًا للقافية.',
    analyzerVersion: ANALYZER_VERSION
  };
}

module.exports = {
  ANALYZER_VERSION,
  analyzeMeter,
  analyzeRhyme
};

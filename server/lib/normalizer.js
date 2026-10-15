/**
 * Text normalizer for Arabic poetry analysis.
 */

function preserveOriginal(text) {
  if (typeof text !== 'string') return '';
  return text;
}

function normalizeForAnalysis(text) {
  if (typeof text !== 'string') return '';
  let normalized = text.trim().normalize('NFC');
  // Remove Arabic diacritics/tashkeel (Unicode ranges specified)
  normalized = normalized.replace(/[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g, '');
  // Normalize alef variants (أإآ → ا) ONLY in this copy
  normalized = normalized.replace(/[أإآ]/g, 'ا');
  return normalized;
}

module.exports = {
  preserveOriginal,
  normalizeForAnalysis
};

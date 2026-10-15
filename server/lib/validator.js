const { normalizeForAnalysis } = require('./normalizer');

const MAX_LENGTH = parseInt(process.env.MAX_SUBMISSION_LENGTH, 10) || 500;

function validateVerseInput(text, sadr, ajuz) {
  let combined = (typeof text === 'string' && text.trim().length > 0) ? text.trim() : '';

  if (!combined && (sadr || ajuz)) {
    combined = [sadr ? sadr.trim() : '', ajuz ? ajuz.trim() : ''].filter(Boolean).join(' ');
  }

  if (!combined) {
    return {
      valid: false,
      error: 'الرجاء إدخال بيت شعري',
      status: 'needs_revision'
    };
  }

  // Check if text contains at least one Arabic character
  if (!/[\u0600-\u06FF]/.test(combined)) {
    return {
      valid: false,
      error: 'الرجاء إدخال بيت شعري باللغة العربية',
      status: 'needs_revision'
    };
  }

  // Count only non-whitespace, non-punctuation code points
  const codePoints = Array.from(combined);
  const meaningfulCount = codePoints.filter(ch => !/\s/.test(ch) && !/\p{P}/u.test(ch)).length;

  if (meaningfulCount > MAX_LENGTH) {
    return {
      valid: false,
      error: `النص يتجاوز الحد الأقصى المسموح به (${MAX_LENGTH} حرفًا)`,
      status: 'needs_revision'
    };
  }

  const normalizedText = normalizeForAnalysis(combined);

  return {
    valid: true,
    status: 'accepted',
    normalizedText
  };
}

function getArabicTokens(text) {
  if (!text) return new Set();
  const normalized = normalizeForAnalysis(text);
  const words = normalized.match(/[\u0600-\u06FF]+/g) || [];
  return new Set(words);
}

function checkDuplicate(submittedText, sourceVerseText) {
  const setA = getArabicTokens(submittedText);
  const setB = getArabicTokens(sourceVerseText);

  if (setA.size === 0 || setB.size === 0) {
    return {
      isDuplicate: false,
      confidence: 'high',
      similarity: 0
    };
  }

  let intersectionCount = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersectionCount++;
    }
  }

  const unionSize = new Set([...setA, ...setB]).size;
  const similarity = unionSize > 0 ? Number((intersectionCount / unionSize).toFixed(2)) : 0;

  let isDuplicate = false;
  let confidence = 'high';

  if (similarity > 0.8) {
    isDuplicate = true;
    confidence = 'high';
  } else if (similarity >= 0.5) {
    isDuplicate = false;
    confidence = 'low';
  } else {
    isDuplicate = false;
    confidence = 'high';
  }

  return {
    isDuplicate,
    confidence,
    similarity
  };
}

module.exports = {
  MAX_LENGTH,
  validateVerseInput,
  checkDuplicate
};

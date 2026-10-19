// Rules implemented here are limited to docs/arud-rules.md sections 1, 2,
// and its explicit long/short conversion convention. Unsupported cases return
// warnings instead of being inferred.

const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A]/;
const DIACRITIC = /[\u064B-\u0652\u0670]/;
const SHORT_VOWELS = new Set(['\u064E', '\u064F', '\u0650']);
const TANWIN = new Set(['\u064B', '\u064C', '\u064D']);
const SHADDA = '\u0651';
const SUKUN = '\u0652';

function addWarning(warnings, message) {
  if (!warnings.includes(message)) warnings.push(message);
}

function tokenizeWord(word) {
  const tokens = [];
  const chars = Array.from(word.normalize('NFC'));

  for (let index = 0; index < chars.length; index++) {
    const char = chars[index];
    if (!ARABIC_LETTER.test(char)) continue;

    const marks = [];
    while (index + 1 < chars.length && DIACRITIC.test(chars[index + 1])) {
      marks.push(chars[++index]);
    }
    tokens.push({ char, marks });
  }

  return tokens;
}

function tokenize(text, warnings) {
  const tokens = [];
  const words = text.trim().split(/\s+/).filter(Boolean);

  for (const [wordIndex, word] of words.entries()) {
    const wordTokens = tokenizeWord(word);
    if (!wordTokens.length) continue;

    // docs/arud-rules.md section 1.5: drop the definite article's alif.
    if (wordIndex === 0 && wordTokens[0]?.char === 'ا' && wordTokens[1]?.char === 'ل') {
      // At the start of a half-verse, retain the pronounced article onset.
      wordTokens[0].marks = ['\u064E'];
      if (!wordTokens[1].marks.length) wordTokens[1].marks = [SUKUN];
    } else if (wordTokens[0]?.char === 'ا' && wordTokens[1]?.char === 'ل') {
      wordTokens.shift();
    } else if (wordTokens[0]?.char === 'و' && wordTokens[1]?.char === 'ا' && wordTokens[2]?.char === 'ل') {
      wordTokens.splice(1, 1);
    }

    // docs/arud-rules.md section 1.5: a sun-letter article drops its lam;
    // the following letter is already doubled in fully vowelled input.
    const articleLamIndex = wordTokens[0]?.char === 'و' && wordTokens[1]?.char === 'ل' ? 1 : 0;
    if (wordTokens[articleLamIndex]?.char === 'ل' && !wordTokens[articleLamIndex].marks.length && wordTokens[articleLamIndex + 1]?.marks.includes(SHADDA)) {
      wordTokens.splice(articleLamIndex, 1);
    } else if (wordTokens[articleLamIndex]?.char === 'ل' && !wordTokens[articleLamIndex].marks.length) {
      wordTokens[articleLamIndex].marks = [SUKUN];
    }

    tokens.push(...wordTokens);
  }

  if (!tokens.length) addWarning(warnings, 'لا يوجد نص عربي قابل للتقطيع');
  return tokens;
}

function tokenPattern(tokens, warnings) {
  const letterPattern = [];

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const marks = token.marks;
    const hasShadda = marks.includes(SHADDA);
    const vowel = marks.find(mark => SHORT_VOWELS.has(mark));
    const tanwin = marks.find(mark => TANWIN.has(mark));
    const hasSukun = marks.includes(SUKUN);

    if (hasShadda) {
      // docs/arud-rules.md section 1.2: فك الإدغام إلى ساكن ثم متحرك.
      letterPattern.push('o');
      letterPattern.push(hasSukun ? 'o' : '/');
    } else if (hasSukun) {
      // docs/arud-rules.md section 1.7: الساكن يرمز له بـ o.
      letterPattern.push('o');
    } else if (tanwin) {
      // docs/arud-rules.md section 1.3: التنوين نون ساكنة.
      letterPattern.push('/');
      letterPattern.push('o');
    } else if (vowel) {
      letterPattern.push('/');
    } else if (['ا', 'و', 'ي', 'ى'].includes(token.char) && !marks.length) {
      // docs/arud-rules.md section 1.7: حرف المد ساكن.
      letterPattern.push('o');
    } else {
      addWarning(warnings, 'النص غير مشكول بالكامل');
      letterPattern.push('/');
    }

    if (marks.some(mark => mark === '\u0670')) {
      addWarning(warnings, 'ألف الخنجرية تحتاج مراجعة عروضية');
    }
  }

  return letterPattern.join('');
}

function toSyllablePattern(letterPattern, warnings) {
  const syllables = [];
  for (let index = 0; index < letterPattern.length;) {
    const pair = letterPattern.slice(index, index + 2);
    if (pair === '/o') {
      syllables.push('-');
      index += 2;
    } else if (pair === '//') {
      syllables.push('u');
      // docs/arud-rules.md notation convention: the second mutaharrik
      // remains available to begin the following syllable.
      index += 1;
    } else if (letterPattern[index] === 'o') {
      addWarning(warnings, 'ساكن منفرد يحتاج مراجعة في الكتابة العروضية');
      index += 1;
    } else {
      addWarning(warnings, 'متحرك نهائي يحتاج convention غير مذكور للنص');
      index += 1;
    }
  }
  return syllables.join('');
}

function syllabify(vowelledText) {
  const warnings = [];
  if (typeof vowelledText !== 'string' || !vowelledText.trim()) {
    return { syllables: [], pattern: '', warnings: ['النص فارغ'] };
  }

  const tokens = tokenize(vowelledText, warnings);
  if (/(?:^|\s)ال/.test(vowelledText.trim())) {
    addWarning(warnings, 'همزة الوصل واللام الشمسية تحتاج معالجة سياقية');
  }
  if (/^[\u0627\u0623\u0625\u0622]/.test(vowelledText.trim()) && !/^ال/.test(vowelledText.trim())) {
    addWarning(warnings, 'همزة الوصل أو الألف الابتدائية تحتاج مراجعة سياقية');
  }

  let letterPattern = tokenPattern(tokens, warnings);
  const finalToken = tokens[tokens.length - 1];
  if (finalToken && finalToken.marks.some(mark => SHORT_VOWELS.has(mark))) {
    // docs/arud-rules.md section 1.6 and the owner's Basit fixture: lengthen
    // the moving final rawi; unresolved non-rawi endings remain warned below.
    const finalVowelIndex = letterPattern.lastIndexOf('/');
    if (finalVowelIndex >= 0 && !letterPattern.endsWith('/o')) {
      letterPattern = `${letterPattern.slice(0, finalVowelIndex + 1)}o`;
    }
  }
  const pattern = toSyllablePattern(letterPattern, warnings);
  return {
    syllables: pattern.split('').map(value => ({ value })),
    pattern,
    letterPattern,
    warnings
  };
}

function scanVerse(vowelledText) {
  return syllabify(vowelledText);
}

module.exports = {
  syllabify,
  scanVerse
};
// Rules implemented here are limited to docs/arud-rules.md sections 1, 2,
// and its explicit long/short conversion convention. Unsupported cases return
// warnings instead of being inferred.

const ARABIC_LETTER = /[\u0621-\u063A\u0641-\u064A]/;
const DIACRITIC = /[\u064B-\u0652\u0670]/;
const SHORT_VOWELS = new Set(['\u064E', '\u064F', '\u0650']);
const TANWIN = new Set(['\u064B', '\u064C', '\u064D']);
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const SUN_LETTERS = new Set([
  'ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن'
]);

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

    let articleLamIndex = -1;
    const hasConjunction = ['و', 'ف'].includes(wordTokens[0]?.char);
    if (hasConjunction && wordTokens[1]?.char === 'ا') {
      if (wordTokens[0].marks.some(mark => SHORT_VOWELS.has(mark))) {
        wordTokens.splice(1, 1);
        if (wordTokens[1]?.char === 'ل') articleLamIndex = 1;
      } else {
        addWarning(warnings, 'همزة الوصل بعد حرف عطف غير مشكول تحتاج مراجعة');
        if (wordTokens[2]?.char === 'ل') articleLamIndex = 2;
      }
    } else if (wordTokens[0]?.char === 'ا' && wordTokens[1]?.char === 'ل') {
      const previousToken = tokens[tokens.length - 1];
      const followsVowel = previousToken && (
        previousToken.marks.some(mark => SHORT_VOWELS.has(mark))
        || (['ا', 'و', 'ي', 'ى'].includes(previousToken.char) && !previousToken.marks.length)
      );

      if (wordIndex === 0) {
        if (!wordTokens[0].marks.length) wordTokens[0].marks = ['\u064E'];
        articleLamIndex = 1;
      } else if (followsVowel) {
        wordTokens.shift();
        articleLamIndex = 0;
      } else {
        addWarning(warnings, 'همزة الوصل بعد كلمة غير منتهية بحركة تحتاج مراجعة');
        articleLamIndex = 1;
      }
    }

    if (articleLamIndex >= 0) {
      const lam = wordTokens[articleLamIndex];
      const following = wordTokens[articleLamIndex + 1];
      if (lam?.char === 'ل' && following && SUN_LETTERS.has(following.char)) {
        if (!following.marks.includes(SHADDA)) {
          if (following.marks.some(mark => SHORT_VOWELS.has(mark))) {
            following.marks.push(SHADDA);
          } else {
            addWarning(warnings, 'إدغام لام التعريف يحتاج حرفًا مشددًا ومشكولًا');
          }
        }
        wordTokens.splice(articleLamIndex, 1);
      } else if (lam?.char === 'ل' && !lam.marks.length) {
        lam.marks = [SUKUN];
      }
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
      if (tanwin) {
        letterPattern.push('/');
        letterPattern.push('o');
      } else {
        if (hasSukun) addWarning(warnings, 'الشدة والسكون لا يجتمعان في الحرف نفسه');
        if (!vowel) addWarning(warnings, 'حركة الحرف المشدد غير محددة');
        letterPattern.push('/');
      }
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
  if (/(?:^|\s)ا(?!ل)/.test(vowelledText.trim())) {
    addWarning(warnings, 'الألف الابتدائية تحتاج مراجعة سياقية');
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
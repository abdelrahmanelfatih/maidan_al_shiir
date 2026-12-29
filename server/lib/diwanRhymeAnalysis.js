const DIACRITICS = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g;
const TATWEEL = /\u0640/g;

function normalizeRhymeText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06ff\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function endingText(verse) {
  return normalizeRhymeText(verse?.ajuz || verse?.text || verse?.sadr || '');
}

function finalWrittenCharacter(verse) {
  const ending = endingText(verse).replace(/\s/g, '');
  return ending ? [...ending].at(-1) : null;
}

function analyzeRhymeEndings(verses = []) {
  const endings = verses.map(verse => ({
    verseId: verse.id || null,
    verseOrder: verse.verseOrder || verse.verse_order || null,
    finalWrittenCharacter: finalWrittenCharacter(verse),
    normalizedEnding: endingText(verse)
  })).filter(item => item.finalWrittenCharacter);
  const characters = [...new Set(endings.map(item => item.finalWrittenCharacter))];
  const status = !endings.length ? 'unknown' : characters.length === 1 ? 'ambiguous' : 'multiple';
  return {
    status,
    evidenceKind: 'computational_diagnostic',
    methodologyVersion: 'rhyme-ending-v1',
    uncertainty: 'final_written_character_is_not_rawi',
    finalWrittenCharacters: characters,
    endings,
    coverage: verses.length ? endings.length / verses.length : 0,
    rawi: null,
    qafiya: null,
    reason: 'The qafiya reference is incomplete; this module does not infer rawi, wasl, khuruj, ridf, or taasis.'
  };
}

module.exports = { normalizeRhymeText, endingText, finalWrittenCharacter, analyzeRhymeEndings };

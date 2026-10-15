const express = require('express');
const router = express.Router();

function formatPoetryVerse(v) {
  let text = v.text;
  if (!text && v.sadr && v.ajuz) {
    text = `${v.sadr} / ${v.ajuz}`;
  }
  return {
    id: String(v.id),
    text: text || '',
    sadr: v.sadr || undefined,
    ajuz: v.ajuz || undefined,
    poet: v.poet || null,
    poemTitle: v.poem || v.poemTitle || null,
    sourceUrl: v.source_url || v.sourceUrl || null,
    verseType: v.verseType || (v.type === 'bayt' ? 'classical' : v.type === 'stanza' ? 'stanza' : 'unknown'),
    bahr: v.bahr || null,
    bahrStatus: v.bahrStatus || 'unknown',
    rhyme: v.rhyme || null,
    rhymeStatus: v.rhymeStatus || 'unknown',
    provenance: v.provenance || 'existing_generator'
  };
}

function selectChallenge({ source = 'mixed', mode = 'casual', difficulty = 'beginner' } = {}) {
  const VERSES = require('../../verses.js');
  let filtered = [...VERSES];

  // 1. Filter by provenance
  if (source === 'curated') {
    filtered = filtered.filter(v => v.provenance === 'curated');
  } else if (source === 'existing_generator') {
    filtered = filtered.filter(v => v.provenance !== 'user_generated');
  }

  // 2. Mode-specific filters
  if (mode === 'ranked') {
    filtered = filtered.filter(v => v.bahrStatus && v.bahrStatus !== 'unknown' && v.provenance !== 'user_generated');
  }

  if (filtered.length === 0) {
    return null;
  }

  const selected = filtered[Math.floor(Math.random() * filtered.length)];
  return formatPoetryVerse(selected);
}

// GET /api/poetry/challenge
router.get('/challenge', (req, res) => {
  const { source = 'mixed', mode = 'casual', difficulty = 'beginner' } = req.query;

  const verse = selectChallenge({ source, mode, difficulty });
  if (!verse) {
    return res.status(404).json({
      error: {
        code: 'NO_CHALLENGE_AVAILABLE',
        message: 'لا توجد تحديات متاحة لهذه الإعدادات',
        retryable: false
      }
    });
  }

  res.json({ verse });
});

module.exports = router;
module.exports.selectChallenge = selectChallenge;
module.exports.formatPoetryVerse = formatPoetryVerse;

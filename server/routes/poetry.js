const express = require('express');
const router = express.Router();

function getBaytParts(v) {
  if (v.sadr && v.ajuz) {
    return { sadr: v.sadr, ajuz: v.ajuz };
  }

  const lines = String(v.text || '')
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean);

  return {
    sadr: lines[0] || '',
    ajuz: lines[1] || lines[0] || ''
  };
}

function formatPoetryVerse(v) {
  const { sadr, ajuz } = getBaytParts(v);
  const text = `${sadr} / ${ajuz}`;
  const poet = v.poet === 'الشاعر' ? 'مجهول' : (v.poet || null);
  return {
    id: String(v.id),
    type: 'bayt',
    text: text || '',
    sadr: sadr || undefined,
    ajuz: ajuz || undefined,
    poet,
    poemTitle: v.poem || v.poemTitle || null,
    sourceUrl: v.source_url || v.sourceUrl || null,
    verseType: v.type === 'stanza' ? 'modern' : (v.verseType || 'unknown'),
    bahr: v.bahr || null,
    bahrStatus: v.bahrStatus || 'unknown',
    rhyme: v.rhyme || null,
    rhymeStatus: v.rhymeStatus || 'unknown',
    provenance: v.provenance || 'existing_generator',
    license: v.license || null,
    publicDomainStatus: v.publicDomainStatus || 'unknown'
  };
}

function selectChallenge({ source = 'mixed', mode = 'casual', difficulty = 'beginner' } = {}) {
  const VERSES = require('../../public/verses.js');
  let filtered = [...VERSES];

  // 1. Filter by provenance
  if (source === 'curated') {
    filtered = filtered.filter(v => v.provenance === 'curated');
  } else if (source === 'existing_generator') {
    filtered = filtered.filter(v => v.provenance !== 'user_generated');
  }

  // 2. Mode-specific filters
  if (mode === 'ranked') {
    filtered = filtered.filter(v =>
      v.type === 'bayt' &&
      v.bahrStatus === 'verified' &&
      v.needsVerification !== true &&
      v.provenance !== 'user_generated'
    );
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

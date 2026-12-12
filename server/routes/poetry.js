const express = require('express');
const router = express.Router();

const PRIVATE_POET_MARKERS = new Set(['الشاعر', '—']);

/**
 * Returns true only for entries eligible for public poetry endpoints and battle challenges.
 */
function isPublicVerse(v) {
  if (!v || typeof v !== 'object') return false;
  if (v.provenance === 'user_generated') return false;
  if (PRIVATE_POET_MARKERS.has(v.poet)) return false;
  return true;
}

/**
 * Loads the public poetry corpus, excluding any personal/unpublished entries.
 */
function getPublicVerses() {
  const VERSES = require('../../public/verses.js');
  return VERSES.filter(isPublicVerse);
}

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

function selectRandomVerse({ excludeId = null } = {}) {
  const pool = getPublicVerses().filter(v => v.standalone === true);
  if (pool.length === 0) return null;

  const candidates = (excludeId !== null && pool.length > 1)
    ? pool.filter(v => String(v.id) !== String(excludeId))
    : pool;
  const activePool = candidates.length > 0 ? candidates : pool;
  const selected = activePool[Math.floor(Math.random() * activePool.length)];

  return {
    id: selected.id,
    type: selected.type,
    poet: selected.poet || null,
    poem: selected.poem || null,
    sadr: selected.sadr || null,
    ajuz: selected.ajuz || null,
    text: selected.text || null,
    bahr: selected.bahr || null,
    rhyme: selected.rhyme || null,
    provenance: selected.provenance || 'curated',
    verseType: selected.verseType || 'unknown'
  };
}

function selectChallenge({ source = 'mixed', mode = 'casual', difficulty = 'beginner' } = {}) {
  let filtered = getPublicVerses();

  // 1. Filter by provenance (personal poems are already excluded by getPublicVerses)
  if (source === 'curated') {
    filtered = filtered.filter(v => v.provenance === 'curated');
  } else if (source === 'existing_generator') {
    filtered = filtered.filter(v => v.standalone === true);
  }

  // 2. Mode-specific filters
  if (mode === 'ranked') {
    filtered = filtered.filter(v =>
      v.type === 'bayt' &&
      v.bahrStatus === 'verified' &&
      v.needsVerification !== true
    );
  }

  if (filtered.length === 0) {
    return null;
  }

  const selected = filtered[Math.floor(Math.random() * filtered.length)];
  return formatPoetryVerse(selected);
}

// GET /api/poetry/random
router.get('/random', (req, res) => {
  const verse = selectRandomVerse({ excludeId: req.query.excludeId || null });
  if (!verse) {
    return res.status(404).json({
      error: {
        code: 'NO_VERSE_AVAILABLE',
        message: 'لا توجد أبيات متاحة حاليًا',
        retryable: false
      }
    });
  }

  res.json({ verse });
});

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
module.exports.isPublicVerse = isPublicVerse;
module.exports.getPublicVerses = getPublicVerses;
module.exports.selectRandomVerse = selectRandomVerse;
module.exports.selectChallenge = selectChallenge;
module.exports.formatPoetryVerse = formatPoetryVerse;

const test = require('node:test');
const assert = require('node:assert/strict');
const VERSES = require('../public/verses');
const { selectChallenge, formatPoetryVerse } = require('../server/routes/poetry');

test('verses.js exports non-empty array of valid verses', () => {
  assert.ok(Array.isArray(VERSES));
  assert.ok(VERSES.length > 0);

  for (const v of VERSES) {
    assert.ok(v.id, 'Every verse must have an id');
    assert.ok(v.type === 'bayt' || v.type === 'stanza', 'Type must be bayt or stanza');
    assert.ok(v.poet !== undefined, 'Poet field must exist');
    if (v.type === 'bayt') {
      assert.ok(v.sadr, 'Bayt must have sadr');
      assert.ok(v.ajuz, 'Bayt must have ajuz');
    } else {
      assert.ok(v.text, 'Stanza must have text');
    }
  }
});

test('selectChallenge selects valid challenges for casual mode', () => {
  const casualChallenge = selectChallenge({ source: 'mixed', mode: 'casual' });
  assert.ok(casualChallenge);
  assert.ok(casualChallenge.text);
  assert.ok(casualChallenge.id);
});

test('selectChallenge does not offer ranked mode without owner-approved meter data', () => {
  const rankedChallenge = selectChallenge({ source: 'curated', mode: 'ranked' });
  assert.equal(rankedChallenge, null);
});

test('selectChallenge handles source filtering accurately', () => {
  const curated = selectChallenge({ source: 'curated', mode: 'casual' });
  assert.equal(curated.provenance, 'curated');
});

test('selectChallenge presents every library item as one anonymous-safe bayt shape', () => {
  for (let attempt = 0; attempt < 100; attempt++) {
    const challenge = selectChallenge({ source: 'mixed', mode: 'casual' });
    assert.equal(challenge.type, 'bayt');
    assert.ok(challenge.sadr);
    assert.ok(challenge.ajuz);
  }

  const authorChallenge = formatPoetryVerse(VERSES.find(v => v.id === 100));
  assert.equal(authorChallenge.type, 'bayt');
  assert.equal(authorChallenge.poet, 'مجهول');
  assert.ok(authorChallenge.sadr);
  assert.ok(authorChallenge.ajuz);
});

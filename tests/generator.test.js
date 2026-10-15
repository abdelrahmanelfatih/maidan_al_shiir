const test = require('node:test');
const assert = require('node:assert/strict');
const VERSES = require('../verses');
const { selectChallenge } = require('../server/routes/poetry');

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

test('selectChallenge selects valid challenges for casual and ranked modes', () => {
  const casualChallenge = selectChallenge({ source: 'mixed', mode: 'casual' });
  assert.ok(casualChallenge);
  assert.ok(casualChallenge.text);
  assert.ok(casualChallenge.id);

  const rankedChallenge = selectChallenge({ source: 'curated', mode: 'ranked' });
  assert.ok(rankedChallenge);
  assert.notEqual(rankedChallenge.bahrStatus, 'unknown');
  assert.notEqual(rankedChallenge.provenance, 'user_generated');
});

test('selectChallenge handles source filtering accurately', () => {
  const curated = selectChallenge({ source: 'curated', mode: 'casual' });
  assert.equal(curated.provenance, 'curated');
});

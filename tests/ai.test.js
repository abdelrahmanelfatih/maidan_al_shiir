const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const Module = require('module');
const express = require('express');

const {
  buildJudgePrompt,
  validateJudgeResponse,
  getModelCandidates: getJudgeModels
} = require('../server/lib/ai-judge');
const { getModelCandidates: getOpponentModels } = require('../server/lib/ai-opponent');

const APPROVED_BATTLE_CHALLENGE = Object.freeze({
  id: 'ai-test-approved-challenge',
  type: 'bayt',
  provenance: 'curated',
  text: 'synthetic challenge opening / synthetic challenge closing',
  sadr: 'synthetic challenge opening',
  ajuz: 'synthetic challenge closing',
  visibility: 'public',
  publicationStatus: 'published',
  battleEligible: true,
  battleCategories: ['mixed']
});

function isApprovedBattleChallenge(verse) {
  return verse?.visibility === 'public'
    && verse.publicationStatus === 'published'
    && verse.battleEligible === true
    && verse.battleCategories?.includes('mixed') === true;
}

function validJudgeResponse() {
  const category = { rating: 0.6, status: 'scored', confidence: 'medium', reason: 'سبب' };
  return {
    verses: [
      {
        contestant: 'A',
        categories: {
          poeticQuality: category,
          relevance: category,
          originality: category,
          wit: category
        }
      },
      {
        contestant: 'B',
        categories: {
          poeticQuality: category,
          relevance: category,
          originality: category,
          wit: category
        }
      }
    ]
  };
}

function loadMockedBattles({ judgeStub = false, mockAi = true }) {
  const battlesPath = require.resolve('../server/routes/battles');
  const storePath = require.resolve('../server/lib/store');
  const opponentPath = require.resolve('../server/lib/ai-opponent');
  const judgePath = require.resolve('../server/lib/ai-judge');
  const originalLoad = Module._load;

  delete require.cache[battlesPath];
  delete require.cache[storePath];
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === battlesPath && request === './poetry') {
      return {
        getChallenge: async ({ source, mode }) => (
          source === 'curated' && mode === 'casual' ? APPROVED_BATTLE_CHALLENGE : null
        )
      };
    }
    if (parent?.filename === battlesPath && request === '../lib/privacy') {
      return {
        isPrivateSnapshot: async snapshot => !isApprovedBattleChallenge(snapshot)
      };
    }
    if (mockAi && parent?.filename === battlesPath && request === '../lib/ai-opponent') {
      return {
        generateOpponentVerse: async () => ({
          sadr: 'رد الخصم',
          ajuz: 'بيت الخصم',
          text: 'رد الخصم / بيت الخصم',
          isStub: false
        })
      };
    }
    if (mockAi && parent?.filename === battlesPath && request === '../lib/ai-judge') {
      return {
        judgeVerses: async (contract, sourceVerse, contestantA, contestantB) => {
          if (judgeStub) return { isStub: true };
          const category = rating => ({ rating, status: 'scored', confidence: 'medium', reason: 'test' });
          const categories = rating => ({
            meter: { rating: 0, status: 'not_scored', confidence: 'low' },
            rhyme: { rating: 0, status: 'not_scored', confidence: 'low' },
            poeticQuality: category(rating),
            relevance: category(rating),
            originality: category(rating),
            wit: category(rating)
          });
          return {
            isStub: false,
            verses: [
              { contestant: 'A', categories: categories(1) },
              { contestant: 'B', categories: categories(0) }
            ]
          };
        }
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  const router = require(battlesPath);
  Module._load = originalLoad;
  return router;
}

async function createMockBattle({ randomValue, judgeStub = false }) {
  const storePath = path.join(os.tmpdir(), `maidan-ai-mock-${process.pid}-${randomValue}.json`);
  process.env.STORE_PATH = storePath;
  process.env.GEMINI_API_KEY = 'mock-key';
  const originalRandom = Math.random;
  Math.random = () => randomValue;
  const router = loadMockedBattles({ judgeStub });
  const app = express();
  app.use(express.json());
  app.use('/api/battles', router);
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const cleanup = async () => {
    Math.random = originalRandom;
    await new Promise(resolve => server.close(resolve));
    try { fs.unlinkSync(storePath); } catch (_) {}
  };
  return { baseUrl, cleanup };
}

async function createApprovedMatch(baseUrl) {
  const response = await fetch(`${baseUrl}/api/battles`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'casual', source: 'curated' })
  });
  const match = await response.json();
  assert.equal(response.status, 201);
  assert.match(match.matchId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  return match;
}

test('buildJudgePrompt is neutral and does not anchor ratings', () => {
  const prompt = buildJudgePrompt(
    { rubricVersion: '1.0', requiredBahr: 'بحر الطويل', rhymePolicy: 'player_establishes' },
    { text: 'بيت التحدي' },
    { text: 'بيت ألف' },
    { text: 'بيت باء' }
  );

  for (const forbidden of ['مبتدئ', 'beginner', 'اصطناعي', 'artificial', 'AI']) {
    assert.equal(prompt.includes(forbidden), false, `prompt contains ${forbidden}`);
  }
  assert.equal(/"rating":\s*0\.[0-9]+/.test(prompt), false);

  const swapped = buildJudgePrompt(
    { rubricVersion: '1.0', requiredBahr: 'بحر الطويل', rhymePolicy: 'player_establishes' },
    { text: 'بيت التحدي' },
    { text: 'بيت باء' },
    { text: 'بيت ألف' }
  );
  const normalizeVerses = value => value.replace(/بيت المتسابق [AB]:\n"[^"]*"/g, 'CONTESTANT_VERSE');
  assert.equal(normalizeVerses(prompt), normalizeVerses(swapped));
});

test('validateJudgeResponse rejects malformed or duplicate contestant results', () => {
  assert.equal(validateJudgeResponse(validJudgeResponse()).success, true);

  const malformed = validJudgeResponse();
  delete malformed.verses[0].categories.wit;
  assert.equal(validateJudgeResponse(malformed).success, false);

  const duplicate = validJudgeResponse();
  duplicate.verses[1].contestant = 'A';
  assert.equal(validateJudgeResponse(duplicate).success, false);
});

test('GEMINI_MODELS configures both AI model candidate lists', () => {
  const previous = process.env.GEMINI_MODELS;
  process.env.GEMINI_MODELS = 'model-a, model-b';
  assert.deepEqual(getJudgeModels(), ['model-a', 'model-b']);
  assert.deepEqual(getOpponentModels(), ['model-a', 'model-b']);
  if (previous === undefined) delete process.env.GEMINI_MODELS;
  else process.env.GEMINI_MODELS = previous;
});

test('no-key opponent refusal returns 503 and leaves the round unscored', async () => {
  const storePath = path.join(os.tmpdir(), `maidan-ai-test-${process.pid}.json`);
  process.env.STORE_PATH = storePath;
  process.env.GEMINI_API_KEY = '';

  const app = express();
  app.use(express.json());
  app.use('/api/battles', loadMockedBattles({ mockAi: false }));
  const server = http.createServer(app);

  await new Promise(resolve => server.listen(0, resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const match = await createApprovedMatch(baseUrl);

    const submitResponse = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sadr: 'يا قلبُ صبرًا فالطريقُ طويلُ', ajuz: 'والنورُ يأتي بعد ليلٍ يزولُ' })
    });
    const refusal = await submitResponse.json();
    assert.equal(submitResponse.status, 503);
    assert.equal(refusal.error.code, 'AI_UNAVAILABLE');
    assert.equal(refusal.error.retryable, true);

    const details = await fetch(`${baseUrl}/api/battles/${match.matchId}`).then(response => response.json());
    assert.equal(details.match.status, 'in_progress');
    assert.equal(details.rounds[0].status, 'awaiting_player');
    assert.equal(Object.hasOwn(details.rounds[0], 'playerScore'), false);
    assert.equal(Object.hasOwn(details.rounds[0], 'aiScore'), false);
  } finally {
    await new Promise(resolve => server.close(resolve));
    try { fs.unlinkSync(storePath); } catch (_) {}
  }
});

test('A/B mapping maps judge scores back to the player correctly', async () => {
  for (const [randomValue, expectedWinner] of [[0, 'player'], [0.99, 'ai']]) {
    const { baseUrl, cleanup } = await createMockBattle({ randomValue });
    try {
      const match = await createApprovedMatch(baseUrl);
      const resultResponse = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sadr: 'يا قلبُ صبرًا فالطريقُ طويلُ', ajuz: 'والنورُ يأتي بعد ليلٍ يزولُ' })
      });
      const result = await resultResponse.json();
      assert.equal(resultResponse.status, 200);
      assert.equal(result.roundWinner, expectedWinner);
    } finally {
      await cleanup();
    }
  }
});

test('judge stub refusal returns 503 without a scored round', async () => {
  const { baseUrl, cleanup } = await createMockBattle({ randomValue: 0.2, judgeStub: true });
  try {
    const match = await createApprovedMatch(baseUrl);
    const response = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sadr: 'يا قلبُ صبرًا فالطريقُ طويلُ', ajuz: 'والنورُ يأتي بعد ليلٍ يزولُ' })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, 'AI_UNAVAILABLE');
    const details = await fetch(`${baseUrl}/api/battles/${match.matchId}`).then(result => result.json());
    assert.equal(details.rounds[0].status, 'awaiting_player');
    assert.equal(Object.hasOwn(details.rounds[0], 'playerScore'), false);
  } finally {
    await cleanup();
  }
});
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const Module = require('module');
const express = require('express');

process.env.DATA_BACKEND = 'file';

const {
  buildJudgePrompt,
  validateJudgeResponse,
  validateEvidenceForContestants,
  judgeVerses,
  getModelCandidates: getJudgeModels,
  runWithTimeout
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
  const scores = {
    languageExpression: 0.6,
    imageryOriginality: 0.6,
    coherenceMeaning: 0.6,
    rhythmMetre: 0.6,
    rhymeStructure: 0.6,
    emotionalImpact: 0.6
  };
  return {
    verses: [
      { contestant: 'A', scores, metreConfidence: 'medium' },
      { contestant: 'B', scores, metreConfidence: 'medium' }
    ],
    explanation: 'يتقارب البيتان في المعنى والصياغة مع اختلاف محدود في الصورة.',
    evidence: [
      { contestant: 'A', text: 'بيت ألف' },
      { contestant: 'B', text: 'رد الخصم' }
    ]
  };
}

function loadMockedBattles({ judgeStub = false, mockAi = true, draw = false, deepStub = false, judgeCallCounter = null } = {}) {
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
        deepAnalyzeVerses: async () => deepStub
          ? { isStub: true, analysis: null }
          : {
              isStub: false,
              analysis: {
                verses: [
                  { contestant: 'A', languageExpression: 'تعبير واضح', imageryOriginality: 'صورة محتملة', coherenceInterpretation: 'معنى متماسك', rhythmMetre: 'الوزن غير مؤكد', rhymeStructure: 'بناء متوازن', emotionalImpact: 'أثر فني متوسط', strengths: ['وضوح العبارة'], weaknesses: ['تكرار الصياغة'] },
                  { contestant: 'B', languageExpression: 'تعبير قوي', imageryOriginality: 'صورة لافتة', coherenceInterpretation: 'معنى متماسك', rhythmMetre: 'الوزن غير مؤكد', rhymeStructure: 'بناء متوازن', emotionalImpact: 'أثر فني جيد', strengths: ['الصورة البلاغية'], weaknesses: ['التفسير المباشر'] }
                ]
              }
            },
        judgeVerses: async (contract, sourceVerse, contestantA, contestantB) => {
          if (judgeCallCounter) judgeCallCounter.count++;
          if (judgeCallCounter?.failFirst && judgeCallCounter.count === 1) {
            return { isStub: true };
          }
          if (judgeStub) return { isStub: true };
          const rating = draw ? 0.6 : undefined;
          const category = value => ({ rating: value, status: 'scored', confidence: 'medium', reason: 'test' });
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
              { contestant: 'A', categories: categories(rating ?? 1) },
              { contestant: 'B', categories: categories(rating ?? 0) }
            ],
            explanation: 'اختلاف واضح في قوة الصورة والمعنى والاستقامة الأدبية بين البيتين.',
            evidence: [
              { contestant: 'A', text: 'بيت ألف' },
              { contestant: 'B', text: 'بيت باء' }
            ],
            telemetry: { success: true, model: 'mock-model', aiRequestDurationMs: 10, parseValidationDurationMs: 1, totalDurationMs: 11 }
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

async function createMockBattle({ randomValue, judgeStub = false, draw = false, deepStub = false, judgeCallCounter = null }) {
  const storePath = path.join(os.tmpdir(), `maidan-ai-mock-${process.pid}-${randomValue}.json`);
  process.env.STORE_PATH = storePath;
  process.env.GEMINI_API_KEY = 'mock-key';
  const originalRandom = Math.random;
  Math.random = () => randomValue;
  const router = loadMockedBattles({ judgeStub, draw, deepStub, judgeCallCounter });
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
  const normalizeVerses = value => value.replace(/[AB]: "[^"]*"/g, 'CONTESTANT_VERSE');
  assert.equal(normalizeVerses(prompt), normalizeVerses(swapped));
});

test('validateJudgeResponse rejects malformed or duplicate contestant results', () => {
  assert.equal(validateJudgeResponse(validJudgeResponse()).success, true);

  const malformed = validJudgeResponse();
  delete malformed.verses[0].scores.emotionalImpact;
  assert.equal(validateJudgeResponse(malformed).success, false);

  const duplicate = validJudgeResponse();
  duplicate.verses[1].contestant = 'A';
  assert.equal(validateJudgeResponse(duplicate).success, false);
});

test('validateJudgeResponse rejects unexpected score values', () => {
  const response = validJudgeResponse();
  response.verses[0].scores.languageExpression = 1.5;
  assert.equal(validateJudgeResponse(response).success, false);

  const missingEvidence = validJudgeResponse();
  missingEvidence.evidence = [];
  assert.equal(validateJudgeResponse(missingEvidence).success, false);
});

test('valid Arabic evidence is accepted and mismatched evidence is rejected', () => {
  const contestantA = { text: 'يا قلبُ صبرًا فالطريقُ طويلُ' };
  const contestantB = { text: 'والنورُ يأتي بعد ليلٍ يزولُ' };
  const valid = {
    verses: [
      { contestant: 'A', scores: { languageExpression: 0.6, imageryOriginality: 0.6, coherenceMeaning: 0.6, rhythmMetre: 0.6, rhymeStructure: 0.6, emotionalImpact: 0.6 } },
      { contestant: 'B', scores: { languageExpression: 0.6, imageryOriginality: 0.6, coherenceMeaning: 0.6, rhythmMetre: 0.6, rhymeStructure: 0.6, emotionalImpact: 0.6 } }
    ],
    explanation: 'يتقارب البيتان في المعنى والصياغة مع اختلاف محدود في الصورة.',
    evidence: [
      { contestant: 'A', text: 'قلب صبرا فالطريق' },
      { contestant: 'B', text: 'النور يأتي بعد ليل' }
    ]
  };
  assert.equal(validateEvidenceForContestants(valid, contestantA, contestantB).success, true);

  const fabricated = structuredClone(valid);
  fabricated.evidence[0].text = 'عبارة لم تظهر في البيت';
  assert.equal(validateEvidenceForContestants(fabricated, contestantA, contestantB).success, false);

  const wrongContestant = structuredClone(valid);
  wrongContestant.evidence[1].text = 'قلبُ صبرًا';
  wrongContestant.evidence[1].contestant = 'B';
  assert.equal(validateEvidenceForContestants(wrongContestant, contestantA, contestantB).success, false);
});

test('GEMINI_MODELS configures both AI model candidate lists', () => {
  const previous = process.env.GEMINI_MODELS;
  process.env.GEMINI_MODELS = 'model-a, model-b';
  assert.deepEqual(getJudgeModels(), ['model-a', 'model-b']);
  assert.deepEqual(getOpponentModels(), ['model-a', 'model-b']);
  if (previous === undefined) delete process.env.GEMINI_MODELS;
  else process.env.GEMINI_MODELS = previous;
});

test('AI timeout is bounded and rejects with a safe timeout error', async () => {
  await assert.rejects(
    runWithTimeout(new Promise(resolve => setTimeout(resolve, 50)), 5, 'AI judge timeout'),
    /AI judge timeout/
  );
});

test('Quick Judge makes exactly one Gemini call with no fallback on success', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModels = process.env.GEMINI_MODELS;
  process.env.GEMINI_API_KEY = 'mock-key';
  process.env.GEMINI_MODELS = 'model-a, model-b';
  let calls = 0;
  const response = {
    verses: [
      { contestant: 'A', scores: { languageExpression: 0.6, imageryOriginality: 0.6, coherenceMeaning: 0.6, rhythmMetre: 0.6, rhymeStructure: 0.6, emotionalImpact: 0.6 } },
      { contestant: 'B', scores: { languageExpression: 0.5, imageryOriginality: 0.5, coherenceMeaning: 0.5, rhythmMetre: 0.5, rhymeStructure: 0.5, emotionalImpact: 0.5 } }
    ],
    explanation: 'يتقارب البيتان في المعنى والصياغة مع اختلاف محدود في الصورة.',
    evidence: [
      { contestant: 'A', text: 'بيت ألف' },
      { contestant: 'B', text: 'بيت باء' }
    ]
  };
  const genAI = {
    getGenerativeModel: ({ model }) => ({
      generateContent: async () => {
        calls++;
        assert.equal(model, 'model-a');
        return { response: { text: () => JSON.stringify(response) } };
      }
    })
  };
  const result = await judgeVerses({}, {}, { text: 'بيت ألف' }, { text: 'بيت باء' }, {}, { genAI });
  assert.equal(calls, 1);
  assert.equal(result.isStub, false);
  if (previousKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousKey;
  if (previousModels === undefined) delete process.env.GEMINI_MODELS; else process.env.GEMINI_MODELS = previousModels;
});

test('Quick Judge makes exactly one Gemini call on failure and never tries fallback', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModels = process.env.GEMINI_MODELS;
  process.env.GEMINI_API_KEY = 'mock-key';
  process.env.GEMINI_MODELS = 'model-a, model-b';
  let calls = 0;
  const genAI = {
    getGenerativeModel: () => ({
      generateContent: async () => {
        calls++;
        throw new Error('mock service failure');
      }
    })
  };
  const result = await judgeVerses({}, {}, { text: 'بيت ألف' }, { text: 'بيت باء' }, {}, { genAI });
  assert.equal(calls, 1);
  assert.equal(result.isStub, true);
  assert.equal(result.telemetry.success, false);
  if (previousKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previousKey;
  if (previousModels === undefined) delete process.env.GEMINI_MODELS; else process.env.GEMINI_MODELS = previousModels;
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

test('quick judge returns a server-controlled draw for comparable scores', async () => {
  const { baseUrl, cleanup } = await createMockBattle({ randomValue: 0.2, draw: true });
  try {
    const match = await createApprovedMatch(baseUrl);
    const response = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sadr: 'قلبي الساكنُ', ajuz: 'والروحُ في ليلٍ' })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.roundWinner, 'draw');
    assert.equal(typeof body.explanation, 'string');
    assert.ok(Array.isArray(body.evidence));
  } finally {
    await cleanup();
  }
});

test('deep analysis is separate and does not change the official round result', async () => {
  const { baseUrl, cleanup } = await createMockBattle({ randomValue: 0.2 });
  try {
    const match = await createApprovedMatch(baseUrl);
    const submit = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sadr: 'قلبي الساكنُ', ajuz: 'والروحُ في ليلٍ' })
    });
    const result = await submit.json();
    assert.equal(submit.status, 200);
    const officialWinner = result.roundWinner;

    const deep = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/deep-analysis`, {
      method: 'POST'
    });
    const deepBody = await deep.json();
    assert.equal(deep.status, 200);
    assert.equal(deepBody.officialRoundWinner, officialWinner);
    assert.equal(deepBody.analysis.verses.length, 2);
  } finally {
    await cleanup();
  }
});

test('deep analysis service failure is retryable and does not persist a result', async () => {
  const { baseUrl, cleanup } = await createMockBattle({ randomValue: 0.2, deepStub: true });
  try {
    const match = await createApprovedMatch(baseUrl);
    await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sadr: 'قلبي الساكنُ', ajuz: 'والروحُ في ليلٍ' })
    });
    const deep = await fetch(`${baseUrl}/api/battles/${match.matchId}/rounds/1/deep-analysis`, {
      method: 'POST'
    });
    const body = await deep.json();
    assert.equal(deep.status, 503);
    assert.equal(body.error.code, 'AI_UNAVAILABLE');
    assert.equal(body.error.retryable, true);
  } finally {
    await cleanup();
  }
});

test('two concurrent evaluation attempts produce one claim and one AI evaluation', async () => {
  const judgeCallCounter = { count: 0 };
  const { baseUrl, cleanup } = await createMockBattle({ randomValue: 0.2, judgeCallCounter });
  try {
    const match = await createApprovedMatch(baseUrl);
    const endpoint = `${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`;
    const body = JSON.stringify({ sadr: 'قلبي الساكنُ', ajuz: 'والروحُ في ليلٍ' });
    const [first, second] = await Promise.all([
      fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body }),
      fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    ]);
    assert.equal(first.status === 200 || second.status === 200, true);
    assert.equal(first.status === 409 || second.status === 409, true);
    assert.equal(judgeCallCounter.count, 1);
  } finally {
    await cleanup();
  }
});

test('failed evaluation can be retried and successful evaluation cannot be duplicated', async () => {
  const judgeCallCounter = { count: 0, failFirst: true };
  const { baseUrl, cleanup } = await createMockBattle({ randomValue: 0.2, judgeCallCounter });
  try {
    const match = await createApprovedMatch(baseUrl);
    const endpoint = `${baseUrl}/api/battles/${match.matchId}/rounds/1/player-verse`;
    const body = JSON.stringify({ sadr: 'قلبي الساكنُ', ajuz: 'والروحُ في ليلٍ' });
    const first = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(first.status, 503);

    const retry = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    const retryBody = await retry.json();
    assert.equal(retry.status, 200, JSON.stringify(retryBody));
    assert.equal(judgeCallCounter.count, 2);

    const duplicate = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal(duplicate.status, 400);
    assert.equal(judgeCallCounter.count, 2);
  } finally {
    await cleanup();
  }
});
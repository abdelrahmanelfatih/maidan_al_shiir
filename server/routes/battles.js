const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');

const { createLimiter } = require('../lib/rateLimiter');
const { createContract } = require('../lib/contract');
const { validateVerseInput, checkDuplicate } = require('../lib/validator');
const { preserveOriginal } = require('../lib/normalizer');
const { analyzeMeter, analyzeRhyme } = require('../lib/analyzer');
const { generateOpponentVerse } = require('../lib/ai-opponent');
const { judgeVerses, deepAnalyzeVerses } = require('../lib/ai-judge');
const { calculateVerseScore, calculateMatchMean, determineWinner } = require('../lib/scorer');
const {
  saveMatch,
  getMatch,
  saveRound,
  getRoundsForMatch,
  claimRoundEvaluation,
  releaseRoundEvaluation,
  saveRoundResult
} = require('../repositories/battleRepository');
const { getChallenge } = require('./poetry');
const { isPrivateSnapshot } = require('../lib/privacy');

const router = express.Router();

// Rate limiters
const battleLimiter = createLimiter(parseInt(process.env.RATE_LIMIT_BATTLES_PER_HOUR, 10) || 10);
const submissionLimiter = createLimiter(parseInt(process.env.RATE_LIMIT_SUBMISSIONS_PER_HOUR, 10) || 30);

function formalCategoryFromAnalysis(analysis) {
  if (!analysis || analysis.status === 'unknown' || analysis.confidence === 'low') {
    return {
      rating: 0,
      status: 'not_scored',
      confidence: analysis?.confidence || 'unavailable',
      reason: analysis?.explanation || 'لا تتوفر ثقة كافية للتحليل العروضي'
    };
  }

  return {
    rating: analysis.status === 'pass' ? 1 : 0,
    status: 'scored',
    confidence: analysis.confidence,
    reason: analysis.explanation || ''
  };
}

function applyFormalCategories(categories, analysis) {
  return {
    ...categories,
    meter: formalCategoryFromAnalysis(analysis.meter),
    rhyme: formalCategoryFromAnalysis(analysis.rhyme)
  };
}

function hasHighConfidenceFormalFailure(analysis) {
  return ['meter', 'rhyme'].some(category => {
    const result = analysis?.[category];
    return result && result.confidence !== 'low' && result.status === 'possible_error';
  });
}

function ratingScore(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0;
}

function toQuickCategories(judging, analysis) {
  const legacy = judging?.categories || {};
  const aiScores = judging?.scores || {};
  const meter = analysis?.meter;
  const rhyme = analysis?.rhyme;

  const meterRating = !meter || meter.status === 'unknown' || meter.confidence === 'low'
    ? ratingScore(aiScores.rhythmMetre)
    : meter.status === 'pass' ? 1 : meter.status === 'possible_error' ? 0 : ratingScore(aiScores.rhythmMetre);
  const meterStatus = !meter || meter.status === 'unknown' || meter.confidence === 'low'
    ? 'uncertain'
    : 'scored';

  const rhymeRating = !rhyme || rhyme.status === 'unknown' || rhyme.confidence === 'low'
    ? ratingScore(aiScores.rhymeStructure)
    : rhyme.status === 'pass' ? 1 : rhyme.status === 'possible_error' ? 0 : ratingScore(aiScores.rhymeStructure);
  const rhymeStatus = !rhyme || rhyme.status === 'unknown' || rhyme.confidence === 'low'
    ? 'uncertain'
    : 'scored';

  return {
    languageExpression: {
      rating: ratingScore(aiScores.languageExpression ?? legacy.poeticQuality?.rating),
      status: 'scored',
      confidence: 'medium',
      reason: 'تقييم مستقل للغة والتعبير'
    },
    imageryOriginality: {
      rating: ratingScore(aiScores.imageryOriginality ?? legacy.originality?.rating),
      status: 'scored',
      confidence: 'medium',
      reason: 'تقييم مستقل للصور والأصالة'
    },
    coherenceMeaning: {
      rating: ratingScore(aiScores.coherenceMeaning ?? legacy.relevance?.rating),
      status: 'scored',
      confidence: 'medium',
      reason: 'تقييم مستقل للتماسك والمعنى'
    },
    rhythmMetre: {
      rating: meterRating,
      status: meterStatus,
      confidence: meter?.confidence || 'low',
      reason: meter?.explanation || 'لا يتوفر تحقق موثوق للوزن'
    },
    rhymeStructure: {
      rating: rhymeRating,
      status: rhymeStatus,
      confidence: rhyme?.confidence || 'low',
      reason: rhyme?.explanation || 'لا يتوفر تحقق موثوق للقافية'
    },
    emotionalImpact: {
      rating: ratingScore(aiScores.emotionalImpact ?? legacy.wit?.rating),
      status: 'scored',
      confidence: 'medium',
      reason: 'تقييم مستقل للأثر الفني والعاطفي'
    }
  };
}

function determineServerRoundWinner(playerScore, aiScore) {
  if (Math.abs(playerScore - aiScore) <= 2) return 'draw';
  return playerScore > aiScore ? 'player' : 'ai';
}

const createBattleSchema = z.object({
  mode: z.enum(['casual', 'ranked']),
  source: z.enum(['curated', 'existing_generator', 'mixed']).optional().default('mixed'),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional().default('beginner'),
  hintsEnabled: z.boolean().optional().default(true)
});

/**
 * POST /api/battles — Create a new match
 */
router.post('/', battleLimiter, async (req, res, next) => {
  try {
    const parseResult = createBattleSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'بيانات غير صالحة لإنشاء المباراة',
          retryable: false,
          details: parseResult.error.format()
        }
      });
    }

    const { mode, source, difficulty, hintsEnabled } = parseResult.data;

    const sourceVerse = await getChallenge({ source, mode, difficulty });
    if (!sourceVerse) {
      return res.status(404).json({
        error: {
          code: 'NO_CHALLENGE_AVAILABLE',
          message: 'لا توجد تحديات متاحة لهذه الإعدادات',
          retryable: false
        }
      });
    }

    const contract = createContract(sourceVerse, mode, difficulty, hintsEnabled);
    const matchId = uuidv4();

    const match = {
      id: matchId,
      mode,
      status: 'in_progress',
      sourceVerseId: sourceVerse.id,
      sourceVerse,
      difficulty,
      roundCount: 3,
      battleContract: contract,
      currentRound: 1,
      createdAt: new Date().toISOString()
    };

    const firstRound = {
      id: uuidv4(),
      matchId,
      roundNumber: 1,
      playerText: '',
      status: 'awaiting_player',
      createdAt: new Date().toISOString()
    };

    await saveMatch(match);
    await saveRound(firstRound);

    return res.status(201).json({
      matchId,
      status: 'in_progress',
      currentRound: 1,
      roundCount: 3,
      contract,
      sourceVerse
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/battles/:matchId/rounds/:roundNumber/player-verse — Submit player verse
 */
router.post('/:matchId/rounds/:roundNumber/player-verse', submissionLimiter, async (req, res, next) => {
  let claimToken = null;
  let roundNumber = null;
  let matchId = null;
  try {
    const match = await getMatch(req.params.matchId);
    matchId = req.params.matchId;
    // A match built on private poetry is reported as absent; its stored data is kept.
    if (!match || await isPrivateSnapshot(match.sourceVerse, match.mode)) {
      return res.status(404).json({
        error: {
          code: 'MATCH_NOT_FOUND',
          message: 'المباراة غير موجودة',
          retryable: false
        }
      });
    }

    if (match.status !== 'in_progress') {
      return res.status(400).json({
        error: {
          code: 'MATCH_NOT_ACTIVE',
          message: 'المباراة ليست قيد التقدم',
          retryable: false
        }
      });
    }

    roundNumber = parseInt(req.params.roundNumber, 10);
    if (isNaN(roundNumber) || roundNumber !== match.currentRound) {
      return res.status(400).json({
        error: {
          code: 'ROUND_OUT_OF_ORDER',
          message: `الجولة المطلوبة (${req.params.roundNumber}) لا تطابق الجولة الحالية (${match.currentRound})`,
          retryable: false
        }
      });
    }

    const rounds = await getRoundsForMatch(match.id);
    let round = rounds.find(r => r.roundNumber === roundNumber);
    if (!round) {
      return res.status(404).json({
        error: {
          code: 'ROUND_NOT_FOUND',
          message: 'الجولة غير موجودة',
          retryable: false
        }
      });
    }

    // Idempotency: if already completed, return existing result
    if (round.status === 'completed') {
      const isComplete = match.status === 'completed';
      return res.json({
        roundNumber: round.roundNumber,
        status: 'completed',
        player: {
          text: round.playerText,
          sadr: round.playerSadr,
          ajuz: round.playerAjuz,
          score: round.playerScore,
          categories: round.playerScoreDetails?.categoryBreakdown || round.playerJudging?.categories || {},
          strength: round.playerJudging?.strength,
          improvementTip: round.playerJudging?.improvementTip
        },
        ai: {
          text: round.aiText,
          sadr: round.aiSadr,
          ajuz: round.aiAjuz,
          score: round.aiScore,
          categories: round.aiScoreDetails?.categoryBreakdown || round.aiJudging?.categories || {},
          isStub: Boolean(round.aiIsStub)
        },
        judgeIsStub: Boolean(round.judgeIsStub),
        roundWinner: round.roundWinner,
        explanation: round.quickJudge?.explanation || '',
        evidence: round.quickJudge?.evidence || [],
        judgeTelemetry: round.quickJudge?.telemetry || null,
        nextRound: round.roundNumber < 3 ? round.roundNumber + 1 : null,
        matchComplete: isComplete,
        matchResult: isComplete ? {
          playerMean: match.playerMean,
          aiMean: match.aiMean,
          winner: match.winner
        } : null
      });
    }

    if (round.status === 'evaluating') {
      return res.status(409).json({
        error: {
          code: 'ROUND_IN_PROGRESS',
          message: 'جاري تقييم هذه الجولة حاليًا',
          retryable: true
        }
      });
    }

    const { text, sadr, ajuz } = req.body || {};

    // Validate verse input
    const validation = validateVerseInput(text, sadr, ajuz);
    if (!validation.valid) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_FAILED',
          message: validation.error,
          retryable: true,
          details: { status: validation.status }
        }
      });
    }

    // Duplicate check vs source verse
    const sourceVerseText = match.sourceVerse?.text || '';
    const duplicateCheck = checkDuplicate(text || (sadr + ' ' + ajuz), sourceVerseText);
    if (duplicateCheck.isDuplicate) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'النص المدخل مطابق أو شديد الشبه ببيت التحدي. الرجاء كتابة بيت من نظمك الخاص.',
          retryable: true,
          details: { status: 'duplicate_suspected', similarity: duplicateCheck.similarity }
        }
      });
    }

    claimToken = uuidv4();
    const claimedRound = await claimRoundEvaluation(match.id, roundNumber, claimToken);
    if (!claimedRound) {
      return res.status(409).json({
        error: {
          code: 'ROUND_IN_PROGRESS',
          message: 'جاري تقييم هذه الجولة حاليًا أو تم احتسابها بالفعل',
          retryable: true
        }
      });
    }
    round = claimedRound;

    // Preserve original text
    const rawSubmitted = preserveOriginal(
      (text && text.trim()) ||
      (sadr && ajuz ? `${sadr.trim()} / ${ajuz.trim()}` : (sadr || ajuz || '').trim())
    );

    round.playerText = rawSubmitted;
    round.playerSadr = sadr ? sadr.trim() : undefined;
    round.playerAjuz = ajuz ? ajuz.trim() : undefined;

    // Formal analysis on player text
    const playerMeterAnalysis = await analyzeMeter(validation.normalizedText, match.battleContract.requiredBahr);
    const expectedRhyme = round.establishedRhyme || match.sourceVerse?.rhyme || null;
    const playerRhymeAnalysis = await analyzeRhyme(rawSubmitted, ajuz, expectedRhyme);

    if (roundNumber === 1 && playerRhymeAnalysis.detectedRhyme) {
      round.establishedRhyme = playerRhymeAnalysis.detectedRhyme;
    }

    round.status = 'evaluating';
    round.playerAnalysis = {
      meter: playerMeterAnalysis,
      rhyme: playerRhymeAnalysis
    };
    await saveRound(round);

    // Generate and formally validate the AI opponent verse.
    const maxOpponentAttempts = parseInt(process.env.AI_MAX_RETRIES, 10) || 2;
    let aiVerse = null;
    let aiMeterAnalysis = null;
    let aiRhymeAnalysis = null;

    for (let attempt = 1; attempt <= maxOpponentAttempts; attempt++) {
      aiVerse = await generateOpponentVerse(
        match.battleContract,
        match.sourceVerse,
        rounds,
        { text: rawSubmitted, sadr, ajuz },
        match.difficulty,
        {
          requiredBahr: match.battleContract.requiredBahr,
          requiredRhyme: round.establishedRhyme
        }
      );

      if (aiVerse.isStub) break;

      aiMeterAnalysis = await analyzeMeter(aiVerse.text, match.battleContract.requiredBahr);
      aiRhymeAnalysis = await analyzeRhyme(aiVerse.text, aiVerse.ajuz, round.establishedRhyme);

      if (!hasHighConfidenceFormalFailure({ meter: aiMeterAnalysis, rhyme: aiRhymeAnalysis })) {
        break;
      }

      console.warn(`[battles] Opponent verse failed formal validation on attempt ${attempt}`);
    }

    if (aiVerse.isStub) {
      await releaseRoundEvaluation(match.id, roundNumber, claimToken);
      return res.status(503).json({
        error: {
          code: 'AI_UNAVAILABLE',
          message: 'نتائج تجريبية: الخصم الآلي غير متاح الآن. يرجى المحاولة مرة أخرى.',
          retryable: true,
          details: { aiIsStub: true, judgeIsStub: false }
        }
      });
    }

    if (hasHighConfidenceFormalFailure({ meter: aiMeterAnalysis, rhyme: aiRhymeAnalysis })) {
      await releaseRoundEvaluation(match.id, roundNumber, claimToken);
      return res.status(422).json({
        error: {
          code: 'AI_FORMAL_VALIDATION_FAILED',
          message: 'تعذر توليد رد يحقق الشروط العروضية بعد المحاولات المتاحة. لم تُحتسب الجولة.',
          retryable: true,
          details: { attempts: maxOpponentAttempts }
        }
      });
    }

    round.aiText = aiVerse.text;
    round.aiSadr = aiVerse.sadr;
    round.aiAjuz = aiVerse.ajuz;
    round.aiAnalysis = {
      meter: aiMeterAnalysis,
      rhyme: aiRhymeAnalysis
    };
    round.aiIsStub = false;

    // Anonymized judging
    const playerContestant = {
      text: rawSubmitted,
      sadr: round.playerSadr,
      ajuz: round.playerAjuz,
      analysis: round.playerAnalysis
    };
    const aiContestant = {
      text: aiVerse.text,
      sadr: aiVerse.sadr,
      ajuz: aiVerse.ajuz,
      analysis: round.aiAnalysis
    };
    const playerIsA = Math.random() < 0.5;
    round.contestantMapping = {
      player: playerIsA ? 'A' : 'B',
      ai: playerIsA ? 'B' : 'A'
    };
    const contestantA = playerIsA ? playerContestant : aiContestant;
    const contestantB = playerIsA ? aiContestant : playerContestant;

    const judgeResult = await judgeVerses(
      match.battleContract,
      match.sourceVerse,
      contestantA,
      contestantB,
      { roundNumber, difficulty: match.difficulty }
    );

    if (judgeResult.isStub) {
      await releaseRoundEvaluation(match.id, roundNumber, claimToken);
      return res.status(503).json({
        error: {
          code: 'AI_UNAVAILABLE',
          message: 'نتائج تجريبية: المحكّم الآلي غير متاح الآن. يرجى المحاولة مرة أخرى.',
          retryable: true,
          details: { aiIsStub: false, judgeIsStub: true }
        }
      });
    }

    const judgedA = judgeResult.verses?.find(v => v.contestant === 'A') || judgeResult.verses?.[0];
    const judgedB = judgeResult.verses?.find(v => v.contestant === 'B') || judgeResult.verses?.[1];
    const playerJudging = playerIsA ? judgedA : judgedB;
    const aiJudging = playerIsA ? judgedB : judgedA;

    const playerCategories = toQuickCategories(playerJudging, round.playerAnalysis);
    const aiCategories = toQuickCategories(aiJudging, round.aiAnalysis);
    const scoredPlayerJudging = { ...playerJudging, categories: playerCategories };
    const scoredAiJudging = { ...aiJudging, categories: aiCategories };
    const playerScoreDetails = calculateVerseScore(playerCategories);
    const aiScoreDetails = calculateVerseScore(aiCategories);

    const roundWinner = determineServerRoundWinner(playerScoreDetails.score, aiScoreDetails.score);

    round.playerJudging = scoredPlayerJudging;
    round.aiJudging = scoredAiJudging;
    round.judgeIsStub = false;
    round.playerScore = playerScoreDetails.score;
    round.aiScore = aiScoreDetails.score;
    round.playerScoreDetails = playerScoreDetails;
    round.aiScoreDetails = aiScoreDetails;
    round.roundWinner = roundWinner;
    round.quickJudge = {
      explanation: judgeResult.explanation || 'تعادل هذا البيت بالنتيجة مع البيت المقابل وفق الدرجات المحسوبة.',
      evidence: Array.isArray(judgeResult.evidence) ? judgeResult.evidence : [],
      telemetry: judgeResult.telemetry || null
    };
    round.status = 'completed';
    round.completedAt = new Date().toISOString();
    const completedRound = await saveRoundResult(match.id, roundNumber, claimToken, round);
    if (!completedRound) {
      return res.status(409).json({
        error: {
          code: 'ROUND_RESULT_CONFLICT',
          message: 'تم احتساب هذه الجولة بالفعل ولم يتم استبدال النتيجة',
          retryable: true
        }
      });
    }
    round = completedRound;

    let matchComplete = false;
    let matchResult = null;

    if (roundNumber < 3) {
      const nextRoundNumber = roundNumber + 1;
      const nextRound = {
        id: uuidv4(),
        matchId: match.id,
        roundNumber: nextRoundNumber,
        playerText: '',
        establishedRhyme: round.establishedRhyme,
        status: 'awaiting_player',
        createdAt: new Date().toISOString()
      };
      await saveRound(nextRound);
      match.currentRound = nextRoundNumber;
      await saveMatch(match);
    } else {
      const allRounds = await getRoundsForMatch(match.id);
      const playerScores = allRounds.map(r => r.playerScore).filter(s => typeof s === 'number');
      const aiScores = allRounds.map(r => r.aiScore).filter(s => typeof s === 'number');

      const playerMean = calculateMatchMean(playerScores);
      const aiMean = calculateMatchMean(aiScores);
      const winner = determineWinner(playerMean, aiMean);

      match.status = 'completed';
      match.completedAt = new Date().toISOString();
      match.playerMean = playerMean;
      match.aiMean = aiMean;
      match.winner = winner;
      await saveMatch(match);

      matchComplete = true;
      matchResult = {
        playerMean,
        aiMean,
        winner
      };
    }

    return res.json({
      roundNumber,
      status: 'completed',
      player: {
        text: round.playerText,
        sadr: round.playerSadr,
        ajuz: round.playerAjuz,
        score: round.playerScore,
        categories: round.playerScoreDetails?.categoryBreakdown || {},
        strength: round.playerJudging?.strength,
        improvementTip: round.playerJudging?.improvementTip
      },
      ai: {
        text: round.aiText,
        sadr: round.aiSadr,
        ajuz: round.aiAjuz,
        score: round.aiScore,
        categories: round.aiScoreDetails?.categoryBreakdown || {},
        isStub: Boolean(round.aiIsStub)
      },
      judgeIsStub: Boolean(round.judgeIsStub),
      roundWinner: round.roundWinner,
      explanation: round.quickJudge?.explanation || '',
      evidence: round.quickJudge?.evidence || [],
      judgeTelemetry: round.quickJudge?.telemetry || null,
      nextRound: roundNumber < 3 ? roundNumber + 1 : null,
      matchComplete,
      matchResult
    });
  } catch (err) {
    if (claimToken && matchId && roundNumber) {
      try {
        await releaseRoundEvaluation(matchId, roundNumber, claimToken);
      } catch (_) {}
    }
    next(err);
  }
});

/**
 * POST /api/battles/:matchId/rounds/:roundNumber/deep-analysis
 * Optional explanatory analysis. It never changes or persists the official result.
 */
router.post('/:matchId/rounds/:roundNumber/deep-analysis', async (req, res, next) => {
  try {
    const match = await getMatch(req.params.matchId);
    if (!match || await isPrivateSnapshot(match.sourceVerse, match.mode)) {
      return res.status(404).json({
        error: { code: 'MATCH_NOT_FOUND', message: 'المباراة غير موجودة', retryable: false }
      });
    }

    const roundNumber = parseInt(req.params.roundNumber, 10);
    const rounds = await getRoundsForMatch(match.id);
    const round = rounds.find(r => r.roundNumber === roundNumber);
    if (!round || round.status !== 'completed') {
      return res.status(409).json({
        error: { code: 'ROUND_NOT_AVAILABLE', message: 'لا يتوفر التحليل لهذه الجولة بعد', retryable: false }
      });
    }

    const playerIsA = round.contestantMapping?.player === 'A';
    const contestantA = playerIsA
      ? { text: round.playerText }
      : { text: round.aiText };
    const contestantB = playerIsA
      ? { text: round.aiText }
      : { text: round.playerText };

    const result = await deepAnalyzeVerses(match.battleContract, match.sourceVerse, contestantA, contestantB);
    if (result.isStub || !result.analysis) {
      return res.status(503).json({
        error: { code: 'AI_UNAVAILABLE', message: 'التحليل التفصيلي غير متاح الآن. يرجى المحاولة مرة أخرى.', retryable: true }
      });
    }

    return res.json({
      roundNumber,
      officialRoundWinner: round.roundWinner,
      analysis: result.analysis,
      telemetry: result.telemetry
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/battles/:matchId — Retrieve match details
 */
router.get('/:matchId', async (req, res, next) => {
  try {
    const match = await getMatch(req.params.matchId);
    // A match built on private poetry is reported as absent; its stored data is kept.
    if (!match || await isPrivateSnapshot(match.sourceVerse, match.mode)) {
      return res.status(404).json({
        error: {
          code: 'MATCH_NOT_FOUND',
          message: 'المباراة غير موجودة',
          retryable: false
        }
      });
    }

    const rounds = await getRoundsForMatch(match.id);

    return res.json({
      match,
      contract: match.battleContract,
      sourceVerseId: match.sourceVerseId,
      rounds: rounds.map(r => ({
        roundNumber: r.roundNumber,
        status: r.status,
        playerText: r.playerText,
        playerScore: r.playerScore,
        aiText: r.aiText,
        aiScore: r.aiScore,
        roundWinner: r.roundWinner,
        createdAt: r.createdAt,
        completedAt: r.completedAt
      }))
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/battles/:matchId/abandon — Abandon match
 */
router.post('/:matchId/abandon', async (req, res, next) => {
  try {
    const match = await getMatch(req.params.matchId);
    // A match built on private poetry is reported as absent; its stored data is kept.
    if (!match || await isPrivateSnapshot(match.sourceVerse, match.mode)) {
      return res.status(404).json({
        error: {
          code: 'MATCH_NOT_FOUND',
          message: 'المباراة غير موجودة',
          retryable: false
        }
      });
    }

    if (match.status !== 'in_progress') {
      return res.status(400).json({
        error: {
          code: 'MATCH_NOT_ACTIVE',
          message: 'لا يمكن مغادرة مباراة غير جارية',
          retryable: false
        }
      });
    }

    match.status = 'abandoned';
    await saveMatch(match);

    return res.json({
      matchId: match.id,
      status: 'abandoned'
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

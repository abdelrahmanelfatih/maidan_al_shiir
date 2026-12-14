const { GoogleGenerativeAI } = require('@google/generative-ai');
const { z } = require('zod');
const { RUBRIC_WEIGHTS, RUBRIC_VERSION } = require('./scorer');

const DEFAULT_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];

async function runWithTimeout(promise, timeoutMs, timeoutMessage = 'AI timeout') {
  let timeoutId;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      })
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
const scoreSchema = z.number().min(0).max(1);
const quickScoresSchema = z.object({
  languageExpression: scoreSchema,
  imageryOriginality: scoreSchema,
  coherenceMeaning: scoreSchema,
  rhythmMetre: scoreSchema,
  rhymeStructure: scoreSchema,
  emotionalImpact: scoreSchema
});
const quickVerseSchema = z.object({
  contestant: z.enum(['A', 'B']),
  scores: quickScoresSchema,
  metreConfidence: z.enum(['high', 'medium', 'low', 'unavailable']).optional()
});
const evidenceSchema = z.object({
  contestant: z.enum(['A', 'B']),
  text: z.string().trim().min(3).max(220)
});
const judgeResponseSchema = z.object({
  rubricVersion: z.literal(RUBRIC_VERSION).optional(),
  verses: z.array(quickVerseSchema).length(2),
  explanation: z.string().trim().min(20).max(700),
  evidence: z.array(evidenceSchema).min(1).max(3)
}).superRefine((value, context) => {
  if (new Set(value.verses.map(verse => verse.contestant)).size !== 2) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected one A verse and one B verse' });
  }
});

function getModelCandidates() {
  if (process.env.GEMINI_MODELS) {
    return process.env.GEMINI_MODELS.split(',').map(model => model.trim()).filter(Boolean);
  }
  return [process.env.GEMINI_MODEL || DEFAULT_MODELS[0], ...DEFAULT_MODELS.slice(1)];
}

function validateJudgeResponse(value) {
  return judgeResponseSchema.safeParse(value);
}

function normalizeArabicEvidence(text) {
  if (typeof text !== 'string') return '';
  return text.normalize('NFC')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ـ/g, '')
    .replace(/[^\u0600-\u06FF0-9A-Za-z]+/g, ' ')
    .trim();
}

function validateEvidenceForContestants(value, contestantA, contestantB) {
  const validation = validateJudgeResponse(value);
  if (!validation.success) return validation;

  const poemFor = {
    A: normalizeArabicEvidence(contestantA?.text),
    B: normalizeArabicEvidence(contestantB?.text)
  };
  for (const evidence of validation.data.evidence) {
    const normalizedEvidence = normalizeArabicEvidence(evidence.text);
    if (!normalizedEvidence || !poemFor[evidence.contestant].includes(normalizedEvidence)) {
      return {
        success: false,
        error: { issues: [{ message: `Evidence is not present in contestant ${evidence.contestant}` }] }
      };
    }
  }
  return validation;
}

function buildJudgePrompt(contract, sourceVerse, contestantA, contestantB) {
  const rubricText = Object.entries(RUBRIC_WEIGHTS)
    .map(([name, weight]) => `${name} ${weight}`)
    .join('؛ ');
  return `قيّم بيتي شعر عربي للمقارنة فقط.
المعايير الستة ووزنها ثابت:
${rubricText}.
قيّم كل بيت بالمجموعات نفسها، ولا تجمع للنتيجة من طول البيت أو غرابة المفردات أو التعقيد.
إذا لم يكن الوزن مؤكدًا: اجعل metreConfidence low أو unavailable ولا تدّعِ تقنية عروضية غير مؤكدة.
كن موجزًا واستعمل أدلة حرفية من البيت.

بيت التحدي: "${sourceVerse?.text || ''}"
${contract?.requiredBahr ? `البحر المطلوب: ${contract.requiredBahr}` : 'البحر: غير مؤكد'}
A: "${contestantA?.text || ''}"
B: "${contestantB?.text || ''}"

أخرج JSON فقط بهذا الشكل، بلا Markdown وبلا حقول أخرى:
{"rubricVersion":"${RUBRIC_VERSION}","verses":[{"contestant":"A","scores":{"languageExpression":0.0,"imageryOriginality":0.0,"coherenceMeaning":0.0,"rhythmMetre":0.0,"rhymeStructure":0.0,"emotionalImpact":0.0},"metreConfidence":"high"},{"contestant":"B","scores":{"languageExpression":0.0,"imageryOriginality":0.0,"coherenceMeaning":0.0,"rhythmMetre":0.0,"rhymeStructure":0.0,"emotionalImpact":0.0},"metreConfidence":"high"}],"explanation":"شرح عربي موجز لاتّساق التقييم.","evidence":[{"contestant":"A","text":"عبارة حرفية من بيت A"},{"contestant":"B","text":"عبارة حرفية من بيت B"}]}`;
}

function getStubJudgeResult(contract) {
  return {
    rubricVersion: contract?.rubricVersion || RUBRIC_VERSION,
    isStub: true,
    verses: [],
    explanation: '',
    evidence: []
  };
}

/**
 * AI Literary Judge (Stage C).
 * Uses Gemini if GEMINI_API_KEY is configured, otherwise falls back to stub.
 * Adapts strictness and feedback to chosen difficulty level.
 * @param {Object} contract
 * @param {Object} sourceVerse
 * @param {Object} contestantA - Anonymized first contestant (Player)
 * @param {Object} contestantB - Anonymized second contestant (AI Opponent)
 * @param {Object} [roundContext={}]
 * @returns {Promise<Object>}
 */
async function judgeVerses(contract, sourceVerse, contestantA, contestantB, roundContext = {}, dependencies = {}) {
  const apiKey = (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here')
    ? process.env.GEMINI_API_KEY
    : null;

  if (!apiKey) {
    return { ...getStubJudgeResult(contract), telemetry: { success: false, model: null, aiRequestDurationMs: 0, parseValidationDurationMs: 0, totalDurationMs: 0, error: 'missing_api_key' } };
  }

  const modelName = dependencies.modelName || getModelCandidates()[0];
  if (!modelName) {
    return { ...getStubJudgeResult(contract), telemetry: { success: false, model: null, aiRequestDurationMs: 0, parseValidationDurationMs: 0, totalDurationMs: 0, error: 'missing_model' } };
  }
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;
  const genAI = dependencies.genAI || new GoogleGenerativeAI(apiKey);

  const prompt = buildJudgePrompt(contract, sourceVerse, contestantA, contestantB);
  const startedAt = Date.now();
  let aiRequestDurationMs = 0;

  let timeoutId;
  try {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: { responseMimeType: 'application/json' }
    });
    const requestStartedAt = Date.now();
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error('AI judge timeout')), timeoutMs);
    });
    const result = await Promise.race([model.generateContent(prompt), timeoutPromise]);
    aiRequestDurationMs = Date.now() - requestStartedAt;
    const text = result.response.text();
    const parseStartedAt = Date.now();
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(cleaned);
    const validation = validateEvidenceForContestants(parsed, contestantA, contestantB);
    const parseValidationDurationMs = Date.now() - parseStartedAt;

    if (validation.success) {
      const telemetry = {
        success: true,
        model: modelName,
        aiRequestDurationMs,
        parseValidationDurationMs,
        totalDurationMs: Date.now() - startedAt
      };
      console.log(`[ai-judge] telemetry ${JSON.stringify(telemetry)}`);
      return {
        rubricVersion: validation.data.rubricVersion || RUBRIC_VERSION,
        isStub: false,
        verses: validation.data.verses,
        explanation: validation.data.explanation,
        evidence: validation.data.evidence,
        telemetry
      };
    }
    throw new Error(`Invalid judge response: ${validation.error.issues.map(issue => issue.message).join('; ')}`);
  } catch (err) {
    console.warn(`[ai-judge] ${modelName} failed:`, err.message);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const telemetry = {
    success: false,
    model: modelName,
    aiRequestDurationMs,
    parseValidationDurationMs: 0,
    totalDurationMs: Date.now() - startedAt,
    error: 'service_unavailable'
  };
  console.warn(`[ai-judge] telemetry ${JSON.stringify(telemetry)}`);
  return { ...getStubJudgeResult(contract), telemetry };
}

const deepAnalysisSchema = z.object({
  verses: z.array(z.object({
    contestant: z.enum(['A', 'B']),
    languageExpression: z.string().trim().min(10).max(500),
    imageryOriginality: z.string().trim().min(10).max(500),
    coherenceInterpretation: z.string().trim().min(10).max(500),
    rhythmMetre: z.string().trim().min(10).max(500),
    rhymeStructure: z.string().trim().min(10).max(500),
    emotionalImpact: z.string().trim().min(10).max(500),
    strengths: z.array(z.string().trim().min(3).max(220)).min(1).max(4),
    weaknesses: z.array(z.string().trim().min(3).max(220)).min(1).max(4)
  })).length(2)
}).superRefine((value, context) => {
  if (new Set(value.verses.map(verse => verse.contestant)).size !== 2) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected one A and one B analysis' });
  }
});

async function deepAnalyzeVerses(contract, sourceVerse, contestantA, contestantB) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return { isStub: true, analysis: null, telemetry: { success: false, model: null } };
  }

  const prompt = `حلّل بالتفصيل بيتين عربيين مجهولين الهوية دون تغيير أي نتيجة تحكيم رسمية.
التزم بالحقول: اللغة والتعبير، الصور والأصالة، التماسك والتفسير، الوزن، القافية والبناء، الأثر العاطفي والفني، نقاط القوة، ونقاط التحسين.
إذا تعذر تحقق الوزن فلا تخترع، واذكر عدم اليقين.
التحدي: "${sourceVerse?.text || ''}"
A: "${contestantA?.text || ''}"
B: "${contestantB?.text || ''}"
أخرج JSON فقط، بلا Markdown وبلا حقول أخرى.
{
"verses":[
{"contestant":"A","languageExpression":"...","imageryOriginality":"...","coherenceInterpretation":"...","rhythmMetre":"...","rhymeStructure":"...","emotionalImpact":"...","strengths":["..."],"weaknesses":["..."]},
{"contestant":"B","languageExpression":"...","imageryOriginality":"...","coherenceInterpretation":"...","rhythmMetre":"...","rhymeStructure":"...","emotionalImpact":"...","strengths":["..."],"weaknesses":["..."]}
]}`;

  const modelCandidates = getModelCandidates();
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;
  const maxRetries = parseInt(process.env.AI_MAX_RETRIES, 10) || 2;
  const genAI = new GoogleGenerativeAI(apiKey);
  const startedAt = Date.now();

  for (const modelName of modelCandidates) {
    const model = genAI.getGenerativeModel({ model: modelName, generationConfig: { responseMimeType: 'application/json' } });
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const requestStartedAt = Date.now();
      let timeoutId;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('AI deep analysis timeout')), timeoutMs);
        });
        const result = await Promise.race([model.generateContent(prompt), timeoutPromise]);
        const text = result.response.text();
        const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
        const parseStartedAt = Date.now();
        const validation = deepAnalysisSchema.safeParse(JSON.parse(cleaned));
        const telemetry = {
          success: validation.success,
          model: modelName,
          aiRequestDurationMs: Date.now() - requestStartedAt,
          parseValidationDurationMs: Date.now() - parseStartedAt,
          totalDurationMs: Date.now() - startedAt
        };
        if (validation.success) {
          console.log(`[ai-deep] telemetry ${JSON.stringify(telemetry)}`);
          return { isStub: false, analysis: validation.data, telemetry };
        }
      } catch (err) {
        console.warn(`[ai-deep] ${modelName} Attempt ${attempt} failed:`, err.message);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }
  }

  const telemetry = { success: false, model: modelCandidates[0] || null, totalDurationMs: Date.now() - startedAt };
  console.warn(`[ai-deep] telemetry ${JSON.stringify(telemetry)}`);
  return { isStub: true, analysis: null, telemetry };
}

module.exports = {
  judgeVerses,
  quickJudgeVerses: judgeVerses,
  deepAnalyzeVerses,
  runWithTimeout,
  validateDeepAnalysisResponse: value => deepAnalysisSchema.safeParse(value),
  normalizeArabicEvidence,
  validateEvidenceForContestants,
  buildJudgePrompt,
  validateJudgeResponse,
  getModelCandidates
};

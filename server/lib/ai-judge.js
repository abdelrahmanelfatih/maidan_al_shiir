const { GoogleGenerativeAI } = require('@google/generative-ai');
const { z } = require('zod');
const { RUBRIC_VERSION } = require('./scorer');

const DEFAULT_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
const scoredCategorySchema = z.object({
  rating: z.number(),
  status: z.string().optional(),
  confidence: z.string().optional(),
  reason: z.string().optional()
});
const judgeVerseSchema = z.object({
  contestant: z.enum(['A', 'B']),
  categories: z.object({
    poeticQuality: scoredCategorySchema,
    relevance: scoredCategorySchema,
    originality: scoredCategorySchema,
    wit: scoredCategorySchema
  }).passthrough(),
  strength: z.string().optional(),
  improvementTip: z.string().optional()
});
const judgeResponseSchema = z.object({
  rubricVersion: z.string().optional(),
  verses: z.array(judgeVerseSchema).length(2),
  comparisonSummary: z.string().optional()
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

function buildJudgePrompt(contract, sourceVerse, contestantA, contestantB) {
  return `أنت ناقد ومحكّم أدبي خبير في الشعر العربي وموازين الخليل والبلاغة وحسن السبك.
تقوم بتحكيم جولة في مساجلة "ميدان الشعر" بين متسابقين مجهولين (المتسابق A والمتسابق B).
تحكيمك موضوعي ومتسق بين جميع الجولات.

معايير التقييم الأربعة التي تتولاها:
1. poeticQuality: جمال الشعر والصورة وحسن التعبير
2. relevance: الرد والمحاذاة المعنوية وسياق النزال
3. originality: الأصالة والابتكار وتجنب الابتذال
4. wit: الحيلة الشعرية والذكاء والمفارقة
لا تقيّم الوزن أو القافية؛ سيُستخدم تحليل مستقل لهما، ولذلك يجب أن تكون فئتا meter وrhyme بحالة not_scored.

معطيات النزال:
- بيت التحدي الأصلي: "${sourceVerse?.text || ''}"
${contract?.requiredBahr ? `- البحر المفترض: ${contract.requiredBahr}` : ''}
${contract?.rhymePolicy ? `- القافية: ${contract.rhymePolicy}` : ''}

بيت المتسابق A:
"${contestantA?.text}"

بيت المتسابق B:
"${contestantB?.text}"

المطلوب:
أخرج النتيجة بصيغة JSON فقط بهذا الشكل الدقيق دون أي نصوص إضافية:
{
  "rubricVersion": "${contract?.rubricVersion || RUBRIC_VERSION}",
  "verses": [
    {
      "contestant": "A",
      "categories": {
        "meter": {"rating": 0, "status": "not_scored", "confidence": "unavailable", "reason": "يحلله النظام المستقل"},
        "rhyme": {"rating": 0, "status": "not_scored", "confidence": "unavailable", "reason": "يحلله النظام المستقل"},
        "poeticQuality": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "relevance": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "originality": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "wit": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"}
      },
      "strength": "نقطة قوة محددة للمتسابق A",
      "improvementTip": "نصيحة عملية قابلة للتطبيق للمتسابق A"
    },
    {
      "contestant": "B",
      "categories": {
        "meter": {"rating": 0, "status": "not_scored", "confidence": "unavailable", "reason": "يحلله النظام المستقل"},
        "rhyme": {"rating": 0, "status": "not_scored", "confidence": "unavailable", "reason": "يحلله النظام المستقل"},
        "poeticQuality": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "relevance": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "originality": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "wit": {"rating": <number from 0.0 to 1.0>, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"}
      },
      "strength": "نقطة قوة محددة للمتسابق B",
      "improvementTip": "نصيحة عملية للمتسابق B"
    }
  ],
  "comparisonSummary": "خلاصة نقدية موجزة وممتعة تقارن بين البيتين وروح المساجلة"
}`;
}

function generateStubCategories() {
  const cats = ['meter', 'rhyme', 'poeticQuality', 'relevance', 'originality', 'wit'];
  const result = {};
  for (const cat of cats) {
    result[cat] = {
      rating: 0,
      status: 'not_scored',
      confidence: 'low',
      reason: 'لا يتوفر محكّم آلي حاليًا'
    };
  }
  return result;
}

function getStubJudgeResult(contract) {
  return {
    rubricVersion: contract?.rubricVersion || RUBRIC_VERSION,
    isStub: true,
    verses: [
      {
        contestant: 'A',
        categories: generateStubCategories(),
        strength: '',
        improvementTip: ''
      },
      {
        contestant: 'B',
        categories: generateStubCategories(),
        strength: '',
        improvementTip: ''
      }
    ],
    comparisonSummary: 'لا يتوفر محكّم آلي حاليًا'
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
async function judgeVerses(contract, sourceVerse, contestantA, contestantB, roundContext = {}) {
  const apiKey = (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here')
    ? process.env.GEMINI_API_KEY
    : null;

  if (!apiKey) {
    return getStubJudgeResult(contract);
  }

  const modelCandidates = getModelCandidates();
  const maxRetries = parseInt(process.env.AI_MAX_RETRIES, 10) || 2;
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;
  const genAI = new GoogleGenerativeAI(apiKey);

  const prompt = buildJudgePrompt(contract, sourceVerse, contestantA, contestantB);

  for (const modelName of modelCandidates) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: 'application/json'
        }
      });

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('AI judge timeout')), timeoutMs)
          );
          const apiPromise = model.generateContent(prompt);
          const result = await Promise.race([apiPromise, timeoutPromise]);
          const text = result.response.text();
          const parsed = JSON.parse(text);
          const validation = validateJudgeResponse(parsed);

          if (validation.success) {
            console.log(`[ai-judge] Model ${modelName} succeeded`);
            return {
              rubricVersion: validation.data.rubricVersion || RUBRIC_VERSION,
              isStub: false,
              verses: validation.data.verses,
              comparisonSummary: validation.data.comparisonSummary || ''
            };
          }
          throw new Error(`Invalid judge response: ${validation.error.issues.map(issue => issue.message).join('; ')}`);
        } catch (err) {
          console.warn(`[ai-judge] ${modelName} Attempt ${attempt} failed:`, err.message);
        }
      }
    } catch (modelErr) {
      console.warn(`[ai-judge] Model ${modelName} init failed:`, modelErr.message);
    }
  }

  console.warn('[ai-judge] Falling back to stub judge response.');
  return getStubJudgeResult(contract);
}

module.exports = {
  judgeVerses,
  buildJudgePrompt,
  validateJudgeResponse,
  getModelCandidates
};

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { RUBRIC_VERSION } = require('./scorer');

function randomRating(min, max) {
  const val = min + Math.random() * (max - min);
  return Number(val.toFixed(2));
}

function generateStubCategories(min, max) {
  const cats = ['meter', 'rhyme', 'poeticQuality', 'relevance', 'originality', 'wit'];
  const result = {};
  for (const cat of cats) {
    result[cat] = {
      rating: randomRating(min, max),
      status: 'scored',
      confidence: 'low',
      reason: 'تقييم أولي تجريبي'
    };
  }
  return result;
}

function getStubJudgeResult(contract, difficulty = 'beginner') {
  let playerMin = 0.72;
  let playerMax = 0.84;
  let aiMin = 0.65;
  let aiMax = 0.75;

  if (difficulty === 'intermediate') {
    playerMin = 0.68;
    playerMax = 0.80;
    aiMin = 0.70;
    aiMax = 0.80;
  } else if (difficulty === 'advanced') {
    playerMin = 0.60;
    playerMax = 0.75;
    aiMin = 0.75;
    aiMax = 0.88;
  }

  return {
    rubricVersion: contract?.rubricVersion || RUBRIC_VERSION,
    isStub: true,
    verses: [
      {
        contestant: 'A',
        categories: generateStubCategories(playerMin, playerMax),
        strength: difficulty === 'beginner' 
          ? 'محاولة شعرية جميلة وروح طيبة في نسج المعنى'
          : 'يظهر الاهتمام بالتعبير الشعري وحسن السبك',
        improvementTip: difficulty === 'beginner'
          ? 'استمر في القراءة ونظم الأبيات لتستقيم الأوزان بلطافة'
          : 'ركّز على قوة الصورة الشعرية وتناسق المعنى'
      },
      {
        contestant: 'B',
        categories: generateStubCategories(aiMin, aiMax),
        strength: 'جزالة اللفظ والمحاذاة المعنوية',
        improvementTip: 'تنويع البلاغة والاستعارة في الرد'
      }
    ],
    comparisonSummary: 'تقييم تجريبي احتياطي — يتكيف مع مستوى الصعوبة المختار'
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
  const difficulty = roundContext?.difficulty || contract?.difficulty || 'beginner';
  const apiKey = (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here')
    ? process.env.GEMINI_API_KEY
    : null;

  if (!apiKey) {
    return getStubJudgeResult(contract, difficulty);
  }

  const modelCandidates = [
    process.env.GEMINI_MODEL || 'gemini-3.5-flash',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest'
  ];
  const maxRetries = parseInt(process.env.AI_MAX_RETRIES, 10) || 2;
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;
  const genAI = new GoogleGenerativeAI(apiKey);

  let difficultyGuidelines = '';
  if (difficulty === 'beginner') {
    difficultyGuidelines = `
- مستوى التحدي الحالي: مبتدئ (Beginner).
- إرشادات خاصة للمحكّم:
  * المتسابق A هاوٍ أو مبتدئ يتعلم الشعر العربي، فكن مشجعًا ولطيفًا معه في التقييم.
  * إذا كان بيته يحمل معنى شاعريًا أو وزنًا تقريبيًا أو قافية قريبة، امنحه تقييمًا عادلاً ومشجعًا (في حدود 0.70 إلى 0.88) ولا تبخسه حقه.
  * اجعل نصيحة التحسين (improvementTip) بسيطة، عملية، ومحفزة تنمي مهارته دون تعقيد عروضي.
  * المتسابق B شاعر اصطناعي بنمط مبسط مناسب للمبتدئين.`;
  } else if (difficulty === 'intermediate') {
    difficultyGuidelines = `
- مستوى التحدي الحالي: متوسط (Intermediate).
- إرشادات خاصة للمحكّم:
  * قيّم كلا البيتين بنقد أدبي متوازن وموضوعي.
  * انظر في سلامة البحر واستقامة القافية وحسن توظيف البلاغة، مع تقديم نصائح بناءة قابلة للتطبيق.`;
  } else {
    difficultyGuidelines = `
- مستوى التحدي الحالي: متقدم (Advanced / Master).
- إرشادات خاصة للمحكّم:
  * أنت ناقد فاحص كبار أئمة النقد العربي الكلاسيكي (كالآمدي والجرجاني).
  * حاسب بدقة على دقائق العروض (الزحافات والعلل)، وعيوب القوافي (الإيطاء والتضمين)، وعمق الصورة والابتكار وسرعة البديهة.
  * لا تمنح تقييمًا عاليًا إلا للسبك المتين والبيان الساحر.`;
  }

  const prompt = `أنت ناقد ومحكّم أدبي خبير في الشعر العربي وموازين الخليل والبلاغة وحسن السبك.
تقوم بتحكيم جولة في مساجلة "ميدان الشعر" بين متسابقين مجهولين (المتسابق A والمتسابق B).
تحكيمك موضوعي ومتلائم مع مستوى الصعوبة المطلوب.

${difficultyGuidelines}

معايير التقييم الستة لكل متسابق (الدرجة من 0.0 إلى 1.0):
1. meter: الوزن العروضي واستقامة التفاعيل
2. rhyme: القافية والروي وحركة الحرف الأخير
3. poeticQuality: جمال الشعر والصورة وحسن التعبير
4. relevance: الرد والمحاذاة المعنوية وسياق النزال
5. originality: الأصالة والابتكار وتجنب الابتذال
6. wit: الحيلة الشعرية والذكاء والمفارقة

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
        "meter": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "rhyme": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "poeticQuality": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "relevance": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "originality": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "wit": {"rating": 0.8, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"}
      },
      "strength": "نقطة قوة محددة للمتسابق A تناسب مستواه",
      "improvementTip": "نصيحة عملية قابلة للتطبيق للمتسابق A"
    },
    {
      "contestant": "B",
      "categories": {
        "meter": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "rhyme": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "poeticQuality": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "relevance": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "originality": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"},
        "wit": {"rating": 0.75, "status": "scored", "confidence": "medium", "reason": "سبب موجز ودقيق"}
      },
      "strength": "نقطة قوة محددة للمتسابق B",
      "improvementTip": "نصيحة عملية للمتسابق B"
    }
  ],
  "comparisonSummary": "خلاصة نقدية موجزة وممتعة تقارن بين البيتين وروح المساجلة"
}`;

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

          if (Array.isArray(parsed.verses) && parsed.verses.length >= 2) {
            return {
              rubricVersion: parsed.rubricVersion || RUBRIC_VERSION,
              isStub: false,
              verses: parsed.verses,
              comparisonSummary: parsed.comparisonSummary || ''
            };
          }
        } catch (err) {
          console.warn(`[ai-judge] ${modelName} Attempt ${attempt} failed:`, err.message);
        }
      }
    } catch (modelErr) {
      console.warn(`[ai-judge] Model ${modelName} init failed:`, modelErr.message);
    }
  }

  console.warn('[ai-judge] Falling back to stub judge response.');
  return getStubJudgeResult(contract, difficulty);
}

module.exports = {
  judgeVerses
};

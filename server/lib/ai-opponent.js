const { GoogleGenerativeAI } = require('@google/generative-ai');

const DEFAULT_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];

function getModelCandidates() {
  if (process.env.GEMINI_MODELS) {
    return process.env.GEMINI_MODELS.split(',').map(model => model.trim()).filter(Boolean);
  }
  return [process.env.GEMINI_MODEL || DEFAULT_MODELS[0], ...DEFAULT_MODELS.slice(1)];
}

const STUB_VERSES = {
  beginner: [
    {
      sadr: 'ولستُ أرى السعادةَ جمعَ مالٍ',
      ajuz: 'ولكنَّ التقيَّ هو السعيدُ'
    },
    {
      sadr: 'بقدرِ الكدِّ تُكتسبُ المعالي',
      ajuz: 'ومَن طلبَ العُلا سَهِرَ الليالي'
    }
  ],
  intermediate: [
    {
      sadr: 'إذا غامَرْتَ في شَرَفٍ مَرُومِ',
      ajuz: 'فَلا تَقنَعْ بما دونَ النّجومِ'
    },
    {
      sadr: 'ما كلُّ ما يَتَمَنّى المَرءُ يُدرِكُهُ',
      ajuz: 'تَجري الرِّياحُ بما لا تَشتَهي السُّفُنُ'
    }
  ],
  advanced: [
    {
      sadr: 'وإذا كانتِ النفوسُ كبارًا',
      ajuz: 'تَعِبَتْ في مرادِها الأجسامُ'
    },
    {
      sadr: 'بَصُرْتُ بالرَّاحَةِ الكُبْرَى فَلَمْ أَرَهَا',
      ajuz: 'تُنَالُ إِلا عَلَى جِسْرٍ مِنَ التَّعَبِ'
    }
  ]
};

function getStubVerse(difficulty = 'beginner') {
  const list = STUB_VERSES[difficulty] || STUB_VERSES.beginner;
  const choice = list[Math.floor(Math.random() * list.length)];
  return {
    sadr: choice.sadr,
    ajuz: choice.ajuz,
    text: `${choice.sadr} / ${choice.ajuz}`,
    isStub: true,
    generationMeta: {
      model: 'stub-v1',
      difficulty,
      note: 'Fallback stub used'
    }
  };
}

/**
 * Generates an opponent verse using Gemini, tailored to the chosen difficulty level.
 * @param {Object} contract
 * @param {Object} sourceVerse
 * @param {Array} roundHistory
 * @param {Object} playerVerse
 * @param {'beginner'|'intermediate'|'advanced'} [difficulty='beginner']
 * @param {Object} [formalRequirements={}] - Required bahr and rhyme.
 * @returns {Promise<Object>}
 */
async function generateOpponentVerse(
  contract,
  sourceVerse,
  roundHistory,
  playerVerse,
  difficulty = 'beginner',
  formalRequirements = {}
) {
  const apiKey = (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here')
    ? process.env.GEMINI_API_KEY
    : null;

  if (!apiKey) {
    return getStubVerse(difficulty);
  }

  const modelCandidates = getModelCandidates();

  const maxRetries = parseInt(process.env.AI_MAX_RETRIES, 10) || 2;
  const timeoutMs = parseInt(process.env.AI_TIMEOUT_MS, 10) || 30000;
  const genAI = new GoogleGenerativeAI(apiKey);

  let difficultyDirective = '';
  if (difficulty === 'beginner') {
    difficultyDirective = `
- مستوى الصعوبة: مبتدئ (Beginner)
- تعليمات الخصم: أنت تواجه مبتدئًا يتعلم الشعر العربي.
  * انظم بيتًا بسيطًا ورقيقًا بألفاظ سهلة ميسرة ومعنى لطيف مباشر.
  * لا تستخدم ألفاظًا غريبة أو تراكيب معقدة أو تعجيزية.
  * اجعل الرد هادئًا وتشجيعيًا.`;
  } else if (difficulty === 'intermediate') {
    difficultyDirective = `
- مستوى الصعوبة: متوسط (Intermediate)
- تعليمات الخصم: أنت تواجه شاعرًا متوسط القدرة.
  * انظم بيتًا فصيحًا ومتقنًا يلتزم بالبحر والقافية.
  * استخدم صورًا شعرية واضحة وردًا متناسقًا وممتعًا.`;
  } else {
    difficultyDirective = `
- مستوى الصعوبة: متقدم (Advanced / Master)
- تعليمات الخصم: أنت شاعر فحل مفلق كالمتنبي أو المعري.
  * انظم بيتًا في غاية الجزالة والفخامة وحسن السبك وقوة المحاجة.
  * استخدم حيلة شعرية ذكية وبراعة بيانية متقدمة وإحكامًا عروضيًا صارمًا.`;
  }

  const prompt = `أنت شاعر في مساجلة ومناظرة شعرية في ميدان الشعر العربي.
عليك نظم بيت شعري واحد فقط (صدر وعجز) يرد على بيت المتسابق بإبداع وتناسق مع مستوى الصعوبة.

${difficultyDirective}

شروط النزال العامة:
- موضوع التحدي الأصلي: ${sourceVerse?.text || 'شعر الحكمة والفخر'}
${formalRequirements.requiredBahr || contract?.requiredBahr ? `- البحر المطلوب: ${formalRequirements.requiredBahr || contract.requiredBahr}` : ''}
${formalRequirements.requiredRhyme ? `- القافية والروي المطلوبان: ${formalRequirements.requiredRhyme}` : ''}

بيت المتسابق الحالي:
"${playerVerse?.text || playerVerse?.sadr + ' ' + playerVerse?.ajuz}"

المطلوب:
أجب بصيغة JSON فقط:
{
  "sadr": "صدر البيت مضبوطًا بالشكل",
  "ajuz": "عجز البيت مضبوطًا بالشكل",
  "intent": "شرح موجز للمعنى والرد"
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
            setTimeout(() => reject(new Error('AI generation timeout')), timeoutMs)
          );
          const apiPromise = model.generateContent(prompt);
          const result = await Promise.race([apiPromise, timeoutPromise]);
          const text = result.response.text();
          const parsed = JSON.parse(text);

          if (parsed.sadr && parsed.ajuz) {
            console.log(`[ai-opponent] Model ${modelName} succeeded`);
            return {
              sadr: parsed.sadr.trim(),
              ajuz: parsed.ajuz.trim(),
              text: `${parsed.sadr.trim()} / ${parsed.ajuz.trim()}`,
              isStub: false,
              generationMeta: {
                model: modelName,
                difficulty,
                attempt,
                intent: parsed.intent || null
              }
            };
          }
        } catch (innerErr) {
          console.warn(`[ai-opponent] ${modelName} attempt ${attempt} failed:`, innerErr.message);
        }
      }
    } catch (outerErr) {
      console.warn(`[ai-opponent] ${modelName} initialization failed:`, outerErr.message);
    }
  }

  console.warn('[ai-opponent] All models exhausted, falling back to stub verse for difficulty:', difficulty);
  return getStubVerse(difficulty);
}

module.exports = {
  generateOpponentVerse,
  getModelCandidates
};

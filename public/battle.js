/**
 * ميدان الشعر — Battle Mode Frontend Controller
 */

// State
let matchState = {
  matchId: null,
  mode: 'casual',
  currentRound: 1,
  roundCount: 3,
  contract: null,
  sourceVerse: null,
  previousOpponentVerse: null,
  roundsHistory: [],
  isDemoFallback: false
};

const DEMO_CHALLENGES = [
  {
    id: 'demo-1',
    poet: 'أبو الطيب المتنبي (نموذج تحدٍّ توضيحي)',
    poemTitle: 'على قدر أهل العزم',
    sadr: 'على قدرِ أهلِ العزمِ تأتي العزائمُ',
    ajuz: 'وتأتي على قدرِ الكرامِ المكارمُ',
    bahr: 'بحر الطويل (تقديري)',
    rhyme: 'مُ'
  },
  {
    id: 'demo-2',
    poet: 'أبو تمام (نموذج تحدٍّ توضيحي)',
    poemTitle: 'فتح عمورية',
    sadr: 'السيفُ أصدقُ أنباءً من الكتبِ',
    ajuz: 'في حدِّهِ الحدُّ بين الجدِّ واللعبِ',
    bahr: 'بحر البسيط (تقديري)',
    rhyme: 'بِ'
  }
];

const DEMO_SAMPLE_PLAYER_VERSES = [
  {
    sadr: 'إذا طمحَ الفتى نحوَ المعالي',
    ajuz: 'تذلَّلَ دونَ همَّتِهِ الصِّعابُ'
  },
  {
    sadr: 'نرومُ المجدَ في شرفِ القوافي',
    ajuz: 'ونحفظُ عهدَ من سكنوا الأماني'
  },
  {
    sadr: 'وما نيلُ المطالبِ بالتمنّي',
    ajuz: 'ولكن تُؤخذُ الدنيا غلابا'
  }
];

const DEMO_AI_REPLIES = [
  {
    sadr: 'تسامى في ميادينِ المعاني',
    ajuz: 'فأشرقَ في سماءِ الشعرِ نورُ'
  },
  {
    sadr: 'إذا صدقَ البيانُ صفا قريضٌ',
    ajuz: 'وأورقَ في رياضِ الحرفِ زهرُ'
  },
  {
    sadr: 'لنا في كلِّ قافيةٍ مقامٌ',
    ajuz: 'يُباري النجمَ عزًّا وافتخارا'
  }
];

function setDemoBanner(visible, message) {
  const banner = document.getElementById('demo-mode-banner');
  const textEl = document.getElementById('demo-mode-banner-text');
  if (!banner) return;
  banner.hidden = !visible;
  if (visible && message && textEl) {
    textEl.textContent = message;
  }
}

function buildDemoRoundResult(roundNum, sadr, ajuz) {
  const aiReply = DEMO_AI_REPLIES[(roundNum - 1) % DEMO_AI_REPLIES.length];
  const wordCount = `${sadr} ${ajuz}`.trim().split(/\s+/).filter(Boolean).length;
  const playerBase = Math.min(88, Math.max(72, 68 + wordCount * 2));
  const aiBase = 78;

  const makeCats = (base) => ({
    languageExpression: { weight: 25, points: Math.round((base / 100) * 25) },
    imageryOriginality: { weight: 20, points: Math.round((base / 100) * 20) },
    coherenceMeaning: { weight: 20, points: Math.round((base / 100) * 20) },
    rhythmMetre: { weight: 15, points: Math.round((base / 100) * 15) },
    rhymeStructure: { weight: 10, points: Math.round((base / 100) * 10) },
    emotionalImpact: { weight: 10, points: Math.round((base / 100) * 10) }
  });

  const playerCats = makeCats(playerBase);
  const aiCats = makeCats(aiBase);
  const playerScore = Object.values(playerCats).reduce((s, c) => s + c.points, 0);
  const aiScore = Object.values(aiCats).reduce((s, c) => s + c.points, 0);
  const roundWinner = Math.abs(playerScore - aiScore) <= 2 ? 'draw' : (playerScore > aiScore ? 'player' : 'ai');

  const isComplete = roundNum >= 3;
  const allRounds = [...matchState.roundsHistory, { player: { score: playerScore }, ai: { score: aiScore } }];
  const playerMean = Number((allRounds.reduce((s, r) => s + r.player.score, 0) / allRounds.length).toFixed(1));
  const aiMean = Number((allRounds.reduce((s, r) => s + r.ai.score, 0) / allRounds.length).toFixed(1));

  return {
    roundNumber: roundNum,
    status: 'completed',
    isDemoFallback: true,
    player: {
      text: `${sadr} / ${ajuz}`,
      sadr,
      ajuz,
      score: playerScore,
      categories: playerCats,
      strength: 'وضوح المعنى وترابط الشطرين (تقييم محاكاة توضيحي)',
      improvementTip: 'هذه نتيجة محاكاة توضيحية وليست تقييمًا عروضيًا أو ذكاءً اصطناعيًا حيًا.'
    },
    ai: {
      text: `${aiReply.sadr} / ${aiReply.ajuz}`,
      sadr: aiReply.sadr,
      ajuz: aiReply.ajuz,
      score: aiScore,
      categories: aiCats,
      isStub: true
    },
    judgeIsStub: true,
    roundWinner,
    explanation: 'نتائج محاكاة تجريبية (Demo Fallback): تعذر الاتصال بخدمة التحكيم الآلي الحية، لذا عُرضت درجات توضيحية لإظهار مسار المساجلة والميزان السداسي.',
    evidence: [
      { contestant: 'A', text: `${sadr} / ${ajuz}`.slice(0, 120) },
      { contestant: 'B', text: `${aiReply.sadr} / ${aiReply.ajuz}`.slice(0, 120) }
    ],
    nextRound: roundNum < 3 ? roundNum + 1 : null,
    matchComplete: isComplete,
    matchResult: isComplete ? {
      playerMean,
      aiMean,
      winner: Math.abs(playerMean - aiMean) <= 1 ? 'draw' : (playerMean > aiMean ? 'player' : 'ai')
    } : null
  };
}

const CATEGORY_NAMES = {
  languageExpression: 'اللغة والتعبير',
  imageryOriginality: 'الصور والأصالة',
  coherenceMeaning: 'التماسك والمعنى',
  rhythmMetre: 'الوزن والإيقاع',
  rhymeStructure: 'القافية والبناء',
  emotionalImpact: 'الأثر الفني والعاطفي'
};

const ROUND_TITLES = {
  1: 'الجولة 1 من 3 — الافتتاح',
  2: 'الجولة 2 من 3 — الردّ',
  3: 'الجولة 3 من 3 — الفصل'
};

// DOM Elements
const screens = {
  setup: document.getElementById('screen-setup'),
  loading: document.getElementById('screen-loading'),
  round: document.getElementById('screen-round'),
  verdict: document.getElementById('screen-verdict'),
  final: document.getElementById('screen-final')
};

function switchScreen(screenKey) {
  Object.values(screens).forEach(el => el.classList.remove('active'));
  if (screens[screenKey]) {
    screens[screenKey].classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function showLoading(msg) {
  document.getElementById('loading-msg').textContent = msg;
  switchScreen('loading');
}

// ── 1. Setup & Start Match ──────────────────────────────────────────
const setupForm = document.getElementById('battle-setup-form');
setupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const formData = new FormData(setupForm);
  const mode = formData.get('mode') || 'casual';
  const difficulty = formData.get('difficulty') || 'beginner';
  const source = formData.get('source') || 'mixed';
  const hintsEnabled = document.getElementById('hints-enabled').checked;

  showLoading('جاري تهيئة الميدان واختيار بيت التحدي...');

  try {
    const res = await fetch('/api/battles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, difficulty, source, hintsEnabled })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || 'تعذر بدء النزال');
    }

    matchState = {
      matchId: data.matchId,
      mode: data.contract?.meterEnforced ? 'ranked' : 'casual',
      currentRound: data.currentRound || 1,
      roundCount: data.roundCount || 3,
      contract: data.contract,
      sourceVerse: data.sourceVerse,
      previousOpponentVerse: null,
      roundsHistory: [],
      isDemoFallback: false
    };
    setDemoBanner(false);

    renderRoundScreen();
  } catch (err) {
    // Fallback to clearly-labelled academic demo mode when live challenge pool or server is unavailable
    const demoChallenge = DEMO_CHALLENGES[Math.floor(Math.random() * DEMO_CHALLENGES.length)];
    matchState = {
      matchId: `demo-${Date.now()}`,
      mode,
      currentRound: 1,
      roundCount: 3,
      contract: {
        meterEnforced: false,
        hintsEnabled,
        requiredBahr: demoChallenge.bahr
      },
      sourceVerse: demoChallenge,
      previousOpponentVerse: null,
      roundsHistory: [],
      isDemoFallback: true
    };
    setDemoBanner(
      true,
      `تنبيه العرض التوضيحي: تعذر بدء نزال حي من الخادم (${err.message}). تم تفعيل وضع المحاكاة التوضيحية ببيت تحدٍّ من المختارات.`
    );
    renderRoundScreen();
  }
});

// ── 2. Render Round Screen ──────────────────────────────────────────
function renderRoundScreen() {
  const roundNum = matchState.currentRound;
  document.getElementById('round-badge').textContent = ROUND_TITLES[roundNum] || `الجولة ${roundNum}`;

  // Challenge Verse Card
  const sv = matchState.sourceVerse;
  document.getElementById('challenge-sadr').textContent = sv.sadr || sv.text || '';
  document.getElementById('challenge-ajuz').textContent = sv.ajuz || '';

  const metaParts = [];
  if (sv.poet) metaParts.push(`الشاعر: ${sv.poet}`);
  if (sv.poemTitle) metaParts.push(`القصيدة: ${sv.poemTitle}`);
  document.getElementById('challenge-meta').textContent = metaParts.join(' — ') || '';

  const hintsEl = document.getElementById('contract-hints');
  if (matchState.contract?.hintsEnabled && sv.bahr) {
    hintsEl.style.display = 'inline-block';
    hintsEl.textContent = `💡 تلميح: البيت على ${sv.bahr} — القافية المفترضة: [${sv.rhyme || 'روي حر'}]`;
  } else if (matchState.contract?.requiredBahr) {
    hintsEl.style.display = 'inline-block';
    hintsEl.textContent = `الوزن المشروط: ${matchState.contract.requiredBahr}`;
  } else {
    hintsEl.style.display = 'none';
  }

  // Opponent card in Round 2 and 3
  const oppCard = document.getElementById('opponent-card');
  if (roundNum > 1 && matchState.previousOpponentVerse) {
    oppCard.style.display = 'block';
    document.getElementById('opp-sadr').textContent = matchState.previousOpponentVerse.sadr || '';
    document.getElementById('opp-ajuz').textContent = matchState.previousOpponentVerse.ajuz || '';
  } else {
    oppCard.style.display = 'none';
  }

  // Reset inputs
  document.getElementById('player-sadr').value = '';
  document.getElementById('player-ajuz').value = '';
  document.getElementById('char-counter').textContent = '0 / 500 حرفًا';
  document.getElementById('validation-msg').textContent = '';
  document.getElementById('ai-unavailable-notice').hidden = true;
  document.getElementById('btn-retry-verse').hidden = true;
  document.getElementById('btn-demo-fallback-round').hidden = true;

  switchScreen('round');
}

// ── 3. Character Counter and Live Validation ─────────────────────────
const sadrInput = document.getElementById('player-sadr');
const ajuzInput = document.getElementById('player-ajuz');
const counterEl = document.getElementById('char-counter');
const valMsgEl = document.getElementById('validation-msg');

function updateCounter() {
  const text = `${sadrInput.value} ${ajuzInput.value}`.trim();
  const meaningfulCount = Array.from(text).filter(ch => !/\s/.test(ch) && !/\p{P}/u.test(ch)).length;
  counterEl.textContent = `${meaningfulCount} / 500 حرفًا`;

  if (meaningfulCount > 500) {
    valMsgEl.textContent = 'تجاوزت الحد الأقصى للحروف';
  } else {
    valMsgEl.textContent = '';
  }
}

sadrInput.addEventListener('input', updateCounter);
ajuzInput.addEventListener('input', updateCounter);

// ── 4. Submit Verse ──────────────────────────────────────────────────
const verseForm = document.getElementById('verse-submit-form');
document.getElementById('btn-retry-verse').addEventListener('click', () => verseForm.requestSubmit());

document.getElementById('btn-fill-sample').addEventListener('click', () => {
  const sample = DEMO_SAMPLE_PLAYER_VERSES[(matchState.currentRound - 1) % DEMO_SAMPLE_PLAYER_VERSES.length];
  sadrInput.value = sample.sadr;
  ajuzInput.value = sample.ajuz;
  updateCounter();
});

document.getElementById('btn-demo-fallback-round').addEventListener('click', () => {
  const sadr = sadrInput.value.trim();
  const ajuz = ajuzInput.value.trim();
  if (!sadr && !ajuz) return;
  matchState.isDemoFallback = true;
  setDemoBanner(
    true,
    'نتائج محاكاة تجريبية: خدمة الذكاء الاصطناعي غير متاحة حاليًا، لذا عُرضت استجابة وتحكيم توضيحي محلي.'
  );
  const demoRound = buildDemoRoundResult(matchState.currentRound, sadr, ajuz);
  matchState.previousOpponentVerse = {
    sadr: demoRound.ai.sadr,
    ajuz: demoRound.ai.ajuz,
    text: demoRound.ai.text
  };
  matchState.roundsHistory.push(demoRound);
  renderVerdictScreen(demoRound);
});

verseForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const sadr = sadrInput.value.trim();
  const ajuz = ajuzInput.value.trim();

  if (!sadr && !ajuz) {
    valMsgEl.textContent = 'الرجاء كتابة شطري البيت الشعري.';
    return;
  }

  const combined = `${sadr} ${ajuz}`;
  if (!/[\u0600-\u06FF]/.test(combined)) {
    valMsgEl.textContent = 'الرجاء كتابة البيت باللغة العربية.';
    return;
  }

  if (matchState.isDemoFallback) {
    const demoRound = buildDemoRoundResult(matchState.currentRound, sadr, ajuz);
    matchState.previousOpponentVerse = {
      sadr: demoRound.ai.sadr,
      ajuz: demoRound.ai.ajuz,
      text: demoRound.ai.text
    };
    matchState.roundsHistory.push(demoRound);
    renderVerdictScreen(demoRound);
    return;
  }

  document.getElementById('btn-retry-verse').hidden = true;
  document.getElementById('btn-demo-fallback-round').hidden = true;
  showLoading('الخصم ينظم الرد...');

  setTimeout(() => {
    const loadingMsg = document.getElementById('loading-msg');
    if (loadingMsg) {
      loadingMsg.textContent = 'المحكّم الأدبي يقيم الأبيات وفق موازين النقد الستة...';
    }
  }, 1200);

  try {
    const roundNum = matchState.currentRound;
    const res = await fetch(`/api/battles/${matchState.matchId}/rounds/${roundNum}/player-verse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sadr, ajuz })
    });

    const data = await res.json();
    if (!res.ok) {
      if (data.error?.code === 'AI_UNAVAILABLE') {
        valMsgEl.textContent = data.error.message;
        document.getElementById('ai-unavailable-notice').hidden = false;
      }
      throw new Error(data.error?.message || 'حدث خطأ في تقييم الجولة');
    }

    // Save previous opponent verse for subsequent rounds
    if (data.ai) {
      matchState.previousOpponentVerse = {
        sadr: data.ai.sadr,
        ajuz: data.ai.ajuz,
        text: data.ai.text
      };
    }

    matchState.roundsHistory.push(data);
    renderVerdictScreen(data);
  } catch (err) {
    valMsgEl.textContent = err.message;
    document.getElementById('ai-unavailable-notice').hidden = false;
    document.getElementById('btn-retry-verse').hidden = false;
    document.getElementById('btn-demo-fallback-round').hidden = false;
    switchScreen('round');
  }
});

// ── 5. Render Verdict Screen ─────────────────────────────────────────
function renderVerdictScreen(roundData) {
  const roundNum = roundData.roundNumber;
  document.getElementById('verdict-round-badge').textContent = `نتيجة الجولة ${roundNum} من 3`;

  // Verdict Banner
  const banner = document.getElementById('verdict-banner');
  const desc = document.getElementById('verdict-desc');
  if (roundData.roundWinner === 'player') {
    banner.textContent = 'فوز المتسابق في هذه الجولة! 🏆';
    banner.style.color = '#2e7d32';
    desc.textContent = 'تفوّق بيتك في الموازين الأدبية وبراعة الصياغة.';
  } else if (roundData.roundWinner === 'ai') {
    banner.textContent = 'فوز الخصم (الذكاء الاصطناعي) ⚔️';
    banner.style.color = '#8b3a0d';
    desc.textContent = 'أحرز بيت الخصم تفوقًا في درجات التحكيم.';
  } else {
    banner.textContent = 'تعادل بين الشاعرين! 🤝';
    banner.style.color = '#0e5a5a';
    desc.textContent = 'تقاربت درجات البيتين في الميزان الشعري.';
  }

  document.getElementById('judge-explanation').textContent = roundData.explanation || '';
  const evidenceList = document.getElementById('judge-evidence');
  evidenceList.innerHTML = '';
  (roundData.evidence || []).forEach(item => {
    const li = document.createElement('li');
    li.textContent = typeof item === 'string'
      ? item
      : `${item.contestant ? `بيت ${item.contestant}: ` : ''}${item.text || ''}`;
    evidenceList.appendChild(li);
  });

  // Player Details
  document.getElementById('player-round-score').textContent = `${roundData.player.score} / 100`;
  document.getElementById('res-player-sadr').textContent = roundData.player.sadr || '';
  document.getElementById('res-player-ajuz').textContent = roundData.player.ajuz || '';
  document.getElementById('player-strength').textContent = roundData.player.strength || 'حسن السبك والتعبير';
  document.getElementById('player-tip').textContent = roundData.player.improvementTip || 'تنويع الصور البلاغية';

  // AI Details
  document.getElementById('ai-round-score').textContent = `${roundData.ai.score} / 100`;
  document.getElementById('res-ai-sadr').textContent = roundData.ai.sadr || '';
  document.getElementById('res-ai-ajuz').textContent = roundData.ai.ajuz || '';

  // Rubric Table
  const tbody = document.getElementById('rubric-tbody');
  tbody.innerHTML = '';

  const playerCats = roundData.player.categories || {};
  const aiCats = roundData.ai.categories || {};

  for (const [key, label] of Object.entries(CATEGORY_NAMES)) {
    const pCat = playerCats[key] || { weight: 0, points: 0 };
    const aCat = aiCats[key] || { weight: 0, points: 0 };

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${label}</strong></td>
      <td>${pCat.weight || aCat.weight || '-'} نقطة</td>
      <td><strong>${pCat.points ?? '-'}</strong></td>
      <td><strong>${aCat.points ?? '-'}</strong></td>
    `;
    tbody.appendChild(tr);
  }

  // Next Round or Final Result Button
  const nextBtn = document.getElementById('btn-next-round');
  if (roundData.matchComplete) {
    nextBtn.textContent = 'عرض النتيجة النهائية للمباراة 📜';
    nextBtn.onclick = () => renderFinalScreen(roundData.matchResult);
  } else {
    nextBtn.textContent = `الانتقال إلى الجولة ${roundData.nextRound} من 3`;
    nextBtn.onclick = () => {
      matchState.currentRound = roundData.nextRound;
      renderRoundScreen();
    };
  }

  document.getElementById('deep-analysis-card').hidden = true;
  document.getElementById('deep-analysis-content').innerHTML = '';
  switchScreen('verdict');
}

// ── 6. Render Final Screen ───────────────────────────────────────────
function renderFinalScreen(matchResult) {
  const winnerBanner = document.getElementById('final-winner-banner');
  const subtitle = document.getElementById('final-winner-subtitle');

  if (matchResult.winner === 'player') {
    winnerBanner.textContent = '🎉 مبارك! فزت بالنزال الشعري!';
    winnerBanner.style.color = '#2e7d32';
    subtitle.textContent = 'حققت أعلى معدل في جولات المساجلة الثلاث.';
  } else if (matchResult.winner === 'ai') {
    winnerBanner.textContent = 'فاز الخصم بالنزال ⚔️';
    winnerBanner.style.color = '#8b3a0d';
    subtitle.textContent = 'أداء شعري متميز — حظًا أوفر في المساجلة القادمة!';
  } else {
    winnerBanner.textContent = 'تعادل شريف في ختام الميدان! 🤝';
    winnerBanner.style.color = '#0e5a5a';
    subtitle.textContent = 'تساوت درجات الشاعرين في ختام الجولات.';
  }

  document.getElementById('final-player-mean').textContent = matchResult.playerMean;
  document.getElementById('final-ai-mean').textContent = matchResult.aiMean;

  // Rounds History
  const historyList = document.getElementById('rounds-history-list');
  historyList.innerHTML = '';

  matchState.roundsHistory.forEach((r, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.marginTop = '1rem';
    card.innerHTML = `
      <h4>الجولة ${idx + 1}: ${r.roundWinner === 'player' ? 'فوزك' : r.roundWinner === 'ai' ? 'فوز الخصم' : 'تعادل'}</h4>
      <p>نقاطك: <strong>${r.player.score}</strong> | نقاط الخصم: <strong>${r.ai.score}</strong></p>
    `;
    historyList.appendChild(card);
  });

  switchScreen('final');
}

document.getElementById('btn-deep-analysis').addEventListener('click', async () => {
  if (matchState.isDemoFallback) {
    card.hidden = false;
    content.innerHTML = '<p><strong>تنبيه المحاكاة التوضيحية:</strong> التحليل التفصيلي الحي يعتمد على نموذج الذكاء الاصطناعي الخارجي، وهو غير مفعل في وضع المحاكاة المحلية. عند توفر الخدمة الحية، يعرض هذا القسم قراءة مفصلة للغة، والصور البلاغية، والتماسك، والإيقاع، والقافية.</p>';
    return;
  }

  const button = document.getElementById('btn-deep-analysis');
  const card = document.getElementById('deep-analysis-card');
  const content = document.getElementById('deep-analysis-content');
  button.disabled = true;
  button.textContent = 'جاري التحليل التفصيلي...';
  card.hidden = false;
  content.textContent = 'يرجى الانتظار...';

  try {
    const roundNumber = matchState.currentRound;
    const response = await fetch(`/api/battles/${matchState.matchId}/rounds/${roundNumber}/deep-analysis`, {
      method: 'POST'
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'تعذر تقديم التحليل التفصيلي');

    content.innerHTML = '';
    (data.analysis?.verses || []).forEach(verse => {
      const section = document.createElement('section');
      section.className = 'deep-analysis-verse';
      section.innerHTML = `<h4>${verse.contestant === 'A' ? 'البيت A' : 'البيت B'}</h4>`;
      const labels = {
        languageExpression: 'اللغة والتعبير',
        imageryOriginality: 'الصور والأصالة',
        coherenceInterpretation: 'التماسك والتفسير',
        rhythmMetre: 'الوزن والإيقاع',
        rhymeStructure: 'القافية والبناء',
        emotionalImpact: 'الأثر الفني والعاطفي'
      };
      Object.entries(labels).forEach(([key, label]) => {
        const p = document.createElement('p');
        p.textContent = `${label}: ${String(verse[key] || '')}`;
        section.appendChild(p);
      });
      for (const [title, key] of [['نقاط القوة', 'strengths'], ['نقاط التحسين', 'weaknesses']]) {
        const p = document.createElement('p');
        p.textContent = `${title}: ${(verse[key] || []).join(' — ')}`;
        section.appendChild(p);
      }
      content.appendChild(section);
    });
  } catch (err) {
    content.textContent = err.message;
  } finally {
    button.disabled = false;
    button.textContent = 'إعادة التحليل التفصيلي';
  }
});

// ── 7. Restart and Abandon ───────────────────────────────────────────
document.getElementById('btn-restart').addEventListener('click', () => {
  switchScreen('setup');
});

document.getElementById('btn-abandon').addEventListener('click', async () => {
  if (confirm('هل أنت متأكد من رغبتك في مغادرة النزال؟')) {
    try {
      if (matchState.matchId) {
        await fetch(`/api/battles/${matchState.matchId}/abandon`, { method: 'POST' });
      }
    } catch (_) {}
    switchScreen('setup');
  }
});

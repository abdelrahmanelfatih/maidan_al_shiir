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
  roundsHistory: []
};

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
      roundsHistory: []
    };

    renderRoundScreen();
  } catch (err) {
    alert(err.message);
    switchScreen('setup');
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

  document.getElementById('btn-retry-verse').hidden = true;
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

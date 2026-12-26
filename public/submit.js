(function () {
  const titleInput = document.getElementById('poem-title');
  const poetInput = document.getElementById('poet-name');
  const styleSelect = document.getElementById('poem-style');
  const textInput = document.getElementById('poem-text');
  const form = document.getElementById('poem-submit-form');
  const statusMsg = document.getElementById('submit-status-msg');

  const previewTitle = document.getElementById('preview-title');
  const previewAuthor = document.getElementById('preview-author');
  const previewBadge = document.getElementById('preview-style-badge');
  const previewBody = document.getElementById('preview-body');

  const draftsSection = document.getElementById('drafts-section');
  const draftsGrid = document.getElementById('drafts-grid');
  const localDrafts = [];

  function renderPoemLines(rawText, container) {
    container.innerHTML = '';
    const lines = rawText.split(/\n+/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      const p = document.createElement('p');
      p.style.color = 'var(--muted-ink)';
      p.textContent = 'ابدأ بكتابة الأبيات في النموذج لمشاهدة التنسيق الأدبي المباشر...';
      container.appendChild(p);
      return;
    }

    lines.forEach(line => {
      const sepMatch = line.split(/\s*[/*|،—]{1}\s*/);
      if (line.includes('/') || line.includes('*')) {
        const parts = line.split(/\s*[/*]\s*/);
        const row = document.createElement('div');
        row.className = 'verse-bayt preview-line-bayt';
        const sadr = document.createElement('div');
        sadr.className = 'verse-sadr';
        sadr.textContent = parts[0] || '';
        const ajuz = document.createElement('div');
        ajuz.className = 'verse-ajuz';
        ajuz.textContent = parts.slice(1).join(' ') || '';
        row.appendChild(sadr);
        row.appendChild(ajuz);
        container.appendChild(row);
      } else {
        const p = document.createElement('div');
        p.className = 'verse-stanza';
        p.textContent = line;
        container.appendChild(p);
      }
    });
  }

  function updatePreview() {
    previewTitle.textContent = titleInput.value.trim() || 'عنوان القصيدة سيظهر هنا';
    previewAuthor.textContent = `بقلم: ${poetInput.value.trim() || '—'}`;
    previewBadge.textContent = styleSelect.value;
    renderPoemLines(textInput.value, previewBody);
  }

  function renderDrafts() {
    if (localDrafts.length === 0) {
      draftsSection.hidden = true;
      return;
    }
    draftsSection.hidden = false;
    draftsGrid.innerHTML = '';

    localDrafts.forEach(draft => {
      const card = document.createElement('article');
      card.className = 'lit-card';
      card.style.padding = '16px 20px';

      const head = document.createElement('div');
      head.style.display = 'flex';
      head.style.justifyContent = 'space-between';
      head.style.flexWrap = 'wrap';
      head.style.gap = '8px';
      head.style.marginBottom = '10px';
      head.innerHTML = `<strong>${draft.title} — ${draft.poet}</strong><span class="status-badge prototype">${draft.style} • معاينة محلية</span>`;

      const body = document.createElement('div');
      renderPoemLines(draft.text, body);

      card.appendChild(head);
      card.appendChild(body);
      draftsGrid.appendChild(card);
    });
  }

  [titleInput, poetInput, styleSelect, textInput].forEach(el => {
    el.addEventListener('input', updatePreview);
  });

  document.getElementById('btn-sample-poem').addEventListener('click', () => {
    titleInput.value = 'في رحاب الضاد';
    poetInput.value = 'مشارك تجريبي';
    styleSelect.value = 'عمودي كلاسيكي';
    textInput.value = 'لغةُ البيانِ إذا نطقتِ تكلَّما / نبعُ القوافي في الضميرِ تَرَنَّما\nتزهو الحروفُ على سطورِ قصيدةٍ / وتُضيءُ في أفقِ البلاغةِ أنجُما';
    updatePreview();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    const poet = poetInput.value.trim();
    const style = styleSelect.value;
    const text = textInput.value.trim();

    if (!title || !poet || !text) return;

    localDrafts.unshift({ title, poet, style, text });
    renderDrafts();
    statusMsg.textContent = 'تمت إضافة القصيدة إلى معاينات الجلسة المحلية فقط (لم تُحفظ في قاعدة البيانات لأن نظام النشر قيد التطوير).';
  });

  updatePreview();
})();

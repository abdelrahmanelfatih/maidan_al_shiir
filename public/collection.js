(function () {
  const root = document.getElementById('diwan-root');

  let filterPeriod = 'all';
  let sortMode = 'poems';
  let searchQuery = '';
  let searchAllVerses = false;
  let submittedVerseQuery = '';
  let directoryRequest;
  let currentPage = 1;
  let searchTimer = null;
  let requestId = 0;
  let cachedPeriods = null;
  let fontScale = 1;
  let darkReading = false;

  function getRouteFromUrl() {
    const params = new URLSearchParams(window.location.search);
    return {
      poetId: params.get('poetId'),
      poemId: params.get('poemId'),
      page: Math.max(1, parseInt(params.get('page'), 10) || 1)
    };
  }

  function navigateTo(poetId, poemId, page = 1) {
    const params = new URLSearchParams();
    if (poetId) params.set('poetId', poetId);
    if (poemId) params.set('poemId', poemId);
    if (page > 1 && !poemId) params.set('page', String(page));
    const qs = params.toString();
    const targetUrl = qs ? `collection.html?${qs}` : 'collection.html';
    history.pushState({}, '', targetUrl);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function fetchJson(url, signal) {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal });
    if (!res.headers.get('content-type')?.includes('application/json')) {
      throw new Error(`تعذر الاتصال بواجهة الديوان (${res.status}). تأكد من تشغيل النسخة الحالية من الخادم.`);
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || 'تعذر تحميل البيانات من الخادم.');
    }
    return data;
  }

  function renderLoading(message = 'جاري تحميل الديوان...') {
    root.innerHTML = `<div class="lit-card empty-state">${escapeHtml(message)}</div>`;
  }

  function renderError(message) {
    root.innerHTML = `
      <div class="lit-card empty-state">
        <p>${escapeHtml(message)}</p>
        <button type="button" id="diwan-retry" class="btn-lit btn-lit-outline">العودة إلى الديوان</button>
      </div>
    `;
    document.getElementById('diwan-retry')?.addEventListener('click', () => navigateTo(null, null));
  }

  // ── VIEW 1: Browse Periods, Poets & Search Poems ─────────────────────
  async function renderPoetsDirectory(page = 1) {
    const id = requestId;
    currentPage = page;
    root.innerHTML = `
      <section class="page-header-block">
        <div class="page-header-top">
          <h1 class="page-title">ديوان الشعر العربي</h1>
          <span class="status-badge live" id="diwan-stats-badge"><span class="status-dot-live"></span>جاري التحميل...</span>
        </div>
        <p class="page-subtitle">
          مكتبة رقمية مفتوحة للشعر العربي عبر العصور: تصفح العصور الأدبية والشعراء واقرأ القصائد الكاملة والمقتطفات.
        </p>
        <nav class="diwan-breadcrumb" aria-label="تصفّح الديوان">
          <a href="/diwan/periods">العصور والتقاليد الأدبية</a>
          <a href="/diwan">صفحات الشعراء</a>
        </nav>
      </section>

      <section class="diwan-controls" aria-label="البحث والترتيب">
        <input type="search" id="poet-search" class="search-input" value="${escapeHtml(searchQuery)}" placeholder="ابحث باسم الشاعر، عنوان القصيدة، أو مطلع البيت...">
        <label><input type="checkbox" id="search-all-verses" ${searchAllVerses ? 'checked' : ''}> بحث في جميع الأبيات</label>
        <span ${searchAllVerses ? '' : 'hidden'}><button type="button" id="submit-verse-search" class="btn-lit btn-lit-primary">ابحث في الأبيات</button></span>
        <select id="sort-select" class="sort-select" aria-label="ترتيب الشعراء">
          <option value="poems" ${sortMode === 'poems' ? 'selected' : ''}>الأكثر قصائد</option>
          <option value="alpha" ${sortMode === 'alpha' ? 'selected' : ''}>ترتيب أبجدي</option>
        </select>
        <button type="button" id="btn-clear-filters" class="btn-lit btn-lit-outline">إعادة ضبط</button>
      </section>

      <div id="period-pills" class="period-pills" role="group" aria-label="العصور الأدبية"></div>

      <section id="poets-grid" class="poets-grid">
        <div class="lit-card empty-state" style="grid-column:1/-1;">جاري تحميل الشعراء...</div>
      </section>

      <div id="poets-pagination" class="pagination-bar" hidden></div>

      <section id="poem-matches-section" hidden>
        <h2 style="font-family:'Amiri', serif; color: var(--olive-deep); margin-bottom:12px;">قصائد مطابقة للبحث</h2>
        <div id="poem-matches-list" class="poems-list"></div>
        <div id="matches-pagination" class="pagination-bar" hidden></div>
      </section>
    `;

    if (!cachedPeriods) {
      try {
        const res = await fetchJson('/api/diwan/periods');
        if (id !== requestId) return;
        if (!Array.isArray(res.periods)) throw new Error('استجابة العصور الأدبية غير صالحة.');
        cachedPeriods = res.periods;
      } catch (err) {
        if (id !== requestId) return;
        return renderError(err.message || 'تعذر تحميل العصور الأدبية. حاول مرة أخرى.');
      }
    }

    const totalPoemsAll = cachedPeriods.reduce((s, p) => s + p.poemCount, 0);
    const totalVersesAll = cachedPeriods.reduce((s, p) => s + p.verseCount, 0);
    const badge = document.getElementById('diwan-stats-badge');
    if (badge && totalPoemsAll > 0) {
      badge.innerHTML = `<span class="status-dot-live"></span>${totalPoemsAll.toLocaleString('ar-EG')} قصيدة • ${totalVersesAll.toLocaleString('ar-EG')} بيتًا`;
    }

    const pillsEl = document.getElementById('period-pills');
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `pill-btn ${filterPeriod === 'all' ? 'active' : ''}`;
    allBtn.textContent = `كل العصور (${totalPoemsAll})`;
    allBtn.addEventListener('click', () => { filterPeriod = 'all'; navigateTo(null, null, 1); });
    pillsEl.appendChild(allBtn);

    cachedPeriods.forEach(per => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pill-btn ${filterPeriod === per.slug ? 'active' : ''}`;
      btn.textContent = `${per.nameAr} (${per.poemCount})`;
      btn.addEventListener('click', () => { filterPeriod = per.slug; navigateTo(null, null, 1); });
      pillsEl.appendChild(btn);
    });

    const searchEl = document.getElementById('poet-search');
    const submitSearch = document.getElementById('submit-verse-search');
    function submitVerseSearch() {
      clearTimeout(searchTimer);
      submittedVerseQuery = searchQuery.trim();
      currentPage = 1;
      loadDirectoryResults();
    }
    submitSearch.addEventListener('click', submitVerseSearch);
    searchEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && searchAllVerses && !event.isComposing) {
        event.preventDefault();
        submitVerseSearch();
      }
    });
    searchEl.addEventListener('input', () => {
      ++requestId;
      directoryRequest?.abort();
      searchQuery = searchEl.value;
      submittedVerseQuery = '';
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { currentPage = 1; loadDirectoryResults(); }, 250);
    });

    document.getElementById('search-all-verses').addEventListener('change', (e) => {
      clearTimeout(searchTimer);
      searchAllVerses = e.target.checked;
      submittedVerseQuery = '';
      submitSearch.parentElement.hidden = !searchAllVerses;
      currentPage = 1;
      loadDirectoryResults();
    });

    document.getElementById('sort-select').addEventListener('change', (e) => {
      sortMode = e.target.value;
      currentPage = 1;
      loadDirectoryResults();
    });

    document.getElementById('btn-clear-filters').addEventListener('click', () => {
      filterPeriod = 'all';
      sortMode = 'poems';
      searchQuery = '';
      searchAllVerses = false;
      submittedVerseQuery = '';
      navigateTo(null, null, 1);
    });

    await loadDirectoryResults();
  }

  async function loadDirectoryResults(matchPage = 1, scrollToMatches = false) {
    const id = ++requestId;
    directoryRequest?.abort();
    directoryRequest = new AbortController();
    const { signal } = directoryRequest;
    const grid = document.getElementById('poets-grid');
    const paginationEl = document.getElementById('poets-pagination');
    const matchesSection = document.getElementById('poem-matches-section');
    const matchesList = document.getElementById('poem-matches-list');
    const matchesPager = document.getElementById('matches-pagination');
    const query = searchQuery.trim();
    const fullVerseRequest = searchAllVerses && query && submittedVerseQuery === query;
    if (!grid) return;
    matchesSection.hidden = true;
    paginationEl.hidden = true;

    try {
      const qParam = encodeURIComponent(query);
      const perParam = encodeURIComponent(filterPeriod);
      const sortParam = encodeURIComponent(sortMode);

      const data = await fetchJson(`/api/diwan/poets?q=${qParam}&period=${perParam}&sort=${sortParam}&page=${currentPage}&limit=36`, signal);
      if (id !== requestId) return;
      const poets = data.poets || [];

      grid.innerHTML = '';
      if (poets.length === 0) {
        grid.innerHTML = '<div class="lit-card empty-state" style="grid-column:1/-1;">لا يوجد شعراء يطابقون البحث الحالي.</div>';
        paginationEl.hidden = true;
      } else {
        poets.forEach(poet => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'poet-card';
          btn.innerHTML = `
            <div>
              <h2 class="poet-card-ar">${escapeHtml(poet.name)}</h2>
              ${poet.transliteratedName ? `<p class="poet-card-en">${escapeHtml(poet.transliteratedName)}</p>` : ''}
            </div>
            <div class="poet-card-foot">
              <span>${poet.poemCount} قصيدة • ${poet.verseCount} بيتًا</span>
              <span>${escapeHtml(poet.periodAr || '')}</span>
            </div>
          `;
          btn.addEventListener('click', () => navigateTo(poet.id, null, 1));
          grid.appendChild(btn);
        });

        if (data.totalPages > 1) {
          paginationEl.hidden = false;
          paginationEl.innerHTML = `
            <button type="button" class="btn-lit btn-lit-outline" id="poets-prev" ${data.page <= 1 ? 'disabled' : ''}>السابق</button>
            <span class="pagination-info">صفحة ${data.page} من ${data.totalPages} (${data.total} شاعرًا)</span>
            <button type="button" class="btn-lit btn-lit-outline" id="poets-next" ${data.page >= data.totalPages ? 'disabled' : ''}>التالي</button>
          `;
          document.getElementById('poets-prev')?.addEventListener('click', () => navigateTo(null, null, data.page - 1));
          document.getElementById('poets-next')?.addEventListener('click', () => navigateTo(null, null, data.page + 1));
        } else {
          paginationEl.hidden = true;
        }
      }

      if (query && (!searchAllVerses || fullVerseRequest)) {
        const endpoint = fullVerseRequest ? 'verse-search' : 'poems';
        if (fullVerseRequest) {
          matchesSection.hidden = false;
          matchesPager.hidden = true;
          matchesList.textContent = 'جاري البحث في جميع الأبيات…';
        }
        const poemSearch = await fetchJson(`/api/diwan/${endpoint}?q=${qParam}&period=${perParam}&page=${matchPage}&limit=15`, signal);
        if (id !== requestId) return;
        const pager = document.getElementById('matches-pagination');
        pager.hidden = poemSearch.totalPages <= 1;
        pager.innerHTML = `
          <button class="btn-lit btn-lit-outline" ${matchPage <= 1 ? 'disabled' : ''}>السابق</button>
          <span class="pagination-info">صفحة ${matchPage} من ${poemSearch.totalPages} (${poemSearch.total} قصيدة)</span>
          <button class="btn-lit btn-lit-outline" ${matchPage >= poemSearch.totalPages ? 'disabled' : ''}>التالي</button>`;
        pager.firstElementChild.onclick = () => loadDirectoryResults(matchPage - 1, true);
        pager.lastElementChild.onclick = () => loadDirectoryResults(matchPage + 1, true);
        const poems = poemSearch.poems || [];
        if (poems.length > 0) {
          matchesSection.hidden = false;
          matchesList.innerHTML = '';
          poems.forEach(poem => {
            const card = document.createElement('article');
            const matchingVerse = poem.matches?.[0];
            const permanentHref = fullVerseRequest ? '/diwan/poems/' + encodeURIComponent(poem.id) +
              (matchingVerse ? '#verse-' + encodeURIComponent(matchingVerse.id) : '') : '';
            card.className = 'poem-entry-card';
            card.innerHTML = `
              <div>
                <h3 class="poem-entry-title">${escapeHtml(poem.title)} — <span style="font-size:0.95rem; color:var(--emerald-deep);">${escapeHtml(poem.poetName)}</span></h3>
                <p class="poem-entry-preview">${escapeHtml(matchingVerse
                  ? `البيت ${matchingVerse.verseOrder}: ${matchingVerse.text}` : poem.openingSadr || '')}</p>
              </div>
              <div class="poem-entry-meta">
                <span class="meta-chip">${poem.completenessStatus === 'complete' ? 'قصيدة كاملة' : 'مقتطف'} (${poem.verseCount} بيتًا)</span>
                ${permanentHref
                  ? `<a href="${escapeHtml(permanentHref)}" class="btn-lit btn-lit-primary">قراءة القصيدة ←</a>`
                  : '<button type="button" class="btn-lit btn-lit-primary">قراءة القصيدة ←</button>'}
              </div>
            `;
            card.querySelector('button')?.addEventListener('click', () => navigateTo(poem.poetId, poem.corpusSlug || poem.id));
            matchesList.appendChild(card);
          });
          if (scrollToMatches) matchesSection.scrollIntoView();
        } else {
          matchesSection.hidden = !searchAllVerses;
          matchesList.textContent = searchAllVerses ? 'لا توجد قصائد تطابق البحث في الأبيات.' : '';
        }
      } else {
        matchesSection.hidden = true;
      }
    } catch (err) {
      if (id !== requestId || signal.aborted) return;
      if (fullVerseRequest) {
        matchesSection.hidden = false;
        matchesPager.hidden = true;
        matchesList.textContent = err.message;
      } else {
        grid.innerHTML = `<div class="lit-card empty-state" style="grid-column:1/-1;">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  // ── VIEW 2: Poet Page (Paginated Poems) ──────────────────────────────
  async function renderPoetPage(poetId, page = 1) {
    const id = requestId;
    renderLoading('جاري تحميل ديوان الشاعر...');
    try {
      const data = await fetchJson(`/api/diwan/poets/${encodeURIComponent(poetId)}?page=${page}&limit=30`);
      if (id !== requestId) return;
      const { poet, poems, total, totalPages, totalVerses } = data;

      root.innerHTML = `
        <div class="diwan-breadcrumb">
          <button type="button" id="back-to-diwan" class="btn-lit btn-lit-outline">← العودة إلى الديوان</button>
        </div>

        <section class="lit-card poet-header-card">
          <div class="poet-title-row">
            <div>
              <h1 class="poet-name-lg">${escapeHtml(poet.name)}</h1>
              ${poet.transliteratedName ? `<div style="color:var(--muted-ink);">${escapeHtml(poet.transliteratedName)}</div>` : ''}
            </div>
            <span class="meta-chip">${escapeHtml(poet.periodAr || '')}</span>
          </div>
          <p class="poet-note">
            ${total} قصيدة • ${totalVerses.toLocaleString('ar-EG')} بيتًا متاحًا في الديوان.
          </p>
        </section>

        <section class="poems-list" id="poet-poems-list"></section>
        <div id="poet-pagination" class="pagination-bar" hidden></div>
      `;

      document.getElementById('back-to-diwan').addEventListener('click', () => navigateTo(null, null, 1));

      const list = document.getElementById('poet-poems-list');
      poems.forEach(poem => {
        const completeLabel = poem.completenessStatus === 'complete'
          ? `قصيدة كاملة (${poem.verseCount})`
          : `مقتطف (${poem.verseCount})`;

        const card = document.createElement('article');
        card.className = 'poem-entry-card';
        card.innerHTML = `
          <div>
            <h2 class="poem-entry-title">${escapeHtml(poem.title)}</h2>
            <p class="poem-entry-preview">${escapeHtml(poem.openingSadr || '')}</p>
          </div>
          <div class="poem-entry-meta">
            <span class="meta-chip">${completeLabel}</span>
            ${poem.bahr ? `<span class="meta-chip">${escapeHtml(poem.bahr)}</span>` : ''}
            <button type="button" class="btn-lit btn-lit-primary">قراءة ←</button>
          </div>
        `;
        card.querySelector('button').addEventListener('click', () => navigateTo(poet.id, poem.corpusSlug || poem.id));
        list.appendChild(card);
      });

      const pagEl = document.getElementById('poet-pagination');
      if (totalPages > 1) {
        pagEl.hidden = false;
        pagEl.innerHTML = `
          <button type="button" class="btn-lit btn-lit-outline" id="poet-prev" ${data.page <= 1 ? 'disabled' : ''}>السابق</button>
          <span class="pagination-info">صفحة ${data.page} من ${totalPages}</span>
          <button type="button" class="btn-lit btn-lit-outline" id="poet-next" ${data.page >= totalPages ? 'disabled' : ''}>التالي</button>
        `;
        document.getElementById('poet-prev')?.addEventListener('click', () => navigateTo(poet.id, null, data.page - 1));
        document.getElementById('poet-next')?.addEventListener('click', () => navigateTo(poet.id, null, data.page + 1));
      }
    } catch (err) {
      if (id === requestId) renderError(err.message);
    }
  }

  // ── VIEW 3: Literary Stacked Poem Reading Page ───────────────────────
  async function renderPoemPage(poetId, poemId) {
    const id = requestId;
    renderLoading('جاري فتح القصيدة...');
    try {
      const { poem, verses, prevPoem, nextPoem } = await fetchJson(`/api/diwan/poems/${encodeURIComponent(poemId)}`);
      if (id !== requestId) return;
      const isComplete = poem.completenessStatus === 'complete';

      const versesHtml = verses.map(v => {
        if (v.unitType !== 'bayt' || !v.sadr || !v.ajuz) {
          return `<div class="stanza-unit">${escapeHtml(v.text || [v.sadr, v.ajuz].filter(Boolean).join('\n'))}</div>`;
        }
        return `
          <div class="bayt-unit">
            <p class="bayt-sadr">${escapeHtml(v.sadr)}</p>
            <p class="bayt-ajuz">${escapeHtml(v.ajuz)}</p>
          </div>
        `;
      }).join('');

      root.innerHTML = `
        <div class="diwan-breadcrumb">
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="back-to-diwan" class="btn-lit btn-lit-outline">← الديوان</button>
            <button type="button" id="back-to-poet" class="btn-lit btn-lit-outline">${escapeHtml(poem.poetName)}</button>
          </div>
          <div class="reading-toolbar" aria-label="أدوات القراءة">
            <button type="button" class="tool-btn" id="btn-font-dec" title="تصغير الخط">أ-</button>
            <button type="button" class="tool-btn" id="btn-font-inc" title="تكبير الخط">أ+</button>
            <button type="button" class="tool-btn" id="btn-toggle-theme">${darkReading ? 'قراءة نهارية' : 'قراءة ليلية'}</button>
          </div>
        </div>

        <article class="book-page ${darkReading ? 'dark-reading' : ''}" id="book-page">
          <header class="book-head">
            <h1 class="book-title">${escapeHtml(poem.title)}</h1>
            <p class="book-poet">${escapeHtml(poem.poetName)}</p>
            <div class="book-meta">
              ${escapeHtml(poem.periodAr || '')} • ${verses.length} ${verses.length === 1 ? 'بيت' : 'أبيات'}
              • <strong>${isComplete ? 'قصيدة كاملة' : 'مقتطف'}</strong>
            </div>
          </header>

          <div class="poem-body" id="poem-body" style="--verse-font-size: calc(clamp(1.35rem, 2.3vw, 1.7rem) * ${fontScale});">
            ${versesHtml}
          </div>

          <footer class="book-source">
            المصدر: ${escapeHtml(poem.sourceName || 'مصدر موثق')}
            ${/^https?:\/\//i.test(poem.sourceUrl) ? `— <a href="${escapeHtml(poem.sourceUrl)}" target="_blank" rel="noopener noreferrer">المرجع</a>` : ''}
            ${poem.attribution ? `
              · <a href="https://ar.wikisource.org/w/index.php?oldid=${Number(poem.attribution.revision)}">النسخة</a>
              · <a href="https://ar.wikisource.org/w/index.php?title=${encodeURIComponent(poem.attribution.title)}&amp;action=history">سجل المساهمين</a>
              <br>نص مساهمي ويكي مصدر العربية، بتنسيق جديد للأبيات، متاح بموجب
              <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
              وصف الاكتمال يخص النسخة المنقولة.
              <br>البيانات المشتقة من <a href="https://huggingface.co/datasets/Bayanat-Labs/arabic-wikisource-pd">Bayanat Labs</a>
              بموجب <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>، وبيانات ويكي بيانات (CC0).
            ` : poem.reusePermission ? ` (${escapeHtml(poem.reusePermission)})` : ''}
          </footer>
        </article>

        <nav class="poem-nav-footer" aria-label="التنقل بين القصائد">
          <div>${prevPoem ? `<button type="button" id="btn-prev-poem" class="btn-lit btn-lit-outline">← ${escapeHtml(prevPoem.title + (prevPoem.completenessStatus === 'complete' ? '' : ' (مقتطف)'))}</button>` : ''}</div>
          <div>${nextPoem ? `<button type="button" id="btn-next-poem" class="btn-lit btn-lit-outline">${escapeHtml(nextPoem.title + (nextPoem.completenessStatus === 'complete' ? '' : ' (مقتطف)'))} →</button>` : ''}</div>
        </nav>
      `;

      document.getElementById('back-to-diwan').addEventListener('click', () => navigateTo(null, null, 1));
      document.getElementById('back-to-poet').addEventListener('click', () => navigateTo(poem.poetId || poetId, null, 1));

      document.getElementById('btn-font-inc').addEventListener('click', () => {
        fontScale = Math.min(1.45, Number((fontScale + 0.1).toFixed(2)));
        document.getElementById('poem-body').style.setProperty('--verse-font-size', `calc(clamp(1.35rem, 2.3vw, 1.7rem) * ${fontScale})`);
      });

      document.getElementById('btn-font-dec').addEventListener('click', () => {
        fontScale = Math.max(0.8, Number((fontScale - 0.1).toFixed(2)));
        document.getElementById('poem-body').style.setProperty('--verse-font-size', `calc(clamp(1.35rem, 2.3vw, 1.7rem) * ${fontScale})`);
      });

      document.getElementById('btn-toggle-theme').addEventListener('click', (e) => {
        darkReading = !darkReading;
        document.getElementById('book-page').classList.toggle('dark-reading', darkReading);
        e.target.textContent = darkReading ? 'قراءة نهارية' : 'قراءة ليلية';
      });

      if (prevPoem) {
        document.getElementById('btn-prev-poem').addEventListener('click', () => navigateTo(poem.poetId, prevPoem.corpusSlug || prevPoem.id));
      }
      if (nextPoem) {
        document.getElementById('btn-next-poem').addEventListener('click', () => navigateTo(poem.poetId, nextPoem.corpusSlug || nextPoem.id));
      }
    } catch (err) {
      if (id === requestId) renderError(err.message);
    }
  }

  function render() {
    clearTimeout(searchTimer);
    directoryRequest?.abort();
    ++requestId;
    const { poetId, poemId, page } = getRouteFromUrl();
    if (poemId) {
      renderPoemPage(poetId, poemId);
    } else if (poetId) {
      renderPoetPage(poetId, page);
    } else {
      renderPoetsDirectory(page);
    }
  }

  window.addEventListener('popstate', render);
  render();
})();

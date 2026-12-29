const { poemPath, poetPath, libraryPath, periodsPath, periodPath, collectionsPath, collectionPath, metersPath, meterPath, purposesPath, purposePath, rhymesPath, rhymePath } = require('../lib/diwanPublicUrls');
const { periodNote } = require('../lib/diwanPeriods');
const { METER_TAXONOMY } = require('../lib/diwanMeters');

const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const label = (name, value) => value ? `<dt>${escape(name)}</dt><dd>${escape(value)}</dd>` : '';
const anchor = (url, text) => `<a href="${escape(url)}">${escape(text)}</a>`;
const status = poem => poem.completenessStatus === 'complete' ? 'قصيدة كاملة' : 'مقتطف';
const knownPeriod = record => record.periodSlug && record.periodSlug !== 'unknown' ? record.periodAr : '';
const firstLine = verse => verse?.sadr || verse?.text || '';
const description = (...parts) => [...parts.filter(Boolean).join(' — ').replace(/\s+/g, ' ').trim()].slice(0, 165).join('');
const safeJson = object => JSON.stringify(object).replace(/[<>&]/g, char =>
  '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));

function externalUrl(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* do not turn arbitrary source text into a link */ }
  return '';
}

function document(site, { title, summary, path, trail, entity, content, type = 'website', robots }) {
  const url = path ? site.origin + path : '';
  const absolute = item => site.origin + item;
  const items = trail.map(([name, href], index) => ({
    '@type': 'ListItem', position: index + 1, name, item: absolute(href || path)
  }));
  const graph = entity && site.origin ? safeJson({ '@context': 'https://schema.org', '@graph': [
    entity, { '@type': 'BreadcrumbList', itemListElement: items }
  ] }) : '';
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)} | الديوان</title>
  <meta name="description" content="${escape(summary)}">
  ${robots || !site.indexable || !path ? `<meta name="robots" content="${escape(robots || 'noindex,nofollow')}">` : ''}
  ${url ? `<link rel="canonical" href="${escape(url)}">
  <meta property="og:url" content="${escape(url)}">` : ''}
  <meta property="og:type" content="${escape(type)}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(summary)}">
  <meta property="og:site_name" content="ميدان الشعر">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&amp;family=IBM+Plex+Sans+Arabic:wght@400;500;600&amp;display=swap">
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/diwan-public.css">
  ${graph ? `<script type="application/ld+json">${graph}</script>` : ''}
</head>
<body class="public-diwan">
  <header class="library-header">${anchor('/diwan', 'ديوان الشعر العربي')} ${anchor(periodsPath, 'العصور الأدبية')}
    ${anchor(collectionsPath, 'المجموعات الأدبية')} ${anchor('/collection.html', 'البحث في الديوان')}</header>
  <main>
    <nav aria-label="مسار الصفحة"><ol class="library-crumbs">${trail.map(([name, href]) =>
      href ? `<li>${anchor(href, name)}</li>` : `<li aria-current="page">${escape(name)}</li>`).join('')}</ol></nav>
    ${content}
  </main>
</body>
</html>`;
}

function collectionNavigation(collections = []) {
  return collections.length ? `<nav class="library-pagination" aria-label="المجموعات الأدبية">
    <span>في المجموعات الأدبية:</span>
    ${collections.map(item => anchor(collectionPath(item.slug), item.nameAr)).join(' ')}
  </nav>` : '';
}

function poemPage(site, { poem, verses, prevPoem, nextPoem, collections }) {
  const title = poem.title || firstLine(verses[0]) || 'قصيدة';
  const path = poemPath(poem.id);
  const edition = externalUrl(poem.editionUrl);
  const attribution = poem.attribution || {};
  const revision = Number.isSafeInteger(Number(attribution.revision)) && Number(attribution.revision) > 0
    ? 'https://ar.wikisource.org/w/index.php?oldid=' + Number(attribution.revision) : '';
  const history = attribution.title
    ? 'https://ar.wikisource.org/w/index.php?' + new URLSearchParams({ title: attribution.title, action: 'history' }) : '';
  const permission = poem.reusePermission || poem.sourceLicense ||
    (poem.copyrightStatus === 'public_domain' ? 'الملك العام' : '');
  const linkedSourceMeter = poem.sourceMeterSlug
    ? anchor(meterPath(poem.sourceMeterSlug), poem.sourceMeter) +
      (poem.sourceMeterLabel && poem.sourceMeterLabel !== poem.sourceMeter ? ' (' + escape(poem.sourceMeterLabel) + ')' : '')
    : '';
  const linkedPurposes = (poem.sourcePurposes || []).map(item =>
    anchor(purposePath(item.slug), item.arabicName) + ' (' + escape(item.evidenceScope === 'collection_selection' ? 'اختيار مجموعة' : 'نطاق القصيدة') + ')'
  ).join('، ');
  const summary = description(title, poem.poetName, status(poem), firstLine(verses[0]));
  const poemText = verses.map(verse => {
    const id = 'verse-' + verse.id;
    const text = verse.unitType === 'bayt' && verse.sadr && verse.ajuz
      ? `<p class="bayt-sadr">${escape(verse.sadr)}</p><p class="bayt-ajuz">${escape(verse.ajuz)}</p>`
      : `<p>${escape(verse.text || [verse.sadr, verse.ajuz].filter(Boolean).join('\n'))}</p>`;
    return `<li id="${escape(id)}" class="public-verse">
      <a class="verse-link" href="#${escape(id)}" aria-label="رابط البيت ${escape(verse.verseOrder)}">${escape(verse.verseOrder)}</a>
      ${text}
    </li>`;
  }).join('');
  const related = [prevPoem, nextPoem].filter(Boolean).map(sibling => anchor(poemPath(sibling.id), sibling.title)).join(' ');
  return document(site, {
    title: title + ' — ' + poem.poetName, path, summary, type: 'article',
    trail: [['الديوان', '/diwan'], [poem.poetName, poetPath(poem.poetId)], [title]],
    entity: {
      '@type': 'CreativeWork', name: title, url: site.origin + path, inLanguage: 'ar', description: summary,
      author: { '@type': 'Person', name: poem.poetName, url: site.origin + poetPath(poem.poetId) },
      ...(edition && { isBasedOn: edition }), ...(permission && { copyrightNotice: permission })
    },
    content: `<article>
      <header><h1>${escape(title)}</h1><p>${anchor(poetPath(poem.poetId), poem.poetName)}</p>
        <dl>${label('نوع النص', status(poem))}
        ${periodNote(poem.periodSlug) && knownPeriod(poem)
          ? `<dt>التصنيف الأدبي</dt><dd>${anchor(periodPath(poem.periodSlug), poem.periodAr)}</dd>` : ''}
        ${label('البحر بحسب المصدر', poem.sourceMeter)}</dl>
      ${linkedSourceMeter ? `<p>الوزن الموثق في المصدر: ${linkedSourceMeter}</p>` : ''}
      ${linkedPurposes ? `<p>الغرض الموثق في المصدر: ${linkedPurposes}</p>` : ''}</header>
      <ol class="public-poem" aria-label="أبيات القصيدة">${poemText}</ol>
      ${collectionNavigation(collections)}
      <section aria-labelledby="poem-source"><h2 id="poem-source">المصدر والترخيص</h2><dl>
        ${label('المصدر', poem.sourceName)}${label('الطبعة', poem.sourceEdition)}
        ${label('نسبة النص', poem.sourceAttribution)}${label('حقوق الاستخدام', permission)}
        ${poem.sourceLicense !== permission ? label('ترخيص المصدر', poem.sourceLicense) : ''}
        ${attribution.author !== poem.poetName ? label('اسم الشاعر في المصدر', attribution.author) : ''}
        ${attribution.title !== title ? label('عنوان النص في المصدر', attribution.title) : ''}
        ${attribution.revision ? label('مراجعة المصدر', attribution.revision) : ''}
      </dl>
      <p>${edition ? anchor(edition, 'المصدر الأصلي') : ''} ${revision ? anchor(revision, 'النسخة الموثقة') : ''}
      ${history ? anchor(history, 'سجل المساهمين') : ''}</p></section>
      ${related ? `<nav class="library-pagination" aria-label="قصائد أخرى للشاعر">${related}</nav>` : ''}
    </article>`
  });
}

function pagination(data, href) {
  if (data.totalPages <= 1) return '';
  return `<nav class="library-pagination" aria-label="صفحات القائمة">
    ${data.page > 1 ? anchor(href(data.page - 1), 'السابق') : ''}
    <span>${data.page} / ${data.totalPages}</span>
    ${data.page < data.totalPages ? anchor(href(data.page + 1), 'التالي') : ''}
  </nav>`;
}

function poetPage(site, data) {
  const { poet, poems, page, total } = data;
  const path = poetPath(poet.id, page);
  const title = page > 1 ? `${poet.name} — صفحة ${page}` : poet.name;
  const summary = description(poet.name, knownPeriod(poet), `${total} قصيدة ومقتطفًا في الديوان`, poet.biography);
  const poemsHtml = poems.map(poem => `<li><h3>${anchor(poemPath(poem.id), poem.title || poem.openingSadr || 'قصيدة')}</h3>
    <p>${escape(status(poem))} · ${escape(poem.verseCount)} بيتًا</p></li>`).join('');
  const aliases = (poet.aliases || []).filter(alias => alias && alias !== poet.name);
  const periods = (data.periods || []).filter(period => periodNote(period.slug));
  return document(site, {
    title, path, summary, type: 'profile', trail: [['الديوان', '/diwan'], [title]],
    entity: { '@type': 'ProfilePage', url: site.origin + path, name: title, mainEntity: {
      '@type': 'Person', '@id': site.origin + poetPath(poet.id) + '#poet', name: poet.name,
      ...(aliases.length && { alternateName: aliases })
    } },
    content: `<article><header><h1 id="poet">${escape(poet.name)}</h1>
      ${poet.transliteratedName ? `<p lang="en" dir="ltr">${escape(poet.transliteratedName)}</p>` : ''}
      <dl>${label('العصر', knownPeriod(poet))}${label('أسماء أخرى', aliases.join('، '))}</dl>
      ${periods.length ? `<nav class="library-pagination" aria-label="تصنيفات نصوص الشاعر">
        <span>تصنيفات نصوص الشاعر في الديوان:</span>
        ${periods.map(period => anchor(periodPath(period.slug), period.nameAr)).join(' ')}
      </nav>` : ''}
      ${poet.canonicalIdentity ? `<p>ملف مرتبط للشاعر: ${anchor(poetPath(poet.canonicalIdentity.id), poet.canonicalIdentity.name)}</p>` : ''}
    </header>
    ${poet.biography ? `<section><h2>نبذة عن الشاعر</h2><p class="literary-biography">${escape(poet.biography)}</p></section>` : ''}
    ${collectionNavigation(data.collections)}
    <section><h2>القصائد والمقتطفات (${total})</h2><ul class="literary-list">${poemsHtml}</ul>
    ${pagination(data, next => poetPath(poet.id, next))}</section></article>`
  });
}

function libraryPage(site, data) {
  const path = libraryPath(data.page);
  const title = data.page > 1 ? `شعراء الديوان — صفحة ${data.page}` : 'شعراء الديوان';
  const summary = 'تصفح شعراء الديوان واقرأ قصائدهم العربية ومقتطفاتهم الموثقة.';
  const poets = data.poets.map(poet => `<li><h2>${anchor(poetPath(poet.id), poet.name)}</h2>
    <p>${escape(poet.poemCount)} قصيدة ومقتطفًا</p></li>`).join('');
  return document(site, { title, path, summary, trail: [[title]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + path, inLanguage: 'ar' },
    content: `<h1>${escape(title)}</h1><p>${anchor(periodsPath, 'تصفّح العصور والتقاليد الأدبية')}</p>
      <ul class="literary-list">${poets}</ul>${pagination(data, libraryPath)}` });
}

function periodDirectory(site, periods) {
  const title = 'العصور والتقاليد الأدبية';
  const summary = 'تصفّح الشعر العربي بحسب العصور والتقاليد الإقليمية والحركات الأدبية، وانتقل من كل تصنيف إلى قصائده وشعرائه.';
  const groups = [
    ['العصور والتصنيفات الزمنية', note => !['تقليد أدبي إقليمي', 'حركة ثقافية وأدبية'].includes(note.kind)],
    ['التقاليد الإقليمية', note => note.kind === 'تقليد أدبي إقليمي'],
    ['الحركات الأدبية', note => note.kind === 'حركة ثقافية وأدبية']
  ];
  const lists = groups.map(([heading, include]) => {
    const rows = periods.filter(period => include(periodNote(period.slug)));
    return rows.length ? `<section><h2>${heading}</h2><ul class="literary-list">${rows.map(period =>
      `<li><h3>${anchor(periodPath(period.slug), period.nameAr)}</h3>
      <p>${period.poemCount.toLocaleString('ar')} قصيدة ومقتطفًا · ${period.poetCount.toLocaleString('ar')} شاعرًا</p></li>`
    ).join('')}</ul></section>` : '';
  }).join('');
  return document(site, { title, summary, path: periodsPath, trail: [['الديوان', '/diwan'], [title]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + periodsPath, inLanguage: 'ar' },
    content: `<h1>${title}</h1><p>تتداخل التصنيفات زمنيًا؛ فالتقليد الإقليمي أو الحركة الأدبية ليسا مرحلة في تسلسل واحد.</p>${lists}`
  });
}

function periodPage(site, { period, note, mode, results, q }) {
  const poets = mode === 'poets';
  const base = periodPath(period.slug);
  const path = periodPath(period.slug, { view: mode, page: q ? 1 : results.page });
  const title = period.nameAr + (poets ? ' — الشعراء' : '') +
    (results.page > 1 ? ' — صفحة ' + results.page : '');
  const summary = description(period.nameAr, note.kind, note.context || 'قصائد وشعراء في الديوان');
  const items = poets ? results.poets.map(poet => `<li><h3>${anchor(poetPath(poet.id), poet.name)}</h3>
    <p>${poet.poemCount.toLocaleString('ar')} قصيدة ومقتطفًا في هذا التصنيف</p></li>`)
    : results.poems.map(poem => `<li><h3>${anchor(poemPath(poem.id), poem.title || poem.openingSadr || 'قصيدة')}</h3>
      <p>${anchor(poetPath(poem.poetId), poem.poetName)} · ${status(poem)}</p></li>`);
  const historical = note.references?.length ? `<section aria-labelledby="period-history"><h2 id="period-history">السياق التاريخي</h2>
    <p>${escape(note.context)}</p>${note.introduction ? `<p>${escape(note.introduction)}</p>` : ''}
    <h3>المراجع</h3><ul>${note.references.map(([name, url]) => `<li>${anchor(url, name)}</li>`).join('')}</ul></section>` : '';
  const switchView = next => periodPath(period.slug, { view: next, q });
  return document(site, {
    title, summary, path, robots: q ? (site.indexable ? 'noindex,follow' : 'noindex,nofollow') : undefined,
    trail: [['الديوان', '/diwan'], ['العصور الأدبية', periodsPath], [period.nameAr]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + path, inLanguage: 'ar',
      description: summary, ...(note.references && { citation: note.references.map(([, url]) => url) }) },
    content: `<header><h1>${escape(period.nameAr)}</h1><p>${escape(note.kind)}</p>
      <p data-poem-count="${period.poemCount}" data-poet-count="${period.poetCount}">
        ${period.poemCount.toLocaleString('ar')} قصيدة ومقتطفًا · ${period.poetCount.toLocaleString('ar')} شاعرًا</p></header>
    ${!q && results.page === 1 && !poets ? historical : ''}
    ${collectionNavigation(period.collections)}
    ${period.relatedPeriods.length ? `<nav class="library-pagination" aria-label="تصنيفات ذات صلة"><span>تصنيفات ذات صلة:</span>
      ${period.relatedPeriods.map(related => anchor(periodPath(related.slug), related.nameAr)).join(' ')}</nav>` : ''}
    <nav class="library-pagination" aria-label="محتويات التصنيف">
      ${poets ? anchor(switchView('poems'), 'القصائد') : '<span aria-current="page">القصائد</span>'}
      ${poets ? '<span aria-current="page">الشعراء</span>' : anchor(switchView('poets'), 'الشعراء')}
    </nav>
    <form class="period-search" method="get" action="${escape(base)}">
      ${poets ? '<input type="hidden" name="view" value="poets">' : ''}
      <label for="period-query">${poets ? 'البحث باسم الشاعر' : 'البحث بالعنوان أو الشاعر أو مطلع القصيدة'}</label>
      <div><input id="period-query" type="search" name="q" maxlength="160" value="${escape(q)}">
        <button type="submit" class="btn-lit btn-lit-primary">بحث</button></div>
      ${q ? anchor(periodPath(period.slug, { view: mode }), 'مسح البحث') : ''}
    </form>
    <section><h2>${poets ? 'الشعراء في التصنيف' : 'القصائد والمقتطفات'}</h2>
      <p>التصنيف هنا بحسب النص المنشور؛ وقد تظهر للشاعر نصوص في أكثر من تصنيف.</p>
      ${q ? `<p>عدد النتائج: ${results.total.toLocaleString('ar')}</p>` : ''}
      ${items.length ? `<ul class="literary-list">${items.join('')}</ul>` : '<p>لا توجد نتائج.</p>'}
      ${pagination(results, page => periodPath(period.slug, { view: mode, page, q }))}</section>`
  });
}

const collectionKinds = {
  historical_collection: 'مجموعة أدبية تاريخية',
  anthology: 'مختارات تاريخية',
  collected_works: 'ديوان شاعر أو طبعة موثّقة',
  editorial_selection: 'مختارات تحريرية'
};

function collectionDirectory(site, data) {
  const title = data.page > 1 ? `المجموعات الأدبية — صفحة ${data.page}` : 'المجموعات الأدبية';
  const path = collectionPath(null, { page: data.page });
  const summary = 'مجموعات أدبية موثّقة تربط بين المصادر والقصائد المتاحة في الديوان.';
  const rows = data.collections.map(item => `<li>
    <h2>${anchor(collectionPath(item.slug), item.nameAr)}</h2>
    <p>${escape(collectionKinds[item.kind])} · ${escape(item.edition)}</p>
    <p>${item.coverageNote ? 'المتاح ضمن العيّنة' : 'المتاح في الديوان'}: ${item.availableCount.toLocaleString('ar')} من ${item.documentedCount.toLocaleString('ar')}</p>
  </li>`).join('');
  return document(site, { title, path, summary, trail: [['الديوان', '/diwan'], [title]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + path, inLanguage: 'ar' },
    content: `<h1>${escape(title)}</h1><ul class="literary-list">${rows}</ul>
      ${pagination(data, page => collectionPath(null, { page }))}` });
}

function collectionPage(site, data, q) {
  const { collection, availableCount, members, periods, page } = data;
  const base = collectionPath(collection.slug);
  const path = collectionPath(collection.slug, { page: q ? 1 : page });
  const title = collection.nameAr + (page > 1 ? ' — صفحة ' + page : '');
  const summary = description(collection.nameAr, collectionKinds[collection.kind], collection.edition);
  const source = externalUrl(collection.referenceUrl);
  const contents = externalUrl(collection.contentsUrl);
  const periodLinks = periods.filter(period => periodNote(period.slug))
    .map(period => anchor(periodPath(period.slug), period.nameAr)).join(' ');
  const groups = new Map();
  for (const member of members) {
    if (!groups.has(member.chapterOrdinal)) groups.set(member.chapterOrdinal, []);
    groups.get(member.chapterOrdinal).push(member);
  }
  function memberRow(member) {
    const reference = externalUrl(member.referenceUrl);
    const comparison = externalUrl(member.comparisonUrl);
    const excerpt = member.witnessForm === 'excerpt' || member.poemForm !== 'complete';
    const poem = poemPath(member.id);
    const verseLink = (id, order) => anchor(poem + '#verse-' + encodeURIComponent(id), order.toLocaleString('ar'));
    const passage = member.firstVerseId ? `<p>موضع المقتطف في نص الديوان:
      ${verseLink(member.firstVerseId, member.firstVerse)}${member.firstVerse !== member.lastVerse
        ? '–' + verseLink(member.lastVerseId, member.lastVerse) : ''}</p>` : '';
    return `<li>
      <h${member.chapterOrdinal ? 4 : 3}>${anchor(poem, member.title)}</h${member.chapterOrdinal ? 4 : 3}>
      <p>${member.editionAttribution ? 'النسبة في الديوان: ' : ''}${anchor(poetPath(member.poetId), member.poetName)}</p>
      ${member.editionAttribution ? `<p>النسبة في الطبعة: ${escape(member.editionAttribution)}</p>` : ''}
      <p>${member.position && !member.chapterOrdinal && collection.kind !== 'collected_works' ? `ترتيب المصدر: ${member.position.toLocaleString('ar')} · ` : ''}
        في المجموعة: ${member.memberForm === 'excerpt' ? 'مقتطف' : member.chapterOrdinal ? 'مقطوعة كاملة' : 'قصيدة كاملة'} ·
        النص المرتبط في الديوان: ${excerpt ? 'مقتطف' : 'قصيدة كاملة'}</p>
      ${member.witnessEdition ? `<p>نسخة الديوان: ${escape(member.witnessEdition)}</p>` : ''}
      ${passage}
      <p>${reference ? anchor(reference, member.sourceLocator) : escape(member.sourceLocator)}
        ${comparison ? ' · ' + anchor(comparison, 'مرجع إضافي') : ''}</p>
      <p>${escape(member.evidence)} ${escape(member.notes)}</p>
    </li>`;
  }
  const sections = Array.from(groups, ([chapter, items]) => {
    const list = `<ul class="literary-list">${items.map(memberRow).join('')}</ul>`;
    if (!chapter) return list;
    const { chapterName, chapterReference } = items[0];
    const source = externalUrl(chapterReference);
    return `<section><h3>${source ? anchor(source, chapterName) : escape(chapterName)}</h3>${list}</section>`;
  }).join('');
  return document(site, {
    title, path, summary,
    robots: q ? (site.indexable ? 'noindex,follow' : 'noindex,nofollow') : undefined,
    trail: [['الديوان', '/diwan'], ['المجموعات الأدبية', collectionsPath], [collection.nameAr]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + path, inLanguage: 'ar',
      ...(source && { citation: [source, ...(contents ? [contents] : [])] }) },
    content: `<article><header><h1>${escape(collection.nameAr)}</h1>
      <p>${escape(collectionKinds[collection.kind])}</p>
      <dl>${label('النسبة', collection.attribution)}${label('الطبعة المعتمدة للفهرسة', collection.edition)}</dl>
      ${collection.introduction ? `<p>${escape(collection.introduction)}</p>` : ''}
      ${collection.coverageNote ? `<p>${escape(collection.coverageNote)}</p>` : ''}
      <p data-documented-count="${collection.documentedCount}" data-available-count="${availableCount}">
        ${collection.coverageNote ? 'موثّق ضمن العيّنة' : 'موثّق في المصدر'}: ${collection.documentedCount.toLocaleString('ar')} · متاح في الديوان: ${availableCount.toLocaleString('ar')}</p>
      ${availableCount < collection.documentedCount ? '<p>يعرض الديوان جزءًا من أعضاء المجموعة الموثّقين.</p>' : ''}
      <p>${source ? anchor(source, contents === source ? 'مرجع الطبعة وفهرسها' : 'مرجع الطبعة') : ''}
        ${contents && contents !== source ? anchor(contents, 'فهرس الطبعة') : ''}</p>
    </header>
    ${periodLinks ? `<nav class="library-pagination" aria-label="العصور الأدبية">التصنيفات المرتبطة: ${periodLinks}</nav>` : ''}
    <form class="period-search" method="get" action="${escape(base)}">
      <label for="collection-query">البحث بالعنوان أو الشاعر في النصوص المتاحة</label>
      <div><input id="collection-query" type="search" name="q" maxlength="160" value="${escape(q)}">
      <button type="submit" class="btn-lit btn-lit-primary">بحث</button></div>
      ${q ? anchor(base, 'مسح البحث') : ''}
    </form>
    <section><h2>النصوص المتاحة</h2>
      ${sections || '<p>لا توجد نتائج.</p>'}
      ${pagination(data, next => collectionPath(collection.slug, { page: next, q }))}</section></article>`
  });
}

function meterDirectory(site, meters) {
  const title = 'بحور الشعر العربي';
  const summary = 'دليل بحور الشعر العربي في الديوان، مع الشواهد المنشورة التي تحمل تسمية مصدرية موثقة.';
  const taxonomy = new Map(METER_TAXONOMY.map(meter => [meter.slug, meter]));
  const rows = meters.map(item => {
    const meter = taxonomy.get(item.slug) || item;
    return `<li><h2>${anchor(meterPath(item.slug), meter.arabicName)}</h2>
      <p lang="en" dir="ltr">${escape(meter.transliteratedName)}</p>
      <p>${item.poemCount.toLocaleString('ar')} قصيدة · ${item.poetCount.toLocaleString('ar')} شاعرًا · ${item.verseCount.toLocaleString('ar')} بيتًا</p>
      <p>${escape(meter.description || '')}</p>
      ${meter.reference ? `<p>${anchor(meter.reference, 'مرجع تعريفي عام')}</p>` : ''}</li>`;
  }).join('');
  return document(site, { title, summary, path: metersPath,
    trail: [['الديوان', '/diwan'], [title]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + metersPath, inLanguage: 'ar', description: summary },
    content: `<h1>${escape(title)}</h1><p>${escape(summary)}</p>
      <p>التصنيف هنا بحسب الشاهد المصدرّي على مستوى القصيدة. لا تعني التسمية أن كل بيت خضع لتحقق عروضي مستقل، وتبقى القصائد غير المصنفة أو المتعارضة ظاهرة في الديوان دون إسناد قسري.</p>
      <ul class="literary-list">${rows}</ul>` });
}

function meterPage(site, data, filters) {
  const { meter, poems: results } = data;
  const taxonomy = METER_TAXONOMY.find(item => item.slug === meter.slug) || meter;
  const path = meterPath(meter.slug, { page: filters.q || filters.poet || filters.period ? 1 : results.page,
    q: filters.q, poet: filters.poet, period: filters.period });
  const title = meter.arabicName + (results.page > 1 ? ' — صفحة ' + results.page : '');
  const summary = description(meter.arabicName, `${meter.poemCount.toLocaleString('ar')} قصيدة موثقة المصدر`, taxonomy.description);
  const rows = results.poems.map(poem => `<li><h3>${anchor(poemPath(poem.id), poem.title || poem.openingSadr || 'قصيدة')}</h3>
    <p>${anchor(poetPath(poem.poetId), poem.poetName)} · ${escape(poem.periodAr || '')} · ${status(poem)}</p>
    ${poem.sourceMeterLabel ? `<p>تسمية المصدر: ${escape(poem.sourceMeterLabel)} · ${escape(poem.meterEvidenceKind || 'شاهد مصدرّي')}</p>` : ''}</li>`).join('');
  const query = value => value ? `?${new URLSearchParams({ q: filters.q, poet: filters.poet, period: filters.period, page: value })}` : '';
  return document(site, { title, summary, path, robots: (filters.q || filters.poet || filters.period)
      ? (site.indexable ? 'noindex,follow' : 'noindex,nofollow') : undefined,
    trail: [['الديوان', '/diwan'], ['بحور الشعر', metersPath], [meter.arabicName]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + path, inLanguage: 'ar', description: summary,
      ...(taxonomy.reference && { citation: [taxonomy.reference] }) },
    content: `<article><header><h1>${escape(meter.arabicName)}</h1>
      <p lang="en" dir="ltr">${escape(meter.transliteratedName)}</p>
      <p>${escape(taxonomy.description || '')}</p>
      <p data-poem-count="${meter.poemCount}" data-poet-count="${meter.poetCount}">${meter.poemCount.toLocaleString('ar')} قصيدة · ${meter.poetCount.toLocaleString('ar')} شاعرًا · ${meter.verseCount.toLocaleString('ar')} بيتًا</p>
      <p>هذه أعداد النصوص المنشورة التي تحمل تسمية مصدرية موثقة، وليست نتيجة تخمين أو تحقق عروضي آلي شامل.</p></header>
      <form class="period-search" method="get" action="${escape(meterPath(meter.slug))}">
        <label for="meter-query">البحث العربي في العنوان أو مطلع القصيدة أو اسم الشاعر</label>
        <div><input id="meter-query" type="search" name="q" maxlength="160" value="${escape(filters.q)}">
          <input type="search" name="poet" maxlength="160" aria-label="الشاعر" placeholder="الشاعر" value="${escape(filters.poet)}">
          <input type="text" name="period" maxlength="40" aria-label="العصر الأدبي" placeholder="العصر الأدبي" value="${escape(filters.period)}">
          <button type="submit" class="btn-lit btn-lit-primary">بحث</button></div>
        ${(filters.q || filters.poet || filters.period) ? anchor(meterPath(meter.slug), 'مسح البحث') : ''}
      </form>
      <section><h2>القصائد المنشورة في ${escape(meter.arabicName)}</h2>
        ${filters.q || filters.poet || filters.period ? `<p>عدد النتائج: ${results.total.toLocaleString('ar')}</p>` : ''}
        ${rows ? `<ul class="literary-list">${rows}</ul>` : '<p>لا توجد نتائج.</p>'}
        ${pagination(results, page => meterPath(meter.slug, { page, q: filters.q, poet: filters.poet, period: filters.period }))}</section>
      </article>` });
}

function purposeDirectory(site, purposes) {
  const title = 'أغراض الشعر العربي';
  const summary = 'دليل محافظ لأغراض الشعر العربي المثبتة في مصادر الديوان، مع بيان نطاق الدليل وحدود التغطية.';
  const rows = purposes.map(item => `<li><h2>${anchor(purposePath(item.slug), item.arabicName)}</h2>
    <p lang="en" dir="ltr">${escape(item.transliteratedName)}</p>
    <p>${item.poemCount.toLocaleString('ar')} قصيدة موثقة · ${item.poetCount.toLocaleString('ar')} شعراء</p>
    <p>${escape(item.description)}</p></li>`).join('');
  return document(site, { title, summary, path: purposesPath,
    trail: [['الديوان', '/diwan'], [title]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + purposesPath, inLanguage: 'ar' },
    content: `<h1>${escape(title)}</h1><p>${escape(summary)}</p>
      <p>لا تُسند القصيدة إلى غرض إلا بدليل مصدري. وقد تكون الإشارة اختياراً في باب من أبواب مجموعة، فلا تصف القصيدة كاملة.</p>
      <ul class="literary-list">${rows}</ul>` });
}

function purposePage(site, data, filters) {
  const { purpose, poems: results } = data;
  const path = purposePath(purpose.slug, { page: filters.q || filters.poet || filters.period || filters.meter ? 1 : results.page,
    q: filters.q, poet: filters.poet, period: filters.period, meter: filters.meter });
  const title = purpose.arabicName + (results.page > 1 ? ' — صفحة ' + results.page : '');
  const summary = description(purpose.arabicName, purpose.description, `${purpose.poemCount.toLocaleString('ar')} قصيدة`);
  const rows = results.poems.map(poem => `<li><h3>${anchor(poemPath(poem.id), poem.title || poem.openingSadr || 'قصيدة')}</h3>
    <p>${anchor(poetPath(poem.poetId), poem.poetName)} · ${escape(poem.periodAr || '')} · ${status(poem)}</p></li>`).join('');
  const filtered = filters.q || filters.poet || filters.period || filters.meter;
  const href = page => purposePath(purpose.slug, { page, q: filters.q, poet: filters.poet, period: filters.period, meter: filters.meter });
  return document(site, { title, summary, path, robots: filtered ? (site.indexable ? 'noindex,follow' : 'noindex,nofollow') : undefined,
    trail: [['الديوان', '/diwan'], ['أغراض الشعر', purposesPath], [purpose.arabicName]],
    entity: { '@type': 'CollectionPage', name: title, url: site.origin + path, inLanguage: 'ar', description: summary,
      citation: purpose.reference ? [purpose.reference] : undefined },
    content: `<article><header><h1>${escape(purpose.arabicName)}</h1><p>${escape(purpose.description)}</p>
      <p data-poem-count="${purpose.poemCount}" data-poet-count="${purpose.poetCount}">${purpose.poemCount.toLocaleString('ar')} قصيدة · ${purpose.poetCount.toLocaleString('ar')} شعراء</p>
      <p>التغطية: ${purpose.poemScopeCount.toLocaleString('ar')} بإشارة على مستوى القصيدة، و${purpose.selectionScopeCount.toLocaleString('ar')} بإشارة على مستوى اختيار المجموعة. الباقي غير مصنف، ولا تعني الإشارة اختياراً أن الغرض يصف النص كله.</p>
      ${purpose.reference ? `<p>${anchor(purpose.reference, 'مرجع عام للتصنيف')}</p>` : ''}</header>
      <form class="period-search" method="get" action="${escape(purposePath(purpose.slug))}">
        <label for="purpose-query">البحث في العنوان أو مطلع القصيدة أو الشاعر</label>
        <div><input id="purpose-query" type="search" name="q" maxlength="160" value="${escape(filters.q)}">
          <input type="search" name="poet" maxlength="160" aria-label="الشاعر" value="${escape(filters.poet)}">
          <input type="text" name="period" maxlength="40" aria-label="العصر الأدبي" value="${escape(filters.period)}">
          <input type="text" name="meter" maxlength="40" aria-label="البحر" value="${escape(filters.meter)}">
          <button type="submit" class="btn-lit btn-lit-primary">بحث</button></div>
        ${filtered ? anchor(purposePath(purpose.slug), 'مسح البحث') : ''}
      </form><section><h2>القصائد المنشورة</h2>${filtered ? `<p>عدد النتائج: ${results.total.toLocaleString('ar')}</p>` : ''}
      ${rows ? `<ul class="literary-list">${rows}</ul>` : '<p>لا توجد نتائج.</p>'}
      ${pagination(results, href)}</section></article>` });
}

function rhymeDirectory(site, rhymes) {
  const title = 'قوافي الشعر العربي';
  const summary = 'دليل محافظ لفهرسة الروي والقافية؛ الحرف الأخير ليس إثباتاً لحرف الروي.';
  const rows = rhymes.map(item => `<li><h2>${anchor(rhymePath(item.slug), item.arabicName)}</h2>
    <p lang="en" dir="ltr">${escape(item.transliteratedName)}</p>
    <p>${item.poemCount.toLocaleString('ar')} قصيدة موثقة</p><p>${escape(item.description)}</p></li>`).join('');
  return document(site, { title, summary, path: rhymesPath, trail: [['الديوان','/diwan'],[title]],
    entity: { '@type':'CollectionPage', name:title, url:site.origin+rhymesPath, inLanguage:'ar' },
    content: `<h1>${escape(title)}</h1><p>${escape(summary)}</p>
      <p>لا تُعرض أي نتيجة على أنها روي موثق ما لم توجد أدلة مستقلة. الفهرس الحالي يترك جميع الحروف بلا تصنيف موثق.</p>
      <ul class="literary-list">${rows}</ul>` });
}

function rhymePage(site, data, filters) {
  const { rhyme, poems: results } = data;
  const filtered = filters.q || filters.poet || filters.period || filters.meter || filters.purpose;
  const path = rhymePath(rhyme.slug, { page: filtered ? 1 : results.page, ...filters });
  const rows = results.poems.map(poem => `<li><h3>${anchor(poemPath(poem.id), poem.title || poem.openingSadr || 'قصيدة')}</h3>
    <p>${anchor(poetPath(poem.poetId), poem.poetName)} · ${status(poem)}</p></li>`).join('');
  const href = page => rhymePath(rhyme.slug, { page, ...filters });
  return document(site, { title: rhyme.arabicName, summary: description(rhyme.arabicName, rhyme.description), path,
    robots: filtered ? (site.indexable ? 'noindex,follow' : 'noindex,nofollow') : undefined,
    trail: [['الديوان','/diwan'],['القوافي',rhymesPath],[rhyme.arabicName]],
    content: `<article><header><h1>${escape(rhyme.arabicName)}</h1><p>${escape(rhyme.description)}</p>
      <p data-poem-count="${rhyme.poemCount}">${rhyme.poemCount.toLocaleString('ar')} قصيدة ذات تصنيف موثق</p>
      <p>هذا الفهرس لا يساوي بين الحرف المكتوب الأخير والروي، ولا يعرض نتائج استنتاجية غير متحققة.</p></header>
      <form class="period-search" method="get" action="${escape(rhymePath(rhyme.slug))}"><label for="rhyme-query">البحث والتصفية</label>
        <div><input id="rhyme-query" type="search" name="q" maxlength="160" value="${escape(filters.q)}">
        <input name="poet" maxlength="160" aria-label="الشاعر" value="${escape(filters.poet)}">
        <input name="period" maxlength="40" aria-label="العصر" value="${escape(filters.period)}">
        <input name="meter" maxlength="40" aria-label="البحر" value="${escape(filters.meter)}">
        <input name="purpose" maxlength="40" aria-label="الغرض" value="${escape(filters.purpose)}">
        <button type="submit" class="btn-lit btn-lit-primary">بحث</button></div>
      </form><section><h2>القصائد المنشورة</h2>${rows ? `<ul class="literary-list">${rows}</ul>` : '<p>لا توجد تصنيفات موثقة.</p>'}
      ${pagination(results, href)}</section></article>` });
}

function unavailablePage(site, message) {
  return document(site, { title: message, summary: message, trail: [['الديوان', '/diwan'], [message]],
    content: `<h1>${escape(message)}</h1><p>${anchor('/diwan', 'العودة إلى الديوان')}</p>` });
}

module.exports = { escape, poemPage, poetPage, libraryPage, periodDirectory, periodPage,
  collectionDirectory, collectionPage, meterDirectory, meterPage, purposeDirectory, purposePage, rhymeDirectory, rhymePage, unavailablePage };

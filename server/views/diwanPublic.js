const { poemPath, poetPath, libraryPath } = require('../lib/diwanPublicUrls');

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

function document(site, { title, summary, path, trail, entity, content, type = 'website' }) {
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
  ${site.indexable && path ? '' : '<meta name="robots" content="noindex,nofollow">'}
  ${url ? `<link rel="canonical" href="${escape(url)}">
  <meta property="og:url" content="${escape(url)}">` : ''}
  <meta property="og:type" content="${escape(type)}">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(summary)}">
  <meta property="og:site_name" content="ميدان الشعر">
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/diwan-public.css">
  ${graph ? `<script type="application/ld+json">${graph}</script>` : ''}
</head>
<body class="public-diwan">
  <header class="library-header">${anchor('/diwan', 'ديوان الشعر العربي')} ${anchor('/collection.html', 'البحث في الديوان')}</header>
  <main>
    <nav aria-label="مسار الصفحة"><ol class="library-crumbs">${trail.map(([name, href]) =>
      href ? `<li>${anchor(href, name)}</li>` : `<li aria-current="page">${escape(name)}</li>`).join('')}</ol></nav>
    ${content}
  </main>
</body>
</html>`;
}

function poemPage(site, { poem, verses, prevPoem, nextPoem }) {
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
        <dl>${label('نوع النص', status(poem))}${label('العصر', knownPeriod(poem))}${label('البحر بحسب المصدر', poem.sourceMeter)}</dl>
      </header>
      <ol class="public-poem" aria-label="أبيات القصيدة">${poemText}</ol>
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
  return document(site, {
    title, path, summary, type: 'profile', trail: [['الديوان', '/diwan'], [title]],
    entity: { '@type': 'ProfilePage', url: site.origin + path, name: title, mainEntity: {
      '@type': 'Person', '@id': site.origin + poetPath(poet.id) + '#poet', name: poet.name,
      ...(aliases.length && { alternateName: aliases })
    } },
    content: `<article><header><h1 id="poet">${escape(poet.name)}</h1>
      ${poet.transliteratedName ? `<p lang="en" dir="ltr">${escape(poet.transliteratedName)}</p>` : ''}
      <dl>${label('العصر', knownPeriod(poet))}${label('أسماء أخرى', aliases.join('، '))}</dl>
      ${poet.canonicalIdentity ? `<p>ملف مرتبط للشاعر: ${anchor(poetPath(poet.canonicalIdentity.id), poet.canonicalIdentity.name)}</p>` : ''}
    </header>
    ${poet.biography ? `<section><h2>نبذة عن الشاعر</h2><p class="literary-biography">${escape(poet.biography)}</p></section>` : ''}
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
    content: `<h1>${escape(title)}</h1><ul class="literary-list">${poets}</ul>${pagination(data, libraryPath)}` });
}

function unavailablePage(site, message) {
  return document(site, { title: message, summary: message, trail: [['الديوان', '/diwan'], [message]],
    content: `<h1>${escape(message)}</h1><p>${anchor('/diwan', 'العودة إلى الديوان')}</p>` });
}

module.exports = { escape, poemPage, poetPage, libraryPage, unavailablePage };

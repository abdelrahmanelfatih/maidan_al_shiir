const fs = require('fs');
const path = require('path');

const OUT_PATH = path.join(__dirname, '..', 'data', 'corpus', 'wikisource-classical.json');

const TARGET_POEMS = [
  { slug: 'imru-al-qais-muallaqa', page: 'معلقة امرئ القيس', poet: 'امرؤ القيس', translit: "Imru' al-Qais", period: 'pre_islamic', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'tarafa-muallaqa', page: 'معلقة طرفة بن العبد', poet: 'طرفة بن العبد', translit: 'Tarafa ibn al-Abd', period: 'pre_islamic', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'zuhayr-muallaqa', page: 'معلقة زهير بن أبي سلمى', poet: 'زهير بن أبي سُلمى', translit: 'Zuhayr ibn Abi Sulma', period: 'pre_islamic', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'labid-muallaqa', page: 'معلقة لبيد بن ربيعة', poet: 'لبيد بن ربيعة', translit: 'Labid ibn Rabia', period: 'pre_islamic', bahr: 'بحر الكامل', completeness: 'complete' },
  { slug: 'amr-ibn-kulthum-muallaqa', page: 'معلقة عمرو بن كلثوم', poet: 'عمرو بن كلثوم', translit: 'Amr ibn Kulthum', period: 'pre_islamic', bahr: 'بحر الوافر', completeness: 'complete' },
  { slug: 'antara-muallaqa', page: 'معلقة عنترة بن شداد', poet: 'عنترة بن شداد', translit: 'Antara ibn Shaddad', period: 'pre_islamic', bahr: 'بحر الكامل', completeness: 'complete' },
  { slug: 'al-harith-muallaqa', page: 'معلقة الحارث بن حلزة', poet: 'الحارث بن حلزة', translit: 'Al-Harith ibn Hilliza', period: 'pre_islamic', bahr: 'بحر الخفيف', completeness: 'complete' },
  { slug: 'shanfara-lamiyyat-al-arab', page: 'لامية العرب', poet: 'الشنفرى', translit: 'Al-Shanfara', period: 'pre_islamic', bahr: 'بحر الطويل', completeness: 'complete' },

  // المتنبي
  { slug: 'mutanabbi-wa-harra-qalbah', page: 'وا حر قلباه ممن قلبه شبم', poet: 'المتنبي', translit: 'Al-Mutanabbi', period: 'abbasid', bahr: 'بحر البسيط', completeness: 'complete' },
  { slug: 'mutanabbi-ala-qadr-ahl-al-azm', page: 'على قدر أهل العزم تأتي العزائم', poet: 'المتنبي', translit: 'Al-Mutanabbi', period: 'abbasid', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'mutanabbi-araq-ala-araq', page: 'أرق على أرق ومثلي يأرق', poet: 'المتنبي', translit: 'Al-Mutanabbi', period: 'abbasid', bahr: 'بحر الكامل', completeness: 'complete' },
  { slug: 'mutanabbi-eid-bi-ayyati-hal', page: 'عيد بأية حال عدت يا عيد', poet: 'المتنبي', translit: 'Al-Mutanabbi', period: 'abbasid', bahr: 'بحر البسيط', completeness: 'complete' },

  // أبو تمام والبحتري والمعري والشافعي
  { slug: 'abu-tammam-al-sayf-asdaqu', page: 'السيف أصدق إنباء من الكتب', poet: 'أبو تمام', translit: 'Abu Tammam', period: 'abbasid', bahr: 'بحر البسيط', completeness: 'complete' },
  { slug: 'buhturi-ataka-al-rabi', page: 'أتاك الربيع الطلق يختال ضاحكا', poet: 'البحتري', translit: 'Al-Buhturi', period: 'abbasid', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'maarri-ghayru-mujdin', page: 'غير مجد في ملتي واعتقادي', poet: 'أبو العلاء المعري', translit: "Abu al-Ala' al-Ma'arri", period: 'abbasid', bahr: 'بحر الخفيف', completeness: 'complete' },
  { slug: 'shafii-da-al-ayyam', page: 'دع الأيام تفعل ما تشاء', poet: 'الشافعي', translit: 'Al-Shafi’i', period: 'abbasid', bahr: 'بحر الوافر', completeness: 'complete' },

  // الأندلسي وصدر الإسلام والحديث
  { slug: 'ibn-zaydun-adha-al-tanai', page: 'أضحى التنائي بديلا من تدانينا', poet: 'ابن زيدون', translit: 'Ibn Zaydun', period: 'andalusian', bahr: 'بحر البسيط', completeness: 'complete' },
  { slug: 'ibn-al-khatib-jadaka-al-ghayth', page: 'جادك الغيث إذا الغيث همى', poet: 'لسان الدين ابن الخطيب', translit: 'Lisan al-Din ibn al-Khatib', period: 'andalusian', bahr: 'بحر الرمل', completeness: 'complete' },
  { slug: 'kaab-ibn-zuhayr-banat-suad', page: 'بانت سعاد فقلبي اليوم متبول', poet: 'كعب بن زهير', translit: "Ka'b ibn Zuhayr", period: 'islamic', bahr: 'بحر البسيط', completeness: 'complete' },
  { slug: 'shabbi-nashid-al-jabbar', page: 'أبو القاسم الشابي - نشيد الجبار', poet: 'أبو القاسم الشابي', translit: 'Abu al-Qasim al-Shabbi', period: 'modern', bahr: 'بحر المتقارب', completeness: 'complete' },
  { slug: 'shabbi-tunis-al-jamila', page: 'أبو القاسم الشابي - تونس الجميلة', poet: 'أبو القاسم الشابي', translit: 'Abu al-Qasim al-Shabbi', period: 'modern', bahr: null, completeness: 'complete' },
  { slug: 'mutanabbi-ma-kullu-ma-yatamanna', page: 'الرأي قبل شجاعة الشجعان', poet: 'المتنبي', translit: 'Al-Mutanabbi', period: 'abbasid', bahr: 'بحر الكامل', completeness: 'complete' },
  { slug: 'mutanabbi-li-kulli-imriin', page: 'لكل امرئ من دهره ما تعودا', poet: 'المتنبي', translit: 'Al-Mutanabbi', period: 'abbasid', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'imru-al-qais-ala-im-sabahan', page: 'ألا عم صباحا أيها الطلل البالي', poet: 'امرؤ القيس', translit: "Imru' al-Qais", period: 'pre_islamic', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'al-asha-waddi-hurayra', page: 'ودع هريرة إن الركب مرتحل', poet: 'الأعشى', translit: "Al-A'sha", period: 'pre_islamic', bahr: 'بحر البسيط', completeness: 'complete' },
  { slug: 'abu-firas-arak-asi-al-dam', page: 'أراك عصي الدمع شيمتك الصبر', poet: 'أبو فراس الحمداني', translit: 'Abu Firas al-Hamdani', period: 'abbasid', bahr: 'بحر الطويل', completeness: 'complete' },
  { slug: 'al-rida-al-shafii-yatadakkar', page: 'إذا المرء لم يدنس من اللؤم عرضه', poet: 'السموأل', translit: 'Al-Samaw’al', period: 'pre_islamic', bahr: 'بحر الطويل', completeness: 'complete' }
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function cleanText(text) {
  return String(text || '')
    .replace(/ـ+/g, '') // remove decorative kashida elongation used for alignment
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAbyatWikitext(wikitext) {
  const verses = [];
  // 1. Match {{أبيات|...}} or {{شعر|...}} blocks
  const blockRegex = /\{\{(?:أبيات|شعر)\s*\|([\s\S]*?)\}\}/g;
  let match;
  while ((match = blockRegex.exec(wikitext)) !== null) {
    const inner = match[1];
    const lines = inner.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('|')) continue;
      if (line.includes('\\\\')) {
        const [rawSadr, ...rest] = line.split('\\\\');
        const sadr = cleanText(rawSadr);
        const ajuz = cleanText(rest.join(' '));
        if (sadr && ajuz) {
          verses.push({ sadr, ajuz });
        }
      } else if (line.includes('===')) {
        const [rawSadr, ...rest] = line.split('===');
        const sadr = cleanText(rawSadr);
        const ajuz = cleanText(rest.join(' '));
        if (sadr && ajuz) {
          verses.push({ sadr, ajuz });
        }
      }
    }
  }
  if (verses.length > 0) return verses;

  // 2. Match {{بيت|صدر|عجز}} templates
  const baytRegex = /\{\{بيت\s*\|([^|}]+)\|([^}]+)\}\}/g;
  while ((match = baytRegex.exec(wikitext)) !== null) {
    const sadr = cleanText(match[1]);
    const ajuz = cleanText(match[2]);
    if (sadr && ajuz) {
      verses.push({ sadr, ajuz });
    }
  }
  if (verses.length > 0) return verses;

  // 3. Match MediaWiki table rows: |sadr || ajuz
  for (const rawLine of wikitext.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('|') && !line.startsWith('|-') && !line.startsWith('|}') && line.includes('||')) {
      const [rawSadr, ...rest] = line.slice(1).split('||');
      const sadr = cleanText(rawSadr);
      const ajuz = cleanText(rest.join(' '));
      if (sadr && ajuz) {
        verses.push({ sadr, ajuz });
      }
    }
  }
  return verses;
}

async function fetchPage(title, attempt = 1) {
  const url = `https://ar.wikisource.org/w/api.php?action=parse&page=${encodeURIComponent(title)}&redirects=1&prop=wikitext|displaytitle&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'MaidanAlShiir/1.0 (academic Arabic poetry corpus builder)' }
  });
  if (res.status === 429 && attempt <= 3) {
    await sleep(6000 * attempt);
    return fetchPage(title, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) return null;
  const wikitext = data.parse?.wikitext?.['*'] || '';
  const resolvedTitle = data.parse?.title || title;
  return { wikitext, resolvedTitle };
}

(async () => {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  let existing = [];
  if (fs.existsSync(OUT_PATH)) {
    try { existing = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8')).poems || []; } catch {}
  }
  const existingMap = new Map(existing.map(p => [p.corpusSlug, p]));
  const poems = [...existing];
  const skipped = [];

  for (const item of TARGET_POEMS) {
    if (existingMap.has(item.slug)) {
      console.log(`CACHED: ${item.slug} (${existingMap.get(item.slug).verses.length} verses)`);
      continue;
    }
    await sleep(2200);
    try {
      const fetched = await fetchPage(item.page);
      if (!fetched) {
        skipped.push({ slug: item.slug, page: item.page, reason: 'not_found' });
        continue;
      }
      const verses = parseAbyatWikitext(fetched.wikitext);
      if (verses.length < 3) {
        skipped.push({ slug: item.slug, page: fetched.resolvedTitle, reason: `too_few_parsed_verses (${verses.length})` });
        continue;
      }
      const sourceUrl = `https://ar.wikisource.org/wiki/${encodeURIComponent(fetched.resolvedTitle.replace(/ /g, '_'))}`;
      poems.push({
        corpusSlug: item.slug,
        title: fetched.resolvedTitle,
        poet: item.poet,
        poetTransliteration: item.translit,
        literaryPeriod: item.period,
        bahr: item.bahr,
        completenessStatus: item.completeness,
        sourceName: 'Arabic Wikisource (ويكي مصدر)',
        sourceUrl,
        sourceEdition: 'Wikisource community digital edition',
        reusePermission: 'CC-BY-SA-4.0 / Public Domain historical text',
        provenanceStatus: 'dataset_import',
        copyrightStatus: 'public_domain',
        verses: verses.map((v, idx) => ({
          verseOrder: idx + 1,
          sadr: v.sadr,
          ajuz: v.ajuz
        }))
      });
      console.log(`OK: ${item.slug} (${verses.length} verses)`);
    } catch (err) {
      skipped.push({ slug: item.slug, page: item.page, reason: err.message });
      console.error(`ERR: ${item.slug} -> ${err.message}`);
    }
  }

  const output = {
    source: {
      name: 'Arabic Wikisource (ويكي مصدر)',
      url: 'https://ar.wikisource.org',
      license: 'CC-BY-SA-4.0 / Public Domain historical text',
      fetchedAt: new Date().toISOString()
    },
    poems,
    skipped
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2), 'utf8');
  console.log(`\nSaved ${poems.length} poems (${poems.reduce((s, p) => s + p.verses.length, 0)} verses). Skipped: ${skipped.length}`);
  if (skipped.length) console.log('Skipped details:', skipped);
})();

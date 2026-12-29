const { normalizeText } = require('./textSearch');

// The directory taxonomy is deliberately independent of verse-level bahr_id
// values. A poem enters a classical meter page only when poem_meter_evidence
// contains a source-backed witness for that poem.
const METER_TAXONOMY = [
  ['tawil', 'الطويل', 'al-Tawil'], ['madid', 'المديد', 'al-Madid'],
  ['basit', 'البسيط', 'al-Basit'], ['wafir', 'الوافر', 'al-Wafir'],
  ['kamil', 'الكامل', 'al-Kamil'], ['hazaj', 'الهزج', 'al-Hazaj'],
  ['rajaz', 'الرجز', 'al-Rajaz'], ['ramal', 'الرمل', 'al-Ramal'],
  ['sari', 'السريع', 'al-Sari'], ['munsarih', 'المنسرح', 'al-Munsarih'],
  ['khafif', 'الخفيف', 'al-Khafif'], ['mudari', 'المضارع', 'al-Mudari'],
  ['muqtadab', 'المقتضب', 'al-Muqtadab'], ['mujtath', 'المجتث', 'al-Mujtath'],
  ['mutaqarib', 'المتقارب', 'al-Mutaqarib'], ['mutadarik', 'المتدارك', 'al-Mutadarik']
].map(([slug, arabicName, transliteratedName], index) => ({
  slug, arabicName, transliteratedName, displayOrder: index + 1,
  description: `بحر خليلي من البحور العربية الستة عشر؛ تعرض هذه الصفحة الشواهد المنشورة ذات التسمية المصدرية الموثقة في الديوان، ولا تدّعي تحقق كل بيت بالعروض.`,
  reference: 'https://ar.wikipedia.org/wiki/علم_العروض'
}));

const bySlug = new Map(METER_TAXONOMY.map(meter => [meter.slug, meter]));
const aliases = new Map();
for (const meter of METER_TAXONOMY) {
  for (const label of [meter.arabicName, `بحر ${meter.arabicName}`, meter.transliteratedName,
    meter.transliteratedName.replace(/^al-/, '')]) {
    aliases.set(normalizeText(label).replace(/^بحر\s*/u, '').replace(/^ال/u, ''), meter.slug);
  }
}
// Common labels found in OpenITI headings. These are normalization aliases,
// not new evidence and do not erase the original source_label.
for (const [label, slug] of [
  ['مخلع البسيط', 'basit'], ['كامل احذ', 'kamil'], ['البسيط المجزوء', 'basit'],
  ['الرجز المجزوء', 'rajaz'], ['الرجز المشطور', 'rajaz'], ['الرجز المنهوك', 'rajaz']
]) aliases.set(normalizeText(label).replace(/^ال/u, ''), slug);

function meterBySlug(slug) { return bySlug.get(String(slug || '').toLowerCase()) || null; }

function normalizeMeterLabel(label) {
  if (label === null || label === undefined || String(label).trim() === '') return null;
  const normalized = normalizeText(String(label)).replace(/^بحر\s*/u, '').replace(/^ال/u, '');
  if (aliases.has(normalized)) return aliases.get(normalized);
  const match = METER_TAXONOMY.find(meter => {
    const arabic = normalizeText(meter.arabicName).replace(/^ال/u, '');
    const latin = normalizeText(meter.transliteratedName);
    return normalized.includes(arabic) || normalized.toLowerCase().includes(latin.toLowerCase());
  });
  return match ? match.slug : null;
}

module.exports = { METER_TAXONOMY, meterBySlug, normalizeMeterLabel };

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { importCorpusDataset } = require('./import-corpus');
const { getPool, closePool } = require('./pool');
const { normalizeText } = require('../lib/textSearch');

const source = {
  slug: 'bayanat-arwikisource-core-20261001',
  name: 'ويكي مصدر العربية — Bayanat Labs',
  url: 'https://huggingface.co/datasets/Bayanat-Labs/arabic-wikisource-pd',
  attribution: 'Arabic Wikisource contributors (page history), Bayanat Labs, Wikidata',
  license: 'CC BY-SA 4.0 transcription and layout; CC BY 4.0 computed fields; Wikidata CC0',
  notes: 'works-pd-core 2026-10-01, all-died-by-1955. Verse lines split at source tabs.'
};

// Approximate literary period where Wikisource supplies only a death year.
function period(author, year) {
  if (/الأندلسي|الغرناطي|البلنسي|ابن عبد ربه|ابن زيدون|ابن خفاجة|ابن زمرك|ابن هانئ|ابن شُهيد|ابن حمديس|ابن دراج|ابن دارج|ابن عربي|عبد الرحمن الداخل|ولادة بنت المستكفي|المعتمد بن عباد|أبو البقاء الرندي|لسان الدين بن الخطيب|أبو إسحاق الإلبيري|الشاطبي|الششتري/.test(author)) return 'andalusian';
  if (/أعشى قيس|بشر بن أبي خازم|الخرنق بنت بدر|أوس بن حجر|أبو طالب بن عبد المطلب/.test(author)) return 'pre_islamic';
  if (year <= 622) return 'pre_islamic';
  if (year <= 675) return 'islamic';
  if (year <= 750) return 'umayyad';
  if (year <= 1258) return 'abbasid';
  if (year <= 1517) return 'mamluk';
  if (year < 1850) return 'ottoman';
  return year <= 1932 ? 'nahda' : 'modern';
}

function adapt(row) {
  if (!/^arwikisource-\d+$/.test(row.key) || !row.url.startsWith('https://ar.wikisource.org/wiki/') ||
      !row.revision || !row.year || row.year > 1955) throw new Error('Invalid Bayanat metadata');
  const { title, author, year, qid, revision, history } = row;
  return {
    corpusSlug: 'bayanat-' + row.key, title, poet: author, literaryPeriod: period(author, year),
    sourceName: source.name, sourceUrl: row.url, sourceEdition: 'Bayanat Labs works-pd-core 2026-10-01',
    reusePermission: 'CC BY-SA 4.0', copyrightStatus: 'licensed', provenanceStatus: 'dataset_import',
    attributionNotes: JSON.stringify({ title, author, year, qid, revision, history, license: source.license }),
    completenessStatus: row.complete ? 'complete' : 'excerpt',
    verses: row.lines.map(line => {
      const [sadr, ajuz, extra] = line.split('\t');
      if (!sadr || !ajuz || extra !== undefined) throw new Error('Invalid bayt in ' + row.key);
      return { sadr, ajuz };
    })
  };
}

function opening(text) {
  return normalizeText(text).replace(/[^\p{L}]/gu, '');
}

async function run() {
  const { rows } = await getPool().query(
    'SELECT p.corpus_slug, p.source_url, v.text FROM poems p JOIN verses v ON v.poem_id=p.id AND v.verse_order=1 WHERE p.corpus_slug IS NOT NULL'
  );
  const urls = new Set(rows.map(r => r.source_url));
  const openings = new Set(rows.map(r => opening(r.text)));
  const groups = new Set();
  const poems = [];
  const input = fs.createReadStream(path.join(__dirname, '../data/corpus/raw/bayanat.jsonl'));
  for await (const line of readline.createInterface({ input })) {
    const row = JSON.parse(line);
    const first = opening(row.lines[0]);
    const duplicate = urls.has(row.url) || openings.has(first) || (row.group && groups.has(row.group));
    if (row.group) groups.add(row.group);
    if (duplicate) continue;
    urls.add(row.url);
    openings.add(first);
    poems.push(adapt(row));
  }
  const result = await importCorpusDataset({ source, poems }, {
    batchSize: 200,
    onProgress({ batch, totalBatches, poemsInserted, versesInserted }) {
      if (batch % 20 === 0) console.log({ batch, totalBatches, poemsInserted, versesInserted });
    }
  });
  console.log(result);
  if (result.invalidRecordsCount) process.exitCode = 1;
}

module.exports = { adapt, opening, period };
if (require.main === module) run().catch(err => {
  console.error(err.message);
  process.exitCode = 1;
}).finally(closePool);

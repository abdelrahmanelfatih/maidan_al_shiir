const { withTransaction, closePool } = require('./pool');
const { assertAdminTarget } = require('./config');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');

const facsimile = 'https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf';
const pilot = {
  id: 'd25520f3-99fa-49d0-ad42-938555e6b303',
  slug: 'muallaqat-al-zawzani',
  name: 'المعلقات السبع في شرح الزوزني',
  attribution: 'الشارح: أبو عبد الله الحسين بن أحمد الزوزني',
  edition: 'شرح المعلقات السبع، طبعة دار سعادت، ١٣٢٥هـ؛ نسخة الجامعة الأميركية في بيروت ضمن المجموعات العربية على الإنترنت',
  introduction: 'يعتمد هذا الفهرس ترتيب القصائد السبع في شرح الزوزني بحسب الطبعة المصوّرة. تربط المجموعة القصائد بنصوصها المتاحة في الديوان؛ وقد تختلف رواية النص المعروض عن رواية الشرح.',
  reference: 'https://sites.dlib.nyu.edu/viewer/books/aub_aco000179/display?lang=ar',
  contents: facsimile + '#page=126',
  documentedCount: 7,
  members: [
    {
      position: 3, slug: 'zuhayr-muallaqa', source: 'arabic-wikisource',
      edition: 'Wikisource community digital edition', verseCount: 61,
      opener: 'ودار لها بالرقمتين كانها مراجيع وشم في نواشر معصم',
      memberForm: 'complete', witnessForm: 'excerpt',
      reference: facsimile + '#page=57', locator: 'المعلقة الثالثة، ص ٤٩ في الطبعة المصوّرة',
      comparison: 'https://app.turath.io/book/11253?page=143',
      evidence: 'يوافق أول بيت محفوظ في نص الديوان البيت الثاني في الشرح، بعد مطلع أم أوفى.',
      notes: 'النص المتاح في الديوان لا يتضمن البيت الأول من هذه الرواية.'
    },
    {
      position: 7, slug: 'bayanat-arwikisource-64285', source: 'bayanat-arwikisource-core-20261001',
      edition: 'Bayanat Labs works-pd-core 2026-10-01', verseCount: 85, revision: '436147',
      opener: 'اذنتنا ببينها اسماء رب ثاو يمل منه الثواء',
      memberForm: 'complete', witnessForm: 'complete',
      reference: facsimile + '#page=115', locator: 'المعلقة السابعة، ص ١٠٧ في الطبعة المصوّرة',
      comparison: 'https://turath.io/book/11253?page=290',
      evidence: 'طابق المطلع شاهد الشرح، وثُبّت النص المتاح بمراجعة ويكي مصدر رقم ٤٣٦١٤٧.',
      notes: 'نص كامل بحسب فهرسة النسخة المتاحة في الديوان، لا تفريغٌ للطبعة المصوّرة.'
    }
  ]
};

async function seedCollections() {
  return withTransaction(async client => {
    await assertAdminTarget(client);
    await client.query(`
      INSERT INTO literary_collections (id, slug, name_ar, kind, publication_status, attribution,
        edition, introduction, reference_url, contents_url, documented_count)
      VALUES ($1,$2,$3,'historical_collection','published',$4,$5,$6,$7,$8,$9)
      ON CONFLICT (slug) DO NOTHING
    `, [pilot.id, pilot.slug, pilot.name, pilot.attribution, pilot.edition, pilot.introduction,
      pilot.reference, pilot.contents, pilot.documentedCount]);
    const { rows: [saved] } = await client.query('SELECT id FROM literary_collections WHERE slug = $1', [pilot.slug]);
    if (saved.id !== pilot.id) throw new Error('Pilot slug is already assigned to a different collection.');

    const report = [];
    for (const member of pilot.members) {
      const { rows: [poem] } = await client.query(`
        SELECT p.id, p.source_id FROM poems p
        JOIN sources s ON s.id = p.source_id
        JOIN verses v ON v.poem_id = p.id AND v.verse_order = 1
        WHERE p.corpus_slug = $1 AND s.slug = $2 AND p.source_edition = $3
          AND p.verse_count = $4 AND v.normalized_text = $5
          AND ($6::text IS NULL OR (CASE WHEN s.slug = 'bayanat-arwikisource-core-20261001'
                THEN p.notes::jsonb ->> 'revision' END) = $6)
          AND ${PUBLIC_POEM_ELIGIBILITY_SQL}
      `, [member.slug, member.source, member.edition, member.verseCount, member.opener, member.revision ?? null]);
      if (!poem) {
        report.push({ position: member.position, result: 'witness unavailable or does not match review' });
        continue;
      }
      const result = await client.query(`
        INSERT INTO literary_collection_members (collection_id, poem_id, source_id, position, member_form,
          witness_form, verification_status, reference_url, source_locator, comparison_url, evidence, notes, verified_at)
        VALUES ($1,$2,$3,$4,$5,$6,'verified',$7,$8,$9,$10,$11,now())
        ON CONFLICT DO NOTHING
      `, [saved.id, poem.id, poem.source_id, member.position, member.memberForm, member.witnessForm,
        member.reference, member.locator, member.comparison, member.evidence, member.notes]);
      report.push({ position: member.position, result: result.rowCount ? 'verified relationship added' : 'existing relationship preserved' });
    }
    return report;
  });
}

if (require.main === module) {
  require('dotenv').config();
  seedCollections()
    .then(report => console.log(JSON.stringify(report, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { pilot, seedCollections };

const { withTransaction, closePool } = require('./pool');
const { assertAdminTarget } = require('./config');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');

const id = '973855f9-a5df-4591-94cc-e5754e1c811f';
const slug = 'hamasa-al-marzuqi';
const edition = 'شرح ديوان الحماسة للمرزوقي، تحقيق غريد الشيخ، دار الكتب العلمية، ط١، ١٤٢٤هـ / ٢٠٠٣م';
const reference = 'https://shamela.ws/book/26536';
const chapters = [
  [1, 'باب الحماسة', 1],
  [2, 'باب المراثي', 534],
  [3, 'باب الأدب', 760]
];

// These are review signatures of existing Diwan text, not transcriptions of
// the anthology. Each range includes only contiguous, individually compared bayts.
const witnesses = [
  {
    chapter: 1, slug: 'bayanat-arwikisource-69365', revision: '441327', verseCount: 2,
    page: 463, locator: 'ص ٤٨٤، وقال قطري بن الفجاءة',
    evidence: 'البيتان بين نسبة المقطوعة إلى قطري وعنوان مقطوعة درّاج التالية؛ يقابلهما النص المتاح كاملًا.',
    verses: [
      'الا ايها الباغي البراز تقربن اساقك بالموت الذعاف المقشبا',
      'فما في تساقي الموت في الحرب سبة علي شاربيه فاسقني منه واشربا'
    ]
  },
  {
    chapter: 2, slug: 'bayanat-arwikisource-96039', revision: '468209', verseCount: 3,
    page: 551, continuation: 552, locator: 'ص ٥٧٢–٥٧٣، وقال محمد بن بشير الخارجي',
    evidence: 'ثلاثة أبيات متتابعة تنتهي قبل مقطوعة «وقال أيضًا»، مع اختلاف يسير في رسم الشاهد الرقمي.',
    verses: [
      'نعم الفتي فجعت به اخوانه يوم البقيع حوادث الايام',
      'سهل الفناء اذا حللت ببابه طلق اليدين مؤدب الخدام',
      'واذا رايت شقيقه وصديقه لم تدرايهما ذوو الارحام'
    ]
  },
  {
    chapter: 3, slug: 'bayanat-arwikisource-69116', revision: '441081', verseCount: 6,
    page: 846, continuation: 847, locator: 'ص ٨٦٩–٨٧٠، وقال الصمّة بن عبد الله القشيري',
    firstVerse: 1, editionAttribution: 'الصمّة بن عبد الله القشيري',
    evidence: 'تقابل المقطوعةُ الأبياتَ ١–٥ من شاهد الديوان بالترتيب، مع فروق لفظية. لا يدخل البيت السادس في المقتطف.',
    notes: 'النسبة مختلفة بين المصدرين. الرابط للمقابلة النصية ولا يرجّح نسبةً على أخرى.',
    verses: [
      'اقول لصاحبي والعيس تهوي بنا بين المنيفة فالضمار',
      'تمتع من شميم عرار نجد فما بعد العشية من عرار',
      'الا حبذا نفحات نجد وريا روضه غب القطار',
      'واهلك اذ يحل الحي نجدا وانت علي زمانك غير زار',
      'شهور ينقضين وما شعرنا بانصاف لهن ولا سرار'
    ]
  }
];

async function seedHamasa() {
  return withTransaction(async client => {
    await assertAdminTarget(client);
    await client.query(`
      INSERT INTO literary_collections
        (id, slug, name_ar, kind, publication_status, attribution, edition, introduction,
         reference_url, contents_url, documented_count, coverage_note)
      VALUES ($1, $2, 'حماسة أبي تمام في شرح المرزوقي', 'anthology', 'published',
        'الاختيار: أبو تمام حبيب بن أوس الطائي؛ الشرح: أبو علي المرزوقي', $3,
        'اختار أبو تمام هذه الأشعار ورتّب الحماسة في أبواب. تتبع هذه الصفحة ترتيب الشواهد في شرح المرزوقي، وتربطها بنصوص الديوان من غير أن تقدّمها على أنها تفريغ للطبعة.',
        $4, $4, $5, 'عيّنة موثّقة من ثلاثة أبواب في الكتاب، وليست فهرسًا كاملًا للحماسة.')
      ON CONFLICT (slug) DO NOTHING`, [id, slug, edition, reference, witnesses.length]);
    const { rows: [saved] } = await client.query('SELECT id FROM literary_collections WHERE slug = $1', [slug]);
    if (saved.id !== id) throw new Error('Hamasa slug is assigned to a different collection.');

    for (const [ordinal, name, page] of chapters) {
      await client.query(`INSERT INTO literary_collection_chapters (collection_id, ordinal, name_ar, reference_url)
        VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [id, ordinal, name, reference + '/' + page]);
    }

    const report = [];
    for (const [index, witness] of witnesses.entries()) {
      const first = witness.firstVerse ?? 1;
      const last = first + witness.verses.length - 1;
      const { rows: [poem] } = await client.query(`
        SELECT p.id, p.source_id, p.completeness_status,
          ARRAY(SELECT v.normalized_text FROM verses v WHERE v.poem_id = p.id
            AND v.verse_order BETWEEN $4 AND $5 ORDER BY v.verse_order) AS passage
        FROM poems p JOIN sources s ON s.id = p.source_id
        WHERE p.corpus_slug = $1 AND p.verse_count = $2
          AND s.slug = 'bayanat-arwikisource-core-20261001'
          AND p.source_edition = 'Bayanat Labs works-pd-core 2026-10-01'
          AND CASE WHEN s.slug = 'bayanat-arwikisource-core-20261001' THEN p.notes::jsonb->>'revision' END = $3
          AND ${PUBLIC_POEM_ELIGIBILITY_SQL}`,
      [witness.slug, witness.verseCount, witness.revision, first, last]);
      if (!poem || poem.passage.length !== witness.verses.length ||
          poem.passage.some((line, verse) => line !== witness.verses[verse])) {
        report.push({ chapter: witness.chapter, result: 'witness unavailable or changed since review' });
        continue;
      }
      const result = await client.query(`
        INSERT INTO literary_collection_members
          (collection_id, poem_id, source_id, position, chapter_ordinal, member_form, witness_form,
           first_verse, last_verse, edition_attribution, verification_status,
           reference_url, source_locator, comparison_url, evidence, notes, verified_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'verified',$11,$12,$13,$14,$15,now())
        ON CONFLICT DO NOTHING`,
      [id, poem.id, poem.source_id, index + 1, witness.chapter, witness.firstVerse ? 'excerpt' : 'complete',
        poem.completeness_status, witness.firstVerse ?? null, witness.firstVerse ? last : null,
        witness.editionAttribution ?? null, reference + '/' + witness.page, witness.locator,
        witness.continuation ? reference + '/' + witness.continuation : null, witness.evidence, witness.notes ?? null]);
      report.push({ chapter: witness.chapter, result: result.rowCount ? 'verified relationship added' : 'existing relationship preserved' });
    }
    return report;
  });
}

if (require.main === module) {
  require('dotenv').config();
  seedHamasa()
    .then(report => console.log(JSON.stringify(report, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { seedHamasa };

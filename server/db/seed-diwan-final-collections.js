const { createHash } = require('node:crypto');
const { withTransaction, closePool } = require('./pool');
const { assertAdminTarget } = require('./config');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');

const khansaVersion = '0024TumadirBinCamrKhansa.Diwan.JK007532-ara1';
const khansaSource = 'openiti-0024tumadirbincamrkhansa-diwan-jk007532-ara1';
const khansaReference = 'https://github.com/OpenITI/0025AH/blob/master/data/0024TumadirBinCamrKhansa/0024TumadirBinCamrKhansa.Diwan/' + khansaVersion;
const mufaddaliyyatReference = 'https://www.islamarchive.cc/ketab_content/5431/p-35';

const collections = [
  {
    id: 'db66bd48-c44c-40f6-b8e7-b297b1596542',
    slug: 'mufaddaliyyat-shakir-harun', name: 'المفضليات بتحقيق شاكر وهارون', kind: 'anthology',
    attribution: 'الاختيار: المفضّل الضبّي؛ التحقيق والشرح: أحمد محمد شاكر وعبد السلام محمد هارون',
    edition: 'المفضليات، دار المعارف، القاهرة، الطبعة السادسة',
    reference: mufaddaliyyatReference,
    introduction: 'مختارات المفضّل الضبّي بترتيبها في طبعة شاكر وهارون. ترتبط مواضع الطبعة بشواهد الديوان، ولا تُعرض هذه الشواهد بوصفها تفريغًا للطبعة.',
    coverage: 'عيّنة موثّقة من المفضليات؛ لا تمثّل فهرس الكتاب كاملًا.',
    source: 'bayanat-arwikisource-core-20261001',
    witnessEdition: 'Bayanat Labs works-pd-core 2026-10-01',
    members: [
      {
        position: 11, slug: 'bayanat-arwikisource-65472', revision: '437417', count: 26,
        fingerprint: 'c28da4f807af2e17fe3184180191251ef04e8ac39b89fd05059b6ccf413577d6',
        reference: 'https://mizanalarab.com/bab/3200011', locator: 'المفضلية ١١، المسيّب بن علس، ص ٦٠–٦٣',
        evidence: 'تطابق المطلع وتسلسل أبيات من وسط القصيدة وخاتمتها في الشاهدين؛ النص المرتبط رواية ويكي مصدر.'
      },
      {
        position: 119, slug: 'bayanat-arwikisource-64804', revision: '436677', count: 39,
        fingerprint: '980b4fb358f61ae01d8c3aa2813c0667e74681e68c5c330f36a38a3f9ee624d4',
        reference: 'https://khzanah.com/books/6904?pageIndex=98', locator: 'المفضلية ١١٩، علقمة بن عبدة، ابتداءً من ص ٣٩١',
        witnessForm: 'excerpt',
        evidence: 'تطابق المطلع وأبيات من الخاتمة يثبت صلة النص بالقصيدة. شاهد الديوان أقصر من نصّ الطبعة، ولا يشكّل نطاقًا متصلًا مطابقًا لها.',
        notes: 'المتاح من رواية أخرى؛ يظهر هنا بوصفه شاهدًا جزئيًا بالنسبة إلى الطبعة.'
      }
    ]
  },
  {
    id: '98d5eca4-0979-4612-bc58-1661ce460d62',
    slug: 'al-khansa-diwan-jk007532', name: 'ديوان الخنساء — رواية OpenITI JK007532', kind: 'collected_works',
    attribution: 'تماضر بنت عمرو، الخنساء',
    edition: 'OpenITI، النسخة الرقمية JK007532-ara1؛ إصدار البيانات الوصفية 2025-1-9',
    reference: khansaReference,
    introduction: 'مختارات من نسخة رقمية محدّدة من ديوان الخنساء، مرتّبة حسب مواضعها في ملف المصدر. لا يشمل الفهرس كل ما نُسب إلى الخنساء في الديوان.',
    coverage: 'يغطي الفهرس ثلاثة نصوص تحقّقنا من مواضعها في الملف، لا جميع نصوص النسخة الرقمية.',
    source: khansaSource,
    witnessEdition: 'OpenITI version ' + khansaVersion + '; metadata release 2025-1-9',
    members: [
      [39, 53, 11, 'a1fcd13fa72f19ca2e9d4a26489371552bfd3f7b8f6517837f0dce4dba6d394b'],
      [54, 63, 9, '4527e9ea0897f8f2faaf2a39bcc2391da4c264ecc19e4196d06ac08f2390dd4c'],
      [64, 71, 7, '7b10d1af80ed404b8a10782943b07a4318d36029c4d44ef25405cb55347d05b8']
    ].map(([start, end, count, fingerprint]) => ({
      position: start, slug: khansaSource + '-line-' + String(start).padStart(5, '0'), count, fingerprint,
      reference: khansaReference + '#L' + start + '-L' + end,
      locator: 'أسطر ملف OpenITI: ' + start + '–' + end,
      evidence: 'تقابل الأبيات نصًا متصلًا بين رأسَي قصيدتين في النسخة الرقمية. الأرقام مواضع سطور الملف، لا أرقام الأبيات أو ترتيب القصائد في طبعة ورقية.'
    }))
  }
];

async function seedFinalCollections() {
  return withTransaction(async client => {
    await assertAdminTarget(client);
    const report = [];
    for (const collection of collections) {
      await client.query(`
        INSERT INTO literary_collections (id, slug, name_ar, kind, publication_status, attribution,
          edition, introduction, reference_url, documented_count, coverage_note)
        VALUES ($1,$2,$3,$4,'published',$5,$6,$7,$8,$9,$10)
        ON CONFLICT (slug) DO NOTHING`,
      [collection.id, collection.slug, collection.name, collection.kind, collection.attribution,
        collection.edition, collection.introduction, collection.reference, collection.members.length, collection.coverage]);
      const { rows: [saved] } = await client.query('SELECT id FROM literary_collections WHERE slug=$1', [collection.slug]);
      if (saved.id !== collection.id) throw new Error('Collection slug belongs to a different record: ' + collection.slug);

      for (const member of collection.members) {
        const { rows: [poem] } = await client.query(`
          SELECT p.id, p.source_id,
            ARRAY(SELECT v.normalized_text FROM verses v WHERE v.poem_id=p.id ORDER BY v.verse_order) AS verses
          FROM poems p JOIN sources s ON p.source_id=s.id
          WHERE p.corpus_slug=$1 AND s.slug=$2 AND p.source_edition=$3
            AND p.verse_count=$4 AND p.completeness_status='complete'
            AND ($5::text IS NULL OR CASE WHEN s.slug='bayanat-arwikisource-core-20261001'
              THEN p.notes::jsonb->>'revision' END = $5)
            AND ${PUBLIC_POEM_ELIGIBILITY_SQL}`,
        [member.slug, collection.source, collection.witnessEdition, member.count, member.revision ?? null]);
        // Fingerprints pin the locally reviewed witness; they do not assert edition equivalence.
        if (!poem || poem.verses.length !== member.count ||
            createHash('sha256').update(JSON.stringify(poem.verses)).digest('hex') !== member.fingerprint) {
          report.push([collection.slug, member.position, 'witness unavailable or differs from review']);
          continue;
        }
        const result = await client.query(`
          INSERT INTO literary_collection_members (collection_id, poem_id, source_id, position, member_form,
            witness_form, verification_status, reference_url, source_locator, evidence, notes, verified_at)
          VALUES ($1,$2,$3,$4,'complete',$5,'verified',$6,$7,$8,$9,now())
          ON CONFLICT DO NOTHING`,
        [collection.id, poem.id, poem.source_id, member.position, member.witnessForm ?? 'complete', member.reference,
          member.locator, member.evidence, member.notes ?? null]);
        report.push([collection.slug, member.position, result.rowCount ? 'added' : 'preserved']);
      }
    }
    return report;
  });
}

if (require.main === module) {
  require('dotenv').config();
  seedFinalCollections()
    .then(report => console.log(JSON.stringify(report, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { seedFinalCollections };

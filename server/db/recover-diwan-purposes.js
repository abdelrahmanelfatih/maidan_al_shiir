require('dotenv').config();
const { withTransaction, closePool } = require('./pool');

async function recover() {
  return withTransaction(async client => {
    const { rows } = await client.query(`
      SELECT m.poem_id, m.source_id, c.slug AS collection, ch.ordinal,
             ch.name_ar AS heading, COALESCE(ch.reference_url, c.reference_url, '') AS reference
      FROM literary_collection_members m
      JOIN literary_collections c ON c.id = m.collection_id AND c.publication_status = 'published'
      JOIN literary_collection_chapters ch ON ch.collection_id = c.id AND ch.ordinal = m.chapter_ordinal
      JOIN poems p ON p.id = m.poem_id AND p.source_id = m.source_id
      JOIN sources s ON s.id = p.source_id
      WHERE m.verification_status = 'verified'
        AND ch.name_ar IN ('باب الحماسة', 'باب المراثي')
        AND p.poet_id IS NOT NULL AND p.verse_count > 0
        AND p.publication_status = 'published' AND p.visibility = 'public'
        AND p.moderation_approved IS TRUE AND p.copyright_status IN ('public_domain','licensed')
        AND s.attribution_information IS NOT NULL AND s.license_information IS NOT NULL`);
    let inserted = 0;
    for (const row of rows) {
      const slug = row.heading === 'باب الحماسة' ? 'hamasa' : 'ritha';
      const result = await client.query(`
        INSERT INTO poem_purpose_evidence
          (poem_id, purpose_id, source_id, source_label, source_locator, evidence_kind, evidence_scope, notes)
        SELECT $1, id, $2, $3, $4, 'collection_chapter', 'collection_selection',
               'إشارة على مستوى اختيار المجموعة؛ لا تصف بالضرورة القصيدة كاملة.'
        FROM purpose_taxonomy WHERE slug = $5
        ON CONFLICT (poem_id, purpose_id, source_id, source_locator) DO NOTHING`,
        [row.poem_id, row.source_id, row.heading, row.reference || `${row.collection}:chapter-${row.ordinal}`, row.heading === 'باب الحماسة' ? 'hamasa' : 'ritha']);
      inserted += result.rowCount;
    }
    return { candidates: rows.length, inserted };
  });
}

if (require.main === module) recover().then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(closePool);
module.exports = { recover };

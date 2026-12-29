require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { getPool, closePool } = require('./pool');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');
const { METER_TAXONOMY } = require('../lib/diwanMeters');

async function audit() {
  const pool = getPool();
  const eligible = `FROM poems p JOIN sources s ON s.id = p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`;
  const { rows: [summary] } = await pool.query(`
    WITH eligible AS (SELECT p.id, p.poem_form, p.source_id ${eligible}),
    evidence AS (SELECT e.* FROM poem_meter_evidence e JOIN eligible p ON p.id = e.poem_id),
    verse_labels AS (
      SELECT v.poem_id, count(DISTINCT v.bahr_id) FILTER (WHERE v.bahr_id IS NOT NULL)::int AS labels
      FROM verses v JOIN eligible p ON p.id = v.poem_id GROUP BY v.poem_id
    )
    SELECT (SELECT count(*)::int FROM eligible) AS "eligiblePoems",
      (SELECT count(*)::int FROM evidence) AS "sourceBackedPoems",
      (SELECT count(*)::int FROM eligible e WHERE NOT EXISTS (SELECT 1 FROM evidence x WHERE x.poem_id=e.id)) AS "unknownPoems",
      (SELECT count(*)::int FROM eligible e WHERE e.poem_form='free_verse') AS "explicitNonClassicalPoems",
      (SELECT count(*)::int FROM verse_labels WHERE labels > 1) AS "verseConflictingPoems",
      (SELECT count(*)::int FROM eligible e JOIN evidence x ON x.poem_id=e.id
         JOIN verses v ON v.poem_id=e.id AND v.verse_order=1
         WHERE v.bahr_id IS NOT NULL AND v.bahr_id <> x.meter_id) AS "poemVerseConflicts"`);
  const { rows: distribution } = await pool.query(`
    SELECT m.slug, m.arabic_name AS "arabicName", m.transliterated_name AS "transliteratedName",
      count(*)::int AS poems, count(DISTINCT e.source_id)::int AS sources,
      json_agg(json_build_object('label', e.source_label, 'kind', e.evidence_kind,
        'locator', e.source_locator) ORDER BY e.source_label) AS evidence
    FROM poem_meter_evidence e JOIN meters m ON m.id=e.meter_id
    JOIN poems p ON p.id=e.poem_id JOIN sources s ON s.id=p.source_id
    WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}
    GROUP BY m.id ORDER BY m.id`);
  const { rows: labels } = await pool.query(`
    SELECT e.source_label AS label, m.slug, e.evidence_kind AS kind, count(*)::int AS count
    FROM poem_meter_evidence e JOIN meters m ON m.id=e.meter_id
    JOIN poems p ON p.id=e.poem_id JOIN sources s ON s.id=p.source_id
    WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}
    GROUP BY e.source_label, m.slug, e.evidence_kind ORDER BY count(*) DESC, e.source_label`);
  const { rows: conflicts } = await pool.query(`
    SELECT p.corpus_slug AS "corpusSlug", e.source_label AS "sourceLabel", m.slug AS "sourceMeter",
      array_agg(DISTINCT vm.slug ORDER BY vm.slug) FILTER (WHERE vm.slug IS NOT NULL) AS "verseMeters"
    FROM poem_meter_evidence e JOIN poems p ON p.id=e.poem_id JOIN sources s ON s.id=p.source_id
    JOIN meters m ON m.id=e.meter_id JOIN verses v ON v.poem_id=p.id
    LEFT JOIN meters vm ON vm.id=v.bahr_id
    WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}
    GROUP BY p.corpus_slug,e.source_label,m.slug
    HAVING count(DISTINCT v.bahr_id) FILTER (WHERE v.bahr_id IS NOT NULL)>1
      OR bool_or(v.bahr_id IS NOT NULL AND v.bahr_id<>e.meter_id)
    ORDER BY p.corpus_slug`);
  const report = {
    generatedAt: new Date().toISOString(), policy: 'source-backed poem-level labels only; verse labels are diagnostic',
    taxonomy: METER_TAXONOMY.map(({ slug, arabicName, transliteratedName, displayOrder }) =>
      ({ slug, arabicName, transliteratedName, displayOrder })),
    summary, distribution, originalLabels: labels, conflicts,
    classificationStates: {
      sourceBacked: Number(summary.sourceBackedPoems), unknown: Number(summary.unknownPoems),
      explicitlyNonClassical: Number(summary.explicitNonClassicalPoems),
      conflictingVerseEvidence: Number(summary.verseConflictingPoems),
      poemVerseConflicts: Number(summary.poemVerseConflicts)
    }
  };
  const output = path.join(__dirname, '../data/corpus/reports/diwan-meter-audit.json');
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (require.main === module) audit().then(report => console.log(JSON.stringify(report, null, 2)))
  .catch(error => { console.error(error.stack || error.message); process.exitCode = 1; })
  .finally(closePool);

module.exports = { audit };

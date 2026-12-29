require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { getPool, closePool } = require('./pool');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');

async function audit() {
  const db = getPool();
  const scope = `JOIN poems p ON p.id=e.poem_id JOIN sources s ON s.id=p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`;
  const queries = {
    eligible: `SELECT count(*)::int AS count FROM poems p JOIN sources s ON s.id=p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`,
    evidenceRows: `SELECT count(*)::int AS count FROM poem_purpose_evidence e ${scope}`,
    classifiedPoems: `SELECT count(DISTINCT e.poem_id)::int AS count FROM poem_purpose_evidence e ${scope}`,
    selectionScope: `SELECT count(DISTINCT e.poem_id)::int AS count FROM poem_purpose_evidence e ${scope} AND e.evidence_scope='collection_selection'`,
    poemScope: `SELECT count(DISTINCT e.poem_id)::int AS count FROM poem_purpose_evidence e ${scope} AND e.evidence_scope='poem'`,
    distribution: `SELECT t.slug, t.arabic_name AS "arabicName", count(e.id)::int AS "evidenceRows",
      count(DISTINCT e.poem_id)::int AS poems,
      count(DISTINCT e.poem_id) FILTER (WHERE e.evidence_scope='poem')::int AS "poemScopePoems",
      count(DISTINCT e.poem_id) FILTER (WHERE e.evidence_scope='collection_selection')::int AS "selectionScopePoems"
      FROM purpose_taxonomy t LEFT JOIN poem_purpose_evidence e ON e.purpose_id=t.id
      LEFT JOIN poems p ON p.id=e.poem_id LEFT JOIN sources s ON s.id=p.source_id
      AND (${PUBLIC_POEM_ELIGIBILITY_SQL.replaceAll('p.', 'p.')})
      GROUP BY t.id ORDER BY t.display_order`,
    sourceLabels: `SELECT e.source_label, e.evidence_kind, e.evidence_scope, count(*)::int AS count
      FROM poem_purpose_evidence e ${scope} GROUP BY e.source_label,e.evidence_kind,e.evidence_scope ORDER BY count DESC`
  };
  const result = {};
  for (const [name, sql] of Object.entries(queries)) result[name] = (await db.query(sql)).rows;
  const report = { generatedAt: new Date().toISOString(), ...result };
  const target = path.join(__dirname, '..', 'data', 'corpus', 'reports', 'diwan-purpose-audit.json');
  fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  return report;
}
if (require.main === module) audit().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(closePool);
module.exports = { audit };

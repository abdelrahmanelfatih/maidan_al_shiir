require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { getPool, closePool } = require('./pool');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');

async function audit() {
  const db = getPool();
  const eligible = `JOIN poems p ON p.id=v.poem_id JOIN sources s ON s.id=p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`;
  const queries = {
    eligiblePoems: `SELECT count(*)::int AS count FROM poems p JOIN sources s ON s.id=p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`,
    versesWithRhyme: `SELECT count(*)::int AS count FROM verses v ${eligible} AND NULLIF(BTRIM(v.rhyme_letter),'') IS NOT NULL`,
    poemsWithRhyme: `SELECT count(DISTINCT v.poem_id)::int AS count FROM verses v ${eligible} AND NULLIF(BTRIM(v.rhyme_letter),'') IS NOT NULL`,
    verifiedVerses: `SELECT count(*)::int AS count FROM verses v ${eligible} AND v.rhyme_status='verified' AND NULLIF(BTRIM(v.rhyme_letter),'') IS NOT NULL`,
    sourceLabels: `SELECT v.rhyme_letter AS label, v.rhyme_status AS status, count(*)::int AS count,
      count(DISTINCT v.poem_id)::int AS poems FROM verses v ${eligible}
      AND NULLIF(BTRIM(v.rhyme_letter),'') IS NOT NULL GROUP BY v.rhyme_letter,v.rhyme_status ORDER BY count DESC`,
    poemConsistency: `WITH endings AS (SELECT v.poem_id, count(DISTINCT NULLIF(BTRIM(v.rhyme_letter),''))::int AS variants,
      count(*)::int AS classified FROM verses v ${eligible} AND NULLIF(BTRIM(v.rhyme_letter),'') IS NOT NULL GROUP BY v.poem_id)
      SELECT count(*) FILTER (WHERE variants=1)::int AS monorhyme,
        count(*) FILTER (WHERE variants>1)::int AS multipleRhyme,
        count(*) FILTER (WHERE classified=1)::int AS oneVerseOnly FROM endings`
  };
  const result = {};
  for (const [key, sql] of Object.entries(queries)) result[key] = (await db.query(sql)).rows;
  const report = { generatedAt: new Date().toISOString(), policy: 'existing verse rhyme fields are diagnostic until independently verified', ...result };
  const target = path.join(__dirname, '..', 'data', 'corpus', 'reports', 'diwan-rhyme-audit.json');
  fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  return report;
}
if (require.main === module) audit().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(closePool);
module.exports = { audit };

require('dotenv').config();
const { getPool, closePool } = require('./pool');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');

async function inspect() {
  const db = getPool();
  const queries = {
    eligible: `SELECT count(*)::int AS count FROM poems p JOIN sources s ON s.id=p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}`,
    chapterHeadings: `SELECT c.slug AS collection, ch.ordinal, ch.name_ar AS heading, count(m.poem_id)::int AS members
      FROM literary_collections c JOIN literary_collection_chapters ch ON ch.collection_id=c.id
      JOIN literary_collection_members m ON m.collection_id=c.id AND m.chapter_ordinal=ch.ordinal
      GROUP BY c.slug,ch.ordinal,ch.name_ar ORDER BY c.slug,ch.ordinal`,
    noteLabels: `SELECT p.notes, count(*)::int AS count FROM poems p JOIN sources s ON s.id=p.source_id
      WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL} AND NULLIF(BTRIM(p.notes),'') IS NOT NULL GROUP BY p.notes ORDER BY count DESC LIMIT 100`,
    legacyKeys: `SELECT key, count(*)::int AS count FROM poems p JOIN sources s ON s.id=p.source_id
      CROSS JOIN LATERAL jsonb_object_keys(CASE WHEN jsonb_typeof(p.legacy_data)='object' THEN p.legacy_data ELSE '{}'::jsonb END) key
      WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL} GROUP BY key ORDER BY count DESC`,
    themes: `SELECT t.slug,t.name_ar,count(DISTINCT pt.poem_id)::int AS poems
      FROM themes t JOIN poem_themes pt ON pt.theme_id=t.id JOIN poems p ON p.id=pt.poem_id JOIN sources s ON s.id=p.source_id
      WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL} GROUP BY t.slug,t.name_ar ORDER BY poems DESC`
  };
  const result = {};
  for (const [name, sql] of Object.entries(queries)) result[name] = (await db.query(sql)).rows;
  console.log(JSON.stringify(result, null, 2));
  return result;
}

if (require.main === module) inspect().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(closePool);
module.exports = { inspect };

require("dotenv").config();
const { getPool, closePool } = require("./pool");

async function main() {
  const db = getPool();
  const { rows } = await db.query(`
    SELECT
      count(DISTINCT p.id) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published')::int AS public_poems,
      count(DISTINCT p.id) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published' AND p.completeness_status = 'complete')::int AS public_complete,
      count(DISTINCT p.id) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published' AND p.completeness_status = 'excerpt')::int AS public_excerpts,
      count(DISTINCT p.id) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published')::int AS public_poem_rows,
      count(v.id) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published')::int AS public_verses,
      count(DISTINCT p.poet_id) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published')::int AS public_poets
    FROM poems p
    LEFT JOIN verses v ON v.poem_id = p.id
  `);
  const { rows: sourceRows } = await db.query(`
    SELECT s.slug, s.license_information, count(p.id)::int AS poems
    FROM sources s
    LEFT JOIN poems p ON p.source_id = s.id AND p.corpus_slug LIKE 'openiti-abu-nuwas-%'
    WHERE s.slug = 'openiti-abu-nuwas-jk007604'
    GROUP BY s.id
  `);
  const { rows: stateRows } = await db.query(`
    SELECT visibility, publication_status AS "publicationStatus", acceptance_status AS "acceptanceStatus", count(*)::int AS total
    FROM poems GROUP BY visibility, publication_status, acceptance_status
    ORDER BY visibility, publication_status, acceptance_status
  `);
  console.log(JSON.stringify({ counts: rows[0], source: sourceRows[0] || null, states: stateRows }, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => closePool());

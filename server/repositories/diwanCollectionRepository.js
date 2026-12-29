const { getPool } = require('../db/pool');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');
const { normalizeText } = require('../lib/textSearch');

// A verified relationship is not a publication decision. Recheck the
// admitted witness and its current rights for every surface.
const witnessJoins = `JOIN poems p ON p.id = m.poem_id AND p.source_id = m.source_id
  JOIN sources s ON s.id = p.source_id`;
const eligibleWitness = `m.verification_status = 'verified'
  AND p.poet_id IS NOT NULL AND p.verse_count > 0 AND ${PUBLIC_POEM_ELIGIBILITY_SQL}`;
const memberExists = `EXISTS (
  SELECT 1 FROM literary_collection_members m ${witnessJoins}
  WHERE m.collection_id = c.id AND ${eligibleWitness}
)`;

// Conditions are fixed SQL fragments supplied by the repository, never
// request input. Embed reverse links in the existing public page snapshot.
function collectionLinks(condition) {
  return `COALESCE((
    SELECT json_agg(item ORDER BY item."nameAr", item.slug) FROM (
      SELECT DISTINCT linked.slug, linked.name_ar AS "nameAr"
      FROM literary_collection_members m ${witnessJoins}
      JOIN literary_collections linked ON linked.id = m.collection_id
      WHERE linked.publication_status = 'published' AND ${eligibleWitness} AND (${condition})
    ) item
  ), '[]')`;
}

async function listPublicCollections(page = 1) {
  const limit = 30;
  const { rows: [row] } = await getPool().query(`
    WITH visible AS MATERIALIZED (
      SELECT c.id, c.slug, c.name_ar AS "nameAr", c.kind, c.edition, c.documented_count AS "documentedCount",
             c.coverage_note AS "coverageNote"
      FROM literary_collections c WHERE c.publication_status = 'published' AND ${memberExists}
    ), page AS (
      SELECT * FROM visible ORDER BY "nameAr", slug LIMIT $1 OFFSET $2
    )
    SELECT (SELECT count(*)::int FROM visible) AS total, COALESCE(json_agg(item ORDER BY item."nameAr", item.slug), '[]') AS collections
    FROM (
      SELECT page.*, (
        SELECT count(*)::int FROM literary_collection_members m ${witnessJoins}
        WHERE m.collection_id = page.id AND ${eligibleWitness}
      ) AS "availableCount" FROM page
    ) item`, [limit, (page - 1) * limit]);
  return { ...row, page, totalPages: Math.max(1, Math.ceil(row.total / limit)) };
}

async function readPublicCollection(slug, { page = 1, q = '' } = {}) {
  const limit = 25;
  const { rows: [row] } = await getPool().query(`
    WITH chosen AS (
      SELECT id, slug, name_ar AS "nameAr", kind, attribution, edition, introduction,
             reference_url AS "referenceUrl", contents_url AS "contentsUrl", documented_count AS "documentedCount",
             coverage_note AS "coverageNote"
      FROM literary_collections WHERE publication_status = 'published' AND slug = $1
    ), eligible AS MATERIALIZED (
      SELECT p.id, m.id AS "membershipId", p.title, p.poet_id AS "poetId", po.name AS "poetName",
             p.source_edition AS "witnessEdition",
             p.completeness_status AS "poemForm", m.member_form AS "memberForm", m.witness_form AS "witnessForm",
             m.position, m.reference_url AS "referenceUrl", m.source_locator AS "sourceLocator",
             m.comparison_url AS "comparisonUrl", m.evidence, m.notes,
             m.first_verse AS "firstVerse", m.last_verse AS "lastVerse", m.chapter_ordinal AS "chapterOrdinal",
             m.edition_attribution AS "editionAttribution",
             lp.slug AS "periodSlug", lp.name_ar AS "periodAr", lp.display_order,
             p.normalized_title, po.normalized_name
      FROM chosen c JOIN literary_collection_members m ON m.collection_id = c.id
      ${witnessJoins} JOIN poets po ON po.id = p.poet_id
      JOIN literary_periods lp ON lp.id = p.literary_period_id
      WHERE ${eligibleWitness}
    ), matched AS MATERIALIZED (
      SELECT id, "membershipId", title, "poetId", "poetName", "witnessEdition", "poemForm", "memberForm", "witnessForm", position,
             "referenceUrl", "sourceLocator", "comparisonUrl", evidence, notes, "firstVerse", "lastVerse", "chapterOrdinal",
             "editionAttribution"
      FROM eligible
      WHERE $2 = '' OR strpos(lower(normalized_title), lower($2)) > 0
        OR strpos(lower(normalized_name), lower($2)) > 0
    ), page AS (
      SELECT * FROM matched ORDER BY "chapterOrdinal" NULLS LAST, position NULLS LAST, "membershipId" LIMIT $3 OFFSET $4
    )
    SELECT (SELECT row_to_json(c) FROM chosen c) AS collection,
           (SELECT count(*)::int FROM eligible) AS "availableCount",
           (SELECT count(*)::int FROM matched) AS total,
           COALESCE((SELECT json_agg(item ORDER BY "chapterOrdinal" NULLS LAST, position NULLS LAST, "membershipId") FROM (
             SELECT p.*, start.id AS "firstVerseId", finish.id AS "lastVerseId",
                    ch.name_ar AS "chapterName", ch.reference_url AS "chapterReference"
             FROM page p CROSS JOIN chosen c
             LEFT JOIN literary_collection_chapters ch ON ch.collection_id = c.id AND ch.ordinal = p."chapterOrdinal"
             LEFT JOIN verses start ON start.poem_id = p.id AND start.verse_order = p."firstVerse"
             LEFT JOIN verses finish ON finish.poem_id = p.id AND finish.verse_order = p."lastVerse"
           ) item), '[]') AS members,
           COALESCE((SELECT json_agg(r ORDER BY display_order) FROM (
             SELECT DISTINCT "periodSlug" AS slug, "periodAr" AS "nameAr", display_order FROM eligible
           ) r), '[]') AS periods`, [slug, normalizeText(q), limit, (page - 1) * limit]);
  if (!row.collection || !row.availableCount) return null;
  return { ...row, page, totalPages: Math.max(1, Math.ceil(row.total / limit)) };
}

async function listPublicCollectionSlugs() {
  const { rows } = await getPool().query(`
    SELECT c.slug FROM literary_collections c
    WHERE c.publication_status = 'published' AND ${memberExists}
    ORDER BY c.slug LIMIT 50001`);
  return rows.map(row => row.slug);
}

module.exports = { listPublicCollections, readPublicCollection, listPublicCollectionSlugs, collectionLinks };

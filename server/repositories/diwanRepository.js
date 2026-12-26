const { getPool } = require("../db/pool");
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require("../lib/publicationEligibility");
const { normalizeText } = require("../lib/textSearch");

const { enabled } = require("../lib/diwanPreview");

// Only the identified benchmark import in its migration 005 review state.
// Keep this exception out of the shared publication and battle predicates.
function diwanEligibility(preview) {
  if (preview !== true || !enabled()) return PUBLIC_POEM_ELIGIBILITY_SQL;
  return `((${PUBLIC_POEM_ELIGIBILITY_SQL}) OR (
    s.slug = 'fannorflop-emnlp-2025'
    AND p.corpus_slug LIKE 'fannorflop-%'
    AND p.source_edition = 'mbzuai-oryx/FannOrFlop v1'
    AND p.provenance_status = 'dataset_import'
    AND p.submitted_by_user_id IS NULL
    AND p.legacy_source IS NULL
    AND p.visibility = 'private'
    AND p.publication_status = 'pending_review'
    AND p.copyright_status = 'unknown'
    AND p.needs_verification IS TRUE
    AND p.moderation_approved IS FALSE
  ))`;
}

async function listDiwanPeriods(preview = false) {
  const eligible = diwanEligibility(preview);
  const { rows } = await getPool().query(
    `SELECT
       lp.slug,
       lp.name_ar AS "nameAr",
       lp.name_en AS "nameEn",
       lp.broad_category AS "broadCategory",
       COUNT(DISTINCT p.poet_id)::int AS "poetCount",
       COUNT(*)::int AS "poemCount",
       SUM(v.total)::int AS "verseCount"
     FROM literary_periods lp
     JOIN poems p ON p.literary_period_id = lp.id
     LEFT JOIN sources s ON s.id = p.source_id
     JOIN (SELECT poem_id, COUNT(*) AS total FROM verses GROUP BY poem_id) v ON v.poem_id = p.id
     WHERE ${eligible}
     GROUP BY lp.id
     ORDER BY lp.display_order ASC`
  );
  return rows;
}

async function listDiwanPoets({ q = "", period = "all", sort = "poems", page = 1, limit = 36 } = {}, preview = false) {
  const eligible = diwanEligibility(preview);
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 36));
  const offset = (safePage - 1) * safeLimit;

  const normQ = normalizeText(q || "");
  const rawQ = String(q || "").trim();
  const params = [period];
  let searchSql = "";

  if (rawQ) {
    params.push(`%${normQ}%`, `%${rawQ}%`);
    searchSql = `
      AND (
        po.normalized_name LIKE $2
        OR po.name ILIKE $3
        OR COALESCE(po.transliterated_name, '') ILIKE $3
      )`;
  }

  const orderBy = sort === "alpha"
    ? "po.name ASC"
    : 'COUNT(DISTINCT p.id) DESC, po.name ASC';

  const baseWhere = `
    FROM poets po
    JOIN literary_periods lp ON lp.id = po.literary_period_id
    JOIN poems p ON p.poet_id = po.id
    JOIN literary_periods plp ON plp.id = p.literary_period_id
    LEFT JOIN sources s ON s.id = p.source_id
    WHERE ${eligible}
      AND ($1 = 'all' OR plp.broad_category = $1 OR plp.slug = $1)
      ${searchSql}`;

  const countQuery = `SELECT COUNT(DISTINCT po.id)::int AS total ${baseWhere}`;
  const { rows: countRows } = await getPool().query(countQuery, params);
  const total = countRows[0]?.total || 0;

  const dataParams = [...params, safeLimit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows: poets } = await getPool().query(
    `SELECT
       po.id,
       po.name,
       po.transliterated_name AS "transliteratedName",
       lp.slug AS "periodSlug",
       lp.name_ar AS "periodAr",
       lp.broad_category AS "broadCategory",
       COUNT(DISTINCT p.id)::int AS "poemCount",
       (SELECT COUNT(*)::int FROM verses v2
        JOIN poems p2 ON p2.id = v2.poem_id
        JOIN literary_periods lp2 ON lp2.id = p2.literary_period_id
        LEFT JOIN sources s2 ON s2.id = p2.source_id
        WHERE p2.poet_id = po.id
          AND ($1 = 'all' OR lp2.broad_category = $1 OR lp2.slug = $1)
          AND (${eligible.replace(/\bp\./g, "p2.").replace(/\bs\./g, "s2.")})
       ) AS "verseCount"
     ${baseWhere}
     GROUP BY po.id, lp.id
     ORDER BY ${orderBy}, po.id ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  return {
    poets,
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit))
  };
}

async function getDiwanPoetWithPoems(poetId, { page = 1, limit = 30 } = {}, preview = false) {
  const eligible = diwanEligibility(preview);
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));
  const offset = (safePage - 1) * safeLimit;

  const { rows: poetRows } = await getPool().query(
    `SELECT
       po.id,
       po.name,
       po.transliterated_name AS "transliteratedName",
       po.biography,
       lp.slug AS "periodSlug",
       lp.name_ar AS "periodAr",
       lp.broad_category AS "broadCategory"
     FROM poets po
     JOIN literary_periods lp ON lp.id = po.literary_period_id
     WHERE po.id::text = $1 OR po.name = $1`,
    [String(poetId)]
  );

  if (!poetRows[0]) return null;
  const poet = poetRows[0];

  const { rows: countRows } = await getPool().query(
    `SELECT COUNT(*)::int AS total,
            COALESCE(SUM((SELECT COUNT(*) FROM verses v WHERE v.poem_id = p.id)), 0)::int AS "totalVerses"
     FROM poems p
     LEFT JOIN sources s ON s.id = p.source_id
     WHERE p.poet_id = $1 AND ${eligible}`,
    [poet.id]
  );

  const total = countRows[0]?.total || 0;
  if (total === 0) return null;

  const { rows: poems } = await getPool().query(
    `SELECT
       p.id,
       p.corpus_slug AS "corpusSlug",
       p.title,
       p.completeness_status AS "completenessStatus",
       lp.name_ar AS "periodAr",
       (SELECT COUNT(*)::int FROM verses v WHERE v.poem_id = p.id) AS "verseCount",
       (SELECT COALESCE(v.sadr, v.text) FROM verses v WHERE v.poem_id = p.id AND v.verse_order = 1 LIMIT 1) AS "openingSadr",
       (SELECT m.arabic_name FROM verses v LEFT JOIN meters m ON m.id = v.bahr_id WHERE v.poem_id = p.id ORDER BY v.verse_order LIMIT 1) AS bahr,
       (SELECT v.verification_status FROM verses v WHERE v.poem_id = p.id ORDER BY v.verse_order LIMIT 1) AS "bahrStatus"
     FROM poems p
     JOIN literary_periods lp ON lp.id = p.literary_period_id
     LEFT JOIN sources s ON s.id = p.source_id
     WHERE p.poet_id = $1 AND ${eligible}
     ORDER BY CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END,
              p.title ASC, p.id ASC
     LIMIT $2 OFFSET $3`,
    [poet.id, safeLimit, offset]
  );

  return {
    poet,
    poems,
    totalVerses: countRows[0]?.totalVerses || 0,
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit))
  };
}

async function searchDiwanPoems({ q = "", period = "all", page = 1, limit = 25 } = {}, preview = false) {
  const eligible = diwanEligibility(preview);
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const offset = (safePage - 1) * safeLimit;

  const normQ = normalizeText(q || "");
  const rawQ = String(q || "").trim();
  const params = [period];
  let searchSql = "";

  if (rawQ) {
    params.push(`%${normQ}%`, `%${rawQ}%`);
    searchSql = `
      AND (
        p.normalized_title LIKE $2
        OR p.title ILIKE $3
        OR po.normalized_name LIKE $2
        OR EXISTS (
          SELECT 1 FROM verses v2
          WHERE v2.poem_id = p.id AND v2.verse_order = 1 AND v2.normalized_text LIKE $2
        )
      )`;
  }

  const baseFrom = `
    FROM poems p
    JOIN poets po ON po.id = p.poet_id
    JOIN literary_periods lp ON lp.id = p.literary_period_id
    LEFT JOIN sources s ON s.id = p.source_id
    WHERE ${eligible}
      AND ($1 = 'all' OR lp.broad_category = $1 OR lp.slug = $1)
      ${searchSql}`;

  const { rows: countRows } = await getPool().query(`SELECT COUNT(*)::int AS total ${baseFrom}`, params);
  const total = countRows[0]?.total || 0;

  const dataParams = [...params, safeLimit, offset];
  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;

  const { rows: poems } = await getPool().query(
    `SELECT
       p.id,
       p.corpus_slug AS "corpusSlug",
       p.title,
       p.completeness_status AS "completenessStatus",
       po.id AS "poetId",
       po.name AS "poetName",
       po.transliterated_name AS "poetTransliteratedName",
       lp.name_ar AS "periodAr",
       lp.broad_category AS "broadCategory",
       (SELECT COUNT(*)::int FROM verses v WHERE v.poem_id = p.id) AS "verseCount",
       (SELECT COALESCE(v.sadr, v.text) FROM verses v WHERE v.poem_id = p.id AND v.verse_order = 1 LIMIT 1) AS "openingSadr"
     ${baseFrom}
     ORDER BY CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END, p.title ASC, p.id ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    dataParams
  );

  return {
    poems,
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit))
  };
}

async function getDiwanPoemById(poemIdentifier, preview = false) {
  const eligible = diwanEligibility(preview);
  const { rows: poemRows } = await getPool().query(
    `SELECT
       p.id,
       p.corpus_slug AS "corpusSlug",
       p.title,
       p.completeness_status AS "completenessStatus",
       p.source_url AS "sourceUrl",
       p.source_edition AS "sourceEdition",
       CASE WHEN s.slug = 'bayanat-arwikisource-core-20261001' THEN p.notes::jsonb END AS attribution,
       p.reuse_permission AS "reusePermission",
       po.id AS "poetId",
       po.name AS "poetName",
       po.transliterated_name AS "poetTransliteratedName",
       lp.slug AS "periodSlug",
       lp.name_ar AS "periodAr",
       lp.broad_category AS "broadCategory",
       s.source_name AS "sourceName"
     FROM poems p
     JOIN poets po ON po.id = p.poet_id
     JOIN literary_periods lp ON lp.id = p.literary_period_id
     LEFT JOIN sources s ON s.id = p.source_id
     WHERE (p.id::text = $1 OR p.corpus_slug = $1)
       AND ${eligible}
     LIMIT 1`,
    [String(poemIdentifier)]
  );

  if (!poemRows[0]) return null;
  const poem = poemRows[0];

  const [{ rows: verses }, { rows: siblings }] = await Promise.all([
    getPool().query(
      `SELECT
         v.id,
         v.verse_order AS "verseOrder",
         v.unit_type AS "unitType",
         v.sadr,
         v.ajuz,
         v.text
       FROM verses v
       WHERE v.poem_id = $1
       ORDER BY v.verse_order ASC`,
      [poem.id]
    ),
    getPool().query(
      `SELECT p.id, p.corpus_slug AS "corpusSlug", p.title, p.completeness_status AS "completenessStatus"
       FROM poems p
       LEFT JOIN sources s ON s.id = p.source_id
       WHERE p.poet_id = $1 AND ${eligible}
       ORDER BY CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END, p.title ASC, p.id ASC`,
      [poem.poetId]
    )
  ]);

  const idx = siblings.findIndex(s => s.id === poem.id);
  const prevPoem = idx > 0 ? siblings[idx - 1] : null;
  const nextPoem = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;

  return { poem, verses, prevPoem, nextPoem };
}

module.exports = {
  listDiwanPeriods,
  listDiwanPoets,
  getDiwanPoetWithPoems,
  searchDiwanPoems,
  getDiwanPoemById
};

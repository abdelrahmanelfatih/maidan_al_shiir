const { getPool } = require("../db/pool");
const { collectionLinks } = require("./diwanCollectionRepository");
const { PUBLIC_POEM_ELIGIBILITY_SQL, PUBLIC_POEM_STATUS_SQL } = require("../lib/publicationEligibility");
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


const displayOrder = alias => `CASE WHEN ${alias}.completeness_status = 'complete' THEN 0 ELSE 1 END,
  ${alias}.title ASC, ${alias}.id ASC`;

function pagination(page, limit, fallback) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || fallback));
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

function paginated(key, rows, { page, limit }) {
  const total = rows[0].total;
  return {
    [key]: rows[0].items, page, limit, total,
    totalPages: Math.max(1, Math.ceil(total / limit))
  };
}

function periodFilter(period, exact = false) {
  // Resolve period IDs once; avoid joining every candidate just to filter by slug/category.
  return period === "all" ? "AND $1::text = 'all'" : `AND p.literary_period_id = ANY(ARRAY(
    SELECT id FROM literary_periods WHERE slug = $1 ${exact ? "" : "OR broad_category = $1"}
  ))`;
}

// Shared by the public directory reads. Source revocation is reflected in the
// same snapshot as the page/count, even if all the poem-side bits are set.
const directorySources = `directory_sources AS MATERIALIZED (
  SELECT id, NULLIF(BTRIM(source_url), '') IS NOT NULL AS has_url,
             NULLIF(BTRIM(notes), '') IS NOT NULL AS has_notes
  FROM sources
  WHERE NULLIF(BTRIM(attribution_information), '') IS NOT NULL
    AND NULLIF(BTRIM(license_information), '') IS NOT NULL
)`;

function directoryScope(preview) {
  if (preview && enabled()) {
    return { cte: "", join: "JOIN sources s ON s.id = p.source_id", where: diwanEligibility(preview) };
  }
  return {
    cte: directorySources + ",",
    join: "JOIN directory_sources s ON s.id = p.source_id",
    where: `${PUBLIC_POEM_STATUS_SQL}
      AND (p.diwan_has_url OR s.has_url) AND (p.diwan_has_notes OR s.has_notes)`
  };
}

async function listDiwanPeriods(preview = false, { slug, related = [], publicDiscovery = false } = {}) {
  const scope = directoryScope(preview);
  const { rows } = await getPool().query(`
    WITH ${scope.cte} per_poet AS (
      SELECT p.literary_period_id, p.poet_id, count(*) AS poems, sum(p.verse_count) AS verses
      FROM poems p ${scope.join}
      WHERE p.verse_count > 0 AND ${scope.where}
        ${slug || publicDiscovery ? "AND p.poet_id IS NOT NULL" : ""}
        ${slug ? periodFilter(slug, true) : ""}
      GROUP BY p.literary_period_id, p.poet_id
    ), counts AS (
      SELECT literary_period_id, count(poet_id)::int AS poets,
             sum(poems)::int AS poems, sum(verses)::int AS verses
      FROM per_poet GROUP BY literary_period_id
    )
    SELECT lp.slug, lp.name_ar AS "nameAr", lp.name_en AS "nameEn",
           lp.broad_category AS "broadCategory", counts.poets AS "poetCount",
           counts.poems AS "poemCount", counts.verses AS "verseCount"
           ${slug ? `, ARRAY(
             SELECT json_build_object('slug', other.slug, 'nameAr', other.name_ar) FROM literary_periods other
             WHERE other.slug = ANY($2::text[]) AND EXISTS (
               SELECT 1 FROM poems p ${scope.join}
               WHERE p.literary_period_id = other.id AND p.verse_count > 0
                 AND p.poet_id IS NOT NULL AND ${scope.where}
             ) ORDER BY other.display_order
           ) AS "relatedPeriods",
           ${collectionLinks("p.literary_period_id = lp.id")} AS collections` : ""}
    FROM counts JOIN literary_periods lp ON lp.id = counts.literary_period_id
    ORDER BY lp.display_order ASC`, slug ? [slug, related] : []);
  return rows;
}

async function listDiwanPoets({ q = "", period = "all", exactPeriod = false, sort = "poems", page = 1, limit = 36 } = {}, preview = false) {
  const paging = pagination(page, limit, 36);
  const raw = String(q || "").trim();
  const order = sort === "alpha" ? "name, id" : '"poemCount" DESC, name, id';
  const scope = directoryScope(preview);
  const { rows } = await getPool().query(`
    WITH ${scope.cte} eligible AS (
      SELECT p.poet_id, count(*)::int AS "poemCount", sum(p.verse_count)::int AS "verseCount"
      FROM poems p ${scope.join}
      WHERE ${scope.where} ${periodFilter(period, exactPeriod)}
        ${exactPeriod ? "AND p.verse_count > 0" : ""}
      GROUP BY p.poet_id
    ), grouped AS MATERIALIZED (
      SELECT po.id, po.name, po.transliterated_name AS "transliteratedName",
             lp.slug AS "periodSlug", lp.name_ar AS "periodAr",
             lp.broad_category AS "broadCategory", e."poemCount", e."verseCount"
      FROM eligible e JOIN poets po ON po.id = e.poet_id
      JOIN literary_periods lp ON lp.id = po.literary_period_id
      WHERE ($4 = '' OR po.normalized_name LIKE $5 OR po.name ILIKE $6
             OR COALESCE(po.transliterated_name, '') ILIKE $6)
    ), page AS MATERIALIZED (
      SELECT * FROM grouped ORDER BY ${order} LIMIT $2 OFFSET $3
    )
    SELECT (SELECT count(*)::int FROM grouped) AS total,
           COALESCE(json_agg(page ORDER BY ${order}), '[]') AS items
    FROM page`, [period, paging.limit, paging.offset, raw,
      searchPattern(normalizeText(raw), exactPeriod), searchPattern(raw, exactPeriod)]);
  return paginated("poets", rows, paging);
}

async function getDiwanPoetWithPoems(poetId, { page = 1, limit = 30, publicPage = false } = {}, preview = false) {
  const paging = pagination(page, limit, 30);
  const { rows: [row] } = await getPool().query(`
    WITH poet AS MATERIALIZED (
      SELECT po.id, po.name, po.transliterated_name AS "transliteratedName", po.biography,
             lp.slug AS "periodSlug", lp.name_ar AS "periodAr", lp.broad_category AS "broadCategory"
             ${publicPage ? `, po.alternative_names AS aliases, (
               SELECT json_build_object('id', canonical.id, 'name', canonical.name)
               FROM poet_identity_links link JOIN poets canonical ON canonical.id = link.canonical_poet_id
               WHERE link.variant_poet_id = po.id AND EXISTS (
                 SELECT 1 FROM poems p JOIN sources s ON s.id = p.source_id
                 WHERE p.poet_id = canonical.id AND ${PUBLIC_POEM_ELIGIBILITY_SQL}
               )
             ) AS "canonicalIdentity"` : ""}
      FROM poets po JOIN literary_periods lp ON lp.id = po.literary_period_id
      WHERE po.id::text = $1 OR po.name = $1 LIMIT 1
    ), eligible AS MATERIALIZED (
      SELECT p.id, p.corpus_slug, p.title, p.completeness_status, p.literary_period_id, p.verse_count
      FROM poet JOIN poems p ON p.poet_id = poet.id JOIN sources s ON s.id = p.source_id
      WHERE ${diwanEligibility(preview)}
    ), page AS MATERIALIZED (
      SELECT * FROM eligible e ORDER BY ${displayOrder("e")} LIMIT $2 OFFSET $3
    )
    SELECT (SELECT row_to_json(poet) FROM poet) AS poet,
           (SELECT count(*)::int FROM eligible) AS total,
           (SELECT COALESCE(sum(verse_count), 0)::int FROM eligible) AS "totalVerses",
           COALESCE(json_agg(item ORDER BY item.sort_order), '[]') AS items
           ${publicPage ? `, COALESCE((
             SELECT json_agg(record ORDER BY record.display_order) FROM (
               SELECT DISTINCT lp.slug, lp.name_ar AS "nameAr", lp.display_order
               FROM eligible e JOIN literary_periods lp ON lp.id = e.literary_period_id
               WHERE lp.slug <> 'unknown' AND e.verse_count > 0
             ) record
           ), '[]') AS periods,
           ${collectionLinks('p.poet_id = (SELECT id FROM poet)')} AS collections` : ""}
    FROM (
      SELECT p.id, p.corpus_slug AS "corpusSlug", p.title,
             p.completeness_status AS "completenessStatus", lp.name_ar AS "periodAr",
             p.verse_count AS "verseCount",
             CASE WHEN opening.verse_order = 1 THEN COALESCE(opening.sadr, opening.text) END AS "openingSadr",
             m.arabic_name AS bahr, opening.verification_status AS "bahrStatus",
             row_number() OVER (ORDER BY ${displayOrder("p")}) AS sort_order
      FROM page p JOIN literary_periods lp ON lp.id = p.literary_period_id
      LEFT JOIN LATERAL (
        SELECT verse_order, sadr, text, bahr_id, verification_status
        FROM verses WHERE poem_id = p.id ORDER BY verse_order LIMIT 1
      ) opening ON true
      LEFT JOIN meters m ON m.id = opening.bahr_id
    ) item`, [String(poetId), paging.limit, paging.offset]);
  if (!row.poet || !row.total) return null;
  row.items = row.items.map(({ sort_order, ...item }) => item);
  return { poet: row.poet, totalVerses: row.totalVerses, ...paginated("poems", [row], paging),
    ...(publicPage ? { periods: row.periods, collections: row.collections } : {}) };
}

function searchPattern(value, literal) {
  return '%' + (literal ? value.replace(/[\\%_]/g, char => '\\' + char) : value) + '%';
}

async function searchDiwanPoems({ q = "", period = "all", exactPeriod = false, poet = "", meter = "all", purpose = "all", rhyme = "all", page = 1, limit = 25 } = {}, preview = false) {
  const paging = pagination(page, limit, 25);
  const raw = String(q || "").trim();
  const normalized = normalizeText(raw);
  const params = [period, paging.limit, paging.offset];
  // Only use the GIN prefilter for caseless, literal Arabic strings. Short,
  // mixed-script and SQL-pattern searches retain their full original coverage.
  const arabicLiteral = /^[\p{Script=Arabic}\p{M} ]{3,}$/u;
  const indexed = arabicLiteral.test(raw) && arabicLiteral.test(normalized);
  const normGrams = indexed ? " AND diwan_search_grams(normalized_title) @> diwan_search_grams($6)" : "";
  const rawGrams = indexed ? " AND diwan_search_grams(title) @> diwan_search_grams($7)" : "";
  const verseGrams = indexed ? " AND diwan_search_grams(normalized_text) @> diwan_search_grams($6)" : "";
  // Keep title, poet and opening-verse substring coverage. UNION removes
  // duplicate candidates without a per-poem correlated verse probe.
  const candidates = raw ? `
    candidates AS (
      SELECT id FROM poems WHERE (normalized_title LIKE $4${normGrams}) OR (title ILIKE $5${rawGrams})
      UNION
      SELECT p.id FROM poets po JOIN poems p ON p.poet_id = po.id
      WHERE po.normalized_name LIKE $4
      UNION
      SELECT poem_id FROM verses WHERE verse_order = 1 AND normalized_text LIKE $4${verseGrams}
    ),` : "";
  if (raw) params.push(searchPattern(normalized, exactPeriod), searchPattern(raw, exactPeriod));
  if (indexed) params.push(normalized, raw);
  const poetParam = params.length + 1;
  params.push(poet ? searchPattern(normalizeText(poet), exactPeriod) : '');
  const meterParam = params.length + 1;
  if (meter && meter !== 'all') params.push(meter);
  const meterJoin = meter && meter !== 'all' && meter !== 'unknown' ? `
    JOIN poem_meter_evidence meter_filter ON meter_filter.poem_id = p.id
      AND meter_filter.source_id = p.source_id
    JOIN meters meter_filter_name ON meter_filter_name.id = meter_filter.meter_id
      AND meter_filter_name.slug = $${meterParam}` : '';
  const meterWhere = meter === 'unknown'
    ? `AND NOT EXISTS (SELECT 1 FROM poem_meter_evidence e
        WHERE e.poem_id = p.id AND e.source_id = p.source_id)`
    : '';
  const purposeParam = params.length + 1;
  if (purpose && purpose !== 'all') params.push(purpose);
  const purposeWhere = purpose === 'unknown'
    ? `AND NOT EXISTS (SELECT 1 FROM poem_purpose_evidence e WHERE e.poem_id = p.id AND e.source_id = p.source_id)`
    : purpose && purpose !== 'all'
      ? `AND EXISTS (SELECT 1 FROM poem_purpose_evidence e JOIN purpose_taxonomy pt ON pt.id=e.purpose_id
          WHERE e.poem_id = p.id AND e.source_id = p.source_id AND pt.slug = $${purposeParam})`
      : '';
  const rhymeParam = params.length + 1;
  if (rhyme && rhyme !== 'all') params.push(rhyme);
  const rhymeWhere = rhyme === 'unknown'
    ? `AND NOT EXISTS (SELECT 1 FROM poem_rhyme_evidence e WHERE e.poem_id=p.id AND e.status IN ('verified','probable'))`
    : rhyme && rhyme !== 'all'
      ? `AND EXISTS (SELECT 1 FROM poem_rhyme_evidence e JOIN rawi_taxonomy rt ON rt.id=e.rawi_id
          WHERE e.poem_id=p.id AND rt.slug=$${rhymeParam} AND e.status IN ('verified','probable'))`
      : '';
  const scope = raw ? { cte: "", join: "JOIN sources s ON s.id = p.source_id", where: diwanEligibility(preview) }
    : directoryScope(preview);
  const orderedBrowsing = !raw && !(preview && enabled());
  const eligibleFrom = `
    FROM poems p ${scope.join}
    ${raw ? "JOIN candidates c ON c.id = p.id" : ""}
    ${meterJoin}
    WHERE p.poet_id IS NOT NULL AND ${scope.where} ${periodFilter(period, exactPeriod)}
      ${exactPeriod ? "AND p.verse_count > 0" : ""}
      AND ($${poetParam} = '' OR EXISTS (
        SELECT 1 FROM poets filter_poet WHERE filter_poet.id = p.poet_id
          AND filter_poet.normalized_name LIKE $${poetParam}
      ))
      ${meterWhere} ${purposeWhere} ${rhymeWhere}`;
  const total = orderedBrowsing ? `SELECT count(*)::int ${eligibleFrom}`
    : "SELECT count(*)::int FROM eligible";
  const eligible = orderedBrowsing ? "" : `eligible AS MATERIALIZED (
    SELECT p.id, p.title, CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END AS form_order
    ${eligibleFrom}
  ),`;
  // Take at most offset + limit from each sorted period before merging
  // them. A later row within a period cannot be on the requested page.
  const pageIds = !orderedBrowsing ? `
    SELECT id FROM eligible ORDER BY form_order, title, id LIMIT $2 OFFSET $3` : `
    SELECT ordered.id
    FROM literary_periods lp
    CROSS JOIN LATERAL (
      SELECT p.id, p.title, CASE WHEN p.completeness_status = 'complete' THEN 0 ELSE 1 END AS form_order
      FROM poems p
      ${meterJoin}
      WHERE p.literary_period_id = lp.id AND p.poet_id IS NOT NULL AND ${PUBLIC_POEM_STATUS_SQL}
        ${exactPeriod ? "AND p.verse_count > 0" : ""}
        AND ($${poetParam} = '' OR EXISTS (
          SELECT 1 FROM poets filter_poet WHERE filter_poet.id = p.poet_id
            AND filter_poet.normalized_name LIKE $${poetParam}
        ))
        ${meterWhere} ${purposeWhere} ${rhymeWhere}
        AND EXISTS (
          SELECT 1 FROM directory_sources s WHERE s.id = p.source_id
          AND (p.diwan_has_url OR s.has_url) AND (p.diwan_has_notes OR s.has_notes)
          OFFSET 0
        )
      ORDER BY ${displayOrder("p")}
      LIMIT ($2::bigint + $3::bigint)
    ) ordered
    WHERE $1 = 'all' OR lp.slug = $1 ${exactPeriod ? "" : "OR lp.broad_category = $1"}
    ORDER BY ordered.form_order, ordered.title, ordered.id LIMIT $2 OFFSET $3`;
  const { rows } = await getPool().query(`
    WITH ${scope.cte} ${candidates} ${eligible} page AS MATERIALIZED (
      ${pageIds}
    )
    SELECT (${total}) AS total,
           COALESCE(json_agg(item ORDER BY item.sort_order), '[]') AS items
    FROM (
      SELECT p.id, p.corpus_slug AS "corpusSlug", p.title,
             p.completeness_status AS "completenessStatus", po.id AS "poetId",
             po.name AS "poetName", po.transliterated_name AS "poetTransliteratedName",
             lp.name_ar AS "periodAr", lp.broad_category AS "broadCategory",
             p.verse_count AS "verseCount", opening."openingSadr",
             meter.slug AS "sourceMeter", evidence.source_label AS "sourceMeterLabel",
             evidence.evidence_kind AS "meterEvidenceKind",
             row_number() OVER (ORDER BY ${displayOrder("p")}) AS sort_order
      FROM page JOIN poems p ON p.id = page.id JOIN poets po ON po.id = p.poet_id
      JOIN literary_periods lp ON lp.id = p.literary_period_id
      LEFT JOIN LATERAL (
        SELECT COALESCE(v.sadr, v.text) AS "openingSadr"
        FROM verses v WHERE v.poem_id = p.id AND v.verse_order = 1 LIMIT 1
      ) opening ON true
      LEFT JOIN poem_meter_evidence evidence ON evidence.poem_id = p.id AND evidence.source_id = p.source_id
      LEFT JOIN meters meter ON meter.id = evidence.meter_id
    ) item`, params);
  rows[0].items = rows[0].items.map(({ sort_order, ...item }) => item);
  return paginated("poems", rows, paging);
}

async function listDiwanMeters(preview = false) {
  const scope = directoryScope(preview);
  const { rows } = await getPool().query(`
    WITH ${scope.cte} counts AS (
      SELECT e.meter_id, count(*)::int AS "poemCount", count(DISTINCT p.poet_id)::int AS "poetCount",
             sum(p.verse_count)::int AS "verseCount"
      FROM poem_meter_evidence e JOIN poems p ON p.id=e.poem_id ${scope.join.replace('JOIN directory_sources s', 'JOIN directory_sources s')}
      WHERE ${scope.where} AND e.source_id=p.source_id GROUP BY e.meter_id
    )
    SELECT m.slug, m.arabic_name AS "arabicName", m.transliterated_name AS "transliteratedName",
      COALESCE(c."poemCount",0)::int AS "poemCount", COALESCE(c."poetCount",0)::int AS "poetCount",
      COALESCE(c."verseCount",0)::int AS "verseCount"
    FROM meters m LEFT JOIN counts c ON c.meter_id=m.id ORDER BY m.id`, []);
  return rows;
}

async function getDiwanMeter(slug, { q = '', poet = '', period = 'all', page = 1, limit = 25 } = {}, preview = false) {
  const meter = String(slug || '').toLowerCase();
  const [meters, poems] = await Promise.all([
    listDiwanMeters(preview),
    searchDiwanPoems({ q, poet, period, meter, page, limit }, preview)
  ]);
  const detail = meters.find(item => item.slug === meter);
  if (!detail) return null;
  return { meter: detail, poems };
}

async function listDiwanPurposes(preview = false) {
  const scope = directoryScope(preview);
  const { rows } = await getPool().query(`
    WITH ${scope.cte} purpose_poems AS (
      SELECT e.purpose_id, p.id, p.poet_id, max(p.verse_count)::int AS verse_count,
        bool_or(e.evidence_scope='poem') AS poem_scope,
        bool_or(e.evidence_scope='collection_selection') AS selection_scope
      FROM poem_purpose_evidence e JOIN poems p ON p.id=e.poem_id ${scope.join}
      WHERE ${scope.where} AND e.source_id=p.source_id GROUP BY e.purpose_id,p.id,p.poet_id
    ), counts AS (
      SELECT purpose_id, count(*)::int AS "poemCount", count(DISTINCT poet_id)::int AS "poetCount",
        sum(verse_count)::int AS "verseCount", count(*) FILTER (WHERE poem_scope)::int AS "poemScopeCount",
        count(*) FILTER (WHERE selection_scope)::int AS "selectionScopeCount"
      FROM purpose_poems GROUP BY purpose_id
    )
    SELECT t.slug, t.arabic_name AS "arabicName", t.transliterated_name AS "transliteratedName",
      t.description, t.reference_url AS reference, COALESCE(c."poemCount",0)::int AS "poemCount",
      COALESCE(c."poetCount",0)::int AS "poetCount", COALESCE(c."verseCount",0)::int AS "verseCount",
      COALESCE(c."poemScopeCount",0)::int AS "poemScopeCount", COALESCE(c."selectionScopeCount",0)::int AS "selectionScopeCount"
    FROM purpose_taxonomy t LEFT JOIN counts c ON c.purpose_id=t.id ORDER BY t.display_order`);
  return rows;
}

async function getDiwanPurpose(slug, { q = '', poet = '', period = 'all', meter = 'all', page = 1, limit = 25 } = {}, preview = false) {
  const purpose = String(slug || '').toLowerCase();
  const [purposes, poems] = await Promise.all([
    listDiwanPurposes(preview),
    searchDiwanPoems({ q, poet, period, meter, purpose, page, limit }, preview)
  ]);
  const detail = purposes.find(item => item.slug === purpose);
  return detail ? { purpose: detail, poems } : null;
}

async function listDiwanRhymes(preview = false) {
  const scope = directoryScope(preview);
  const { rows } = await getPool().query(`
    WITH ${scope.cte} counts AS (
      SELECT e.rawi_id, count(DISTINCT p.id)::int AS "poemCount", count(DISTINCT p.poet_id)::int AS "poetCount",
        sum(DISTINCT p.verse_count)::int AS "verseCount",
        count(DISTINCT p.id) FILTER (WHERE e.classification_kind='explicit_source')::int AS "documentedCount",
        count(DISTINCT p.id) FILTER (WHERE e.classification_kind='validated_computational')::int AS "inferredCount"
      FROM poem_rhyme_evidence e JOIN poems p ON p.id=e.poem_id ${scope.join}
      WHERE ${scope.where} AND e.source_id=p.source_id AND e.status IN ('verified','probable') GROUP BY e.rawi_id
    )
    SELECT r.slug, r.arabic_name AS "arabicName", r.transliterated_name AS "transliteratedName", r.description,
      COALESCE(c."poemCount",0)::int AS "poemCount", COALESCE(c."poetCount",0)::int AS "poetCount",
      COALESCE(c."verseCount",0)::int AS "verseCount", COALESCE(c."documentedCount",0)::int AS "documentedCount",
      COALESCE(c."inferredCount",0)::int AS "inferredCount"
    FROM rawi_taxonomy r LEFT JOIN counts c ON c.rawi_id=r.id ORDER BY r.display_order`);
  return rows;
}

async function getDiwanRhyme(slug, { q = '', poet = '', period = 'all', meter = 'all', purpose = 'all', page = 1, limit = 25 } = {}, preview = false) {
  const rhyme = String(slug || '').toLowerCase();
  const [rhymes, poems] = await Promise.all([
    listDiwanRhymes(preview), searchDiwanPoems({ q, poet, period, meter, purpose, rhyme, page, limit }, preview)
  ]);
  const detail = rhymes.find(item => item.slug === rhyme);
  return detail ? { rhyme: detail, poems } : null;
}

async function searchDiwanVerses({ q, period = "all", poet = "", meter = "all", page = 1,
  limit = 25, matchLimit = 3 } = {}) {
  const paging = pagination(page, limit, 25);
  const term = normalizeText(q);
  const poetFilter = normalizeText(poet);
  const matches = Math.min(20, Math.max(1, parseInt(matchLimit, 10) || 3));
  if (!term) return { poems: [], page: paging.page, limit: paging.limit, total: 0, totalPages: 1 };
  const characters = [...term];
  const gramCount = characters.length - 2;
  const probeCount = Math.min(6, gramCount);
  // Every sampled gram is necessary for a substring match. Fewer index
  // probes help long phrases; strpos still verifies the entire phrase.
  const probes = Array.from({ length: Math.max(0, probeCount) }, (_, index) => {
    const start = Math.floor(index * gramCount / probeCount);
    return characters.slice(start, start + 3).join("");
  });
  const grams = probes.length ? "AND diwan_search_grams(v.normalized_text) @> $8::text[]" : "";
  const params = [period, paging.limit, paging.offset, term, poetFilter, meter, matches];
  if (probes.length) params.push(probes);
  const scope = directoryScope(false);
  // A selective indexed phrase should probe poem IDs, not scan the public
  // directory index. Keep the planner's set-wise join for short, broad terms.
  const candidatePoems = probeCount === 6 ? `
    JOIN LATERAL (
      SELECT id, title, completeness_status, literary_period_id, poet_id,
             source_id, diwan_has_url, diwan_has_notes
      FROM poems p WHERE p.id = c.poem_id AND ${PUBLIC_POEM_STATUS_SQL}
      OFFSET 0
    ) p ON true
    ${scope.join}` : `JOIN poems p ON p.id = c.poem_id ${scope.join}`;
  const candidateEligibility = probeCount === 6
    ? "(p.diwan_has_url OR s.has_url) AND (p.diwan_has_notes OR s.has_notes)" : scope.where;
  const verseRank = `CASE WHEN v.normalized_text = $4 THEN 0
    WHEN v.text = v.sadr || E'\\n' || v.ajuz THEN
      CASE WHEN (left(v.normalized_text, char_length($4) + 1) = $4 || ' '
                 AND diwan_normalize_arabic(v.sadr) = $4)
            OR (right(v.normalized_text, char_length($4) + 1) = ' ' || $4
                AND diwan_normalize_arabic(v.ajuz) = $4) THEN 1 ELSE 2 END
    WHEN diwan_normalize_arabic(v.sadr) = $4 OR diwan_normalize_arabic(v.ajuz) = $4 THEN 1
    ELSE 2 END`;
  const { rows: [row] } = await getPool().query(`
    WITH ${scope.cte} poet_keys AS MATERIALIZED (
      SELECT po.id, COALESCE(link.canonical_poet_id, po.id) AS identity
      FROM poets po LEFT JOIN poet_identity_links link ON link.variant_poet_id = po.id
    ), names AS MATERIALIZED (
      SELECT pk.identity, lower(po.normalized_name) AS label FROM poets po JOIN poet_keys pk ON pk.id = po.id
      UNION ALL
      SELECT pk.identity, lower(diwan_normalize_arabic(label)) AS label
      FROM poets po JOIN poet_keys pk ON pk.id = po.id
      CROSS JOIN LATERAL unnest(ARRAY[po.transliterated_name]
        || po.alternative_names) alias(label)
      WHERE label IS NOT NULL AND label <> ''
    ), name_hits AS (
      SELECT identity, min(CASE WHEN label = lower($4) THEN 1 ELSE 2 END) AS rank
      FROM names WHERE strpos(label, lower($4)) > 0 GROUP BY identity
    ), hits AS (
      SELECT v.poem_id, min(${verseRank}) AS rank, count(*)::int AS match_count
      FROM verses v WHERE strpos(v.normalized_text, $4) > 0 ${grams}
      GROUP BY v.poem_id
      UNION ALL
      SELECT p.id, h.rank, 0 FROM name_hits h
      JOIN poet_keys pk ON pk.identity = h.identity JOIN poems p ON p.poet_id = pk.id
    ), candidates AS (
      SELECT poem_id, min(rank) AS rank, sum(match_count)::int AS match_count
      FROM hits GROUP BY poem_id
    ), eligible AS MATERIALIZED (
      SELECT p.id, p.title, p.completeness_status, c.rank, c.match_count
      FROM candidates c ${candidatePoems}
      WHERE ${candidateEligibility} ${periodFilter(period)}
        AND ($5 = '' OR p.poet_id IN (
          SELECT pk.id FROM poet_keys pk WHERE pk.identity IN (
            SELECT identity FROM names WHERE strpos(label, lower($5)) > 0
            UNION SELECT identity FROM poet_keys WHERE id::text = lower($5)
          )
        ))
        AND ($6 = 'all' OR $6 = COALESCE((
          SELECT m.slug FROM poem_meter_evidence e JOIN meters m ON m.id = e.meter_id
          WHERE e.poem_id = p.id AND e.source_id = p.source_id
        ), 'unknown'))
    ), page AS MATERIALIZED (
      SELECT * FROM eligible e ORDER BY e.rank, ${displayOrder("e")} LIMIT $2 OFFSET $3
    )
    SELECT (SELECT count(*)::int FROM eligible) AS total,
           COALESCE(json_agg(item ORDER BY item.sort_order), '[]') AS items
    FROM (
      SELECT p.id, p.corpus_slug AS "corpusSlug", p.title,
             p.poet_id AS "poetId", po.name AS "poetName", lp.slug AS "periodSlug",
             p.completeness_status AS "completenessStatus", p.verse_count AS "verseCount",
             meter.slug AS "sourceMeter", page.match_count AS "matchCount",
             '/collection.html?poemId=' || p.id::text AS "poemHref",
             COALESCE(contexts.matches, '[]') AS matches,
             row_number() OVER (ORDER BY page.rank, ${displayOrder("p")}) AS sort_order
      FROM page JOIN poems p ON p.id = page.id LEFT JOIN poets po ON po.id = p.poet_id
      JOIN literary_periods lp ON lp.id = p.literary_period_id
      LEFT JOIN poem_meter_evidence evidence ON evidence.poem_id = p.id AND evidence.source_id = p.source_id
      LEFT JOIN meters meter ON meter.id = evidence.meter_id
      LEFT JOIN LATERAL (
        SELECT json_agg(json_build_object(
          'id', hit.id, 'verseOrder', hit.verse_order, 'text', hit.text,
          'sadr', hit.sadr, 'ajuz', hit.ajuz,
          'matchType', CASE hit.rank WHEN 0 THEN 'exact_verse' WHEN 1 THEN 'exact_hemistich' ELSE 'partial' END
        ) ORDER BY hit.rank, hit.verse_order, hit.id) AS matches
        FROM (
          SELECT v.id, v.verse_order, v.text, v.sadr, v.ajuz, ${verseRank} AS rank
          FROM verses v
          WHERE v.poem_id = p.id AND page.match_count > 0 AND strpos(v.normalized_text, $4) > 0
          ORDER BY rank, v.verse_order, v.id LIMIT $7
        ) hit
      ) contexts ON true
    ) item`, params);
  row.items = row.items.map(({ sort_order, ...item }) => item);
  return paginated("poems", [row], paging);
}

async function getDiwanPoemById(poemIdentifier, preview = false, { publicPage = false } = {}) {
  const identifier = String(poemIdentifier);
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(identifier);
  const params = uuid && !publicPage ? [identifier, identifier] : [identifier];
  const match = uuid && publicPage ? "p.id = $1::uuid" : `(p.corpus_slug = $1 ${uuid ? "OR p.id = $2::uuid" : ""})`;
  const { rows: [row] } = await getPool().query(`
    WITH chosen AS MATERIALIZED (
      SELECT p.id, p.corpus_slug AS "corpusSlug", p.title,
             p.completeness_status AS "completenessStatus", p.source_url AS "sourceUrl",
             p.source_edition AS "sourceEdition",
             CASE WHEN s.slug = 'bayanat-arwikisource-core-20261001' THEN p.notes::jsonb END AS attribution,
             p.reuse_permission AS "reusePermission", po.id AS "poetId", po.name AS "poetName",
             po.transliterated_name AS "poetTransliteratedName", lp.slug AS "periodSlug",
             lp.name_ar AS "periodAr", lp.broad_category AS "broadCategory", s.source_name AS "sourceName"
             ${publicPage ? `, p.copyright_status AS "copyrightStatus",
               s.license_information AS "sourceLicense", s.attribution_information AS "sourceAttribution",
               COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "editionUrl",
               (SELECT m.arabic_name FROM poem_meter_evidence e JOIN meters m ON m.id = e.meter_id
                WHERE e.poem_id = p.id AND e.source_id = p.source_id) AS "sourceMeter",
               (SELECT m.slug FROM poem_meter_evidence e JOIN meters m ON m.id = e.meter_id
                WHERE e.poem_id = p.id AND e.source_id = p.source_id) AS "sourceMeterSlug",
               (SELECT e.source_label FROM poem_meter_evidence e
                WHERE e.poem_id = p.id AND e.source_id = p.source_id) AS "sourceMeterLabel"` : ""}
             ${publicPage ? `, COALESCE((SELECT json_agg(item ORDER BY item."arabicName") FROM (
                SELECT DISTINCT pt.slug, pt.arabic_name AS "arabicName", e.source_label AS "sourceLabel",
                  e.evidence_scope AS "evidenceScope", e.evidence_kind AS "evidenceKind"
                FROM poem_purpose_evidence e JOIN purpose_taxonomy pt ON pt.id=e.purpose_id
                WHERE e.poem_id=p.id AND e.source_id=p.source_id
              ) item), '[]') AS "sourcePurposes"` : ""}
      FROM poems p JOIN poets po ON po.id = p.poet_id
      JOIN literary_periods lp ON lp.id = p.literary_period_id
      JOIN sources s ON s.id = p.source_id
      WHERE ${match} AND ${diwanEligibility(preview)}
      LIMIT 1
    ), siblings AS (
      SELECT p.id, lag(row_to_json(item)) OVER ordering AS previous,
             lead(row_to_json(item)) OVER ordering AS following
      FROM chosen c JOIN poems p ON p.poet_id = c."poetId" JOIN sources s ON s.id = p.source_id
      CROSS JOIN LATERAL (SELECT p.id, p.corpus_slug AS "corpusSlug", p.title,
                                 p.completeness_status AS "completenessStatus") item
      WHERE ${diwanEligibility(preview)}
      WINDOW ordering AS (ORDER BY ${displayOrder("p")})
    )
    SELECT row_to_json(c) AS poem, siblings.previous AS "prevPoem", siblings.following AS "nextPoem",
           COALESCE((
             SELECT json_agg(v ORDER BY v."verseOrder") FROM (
               SELECT id, verse_order AS "verseOrder", unit_type AS "unitType", sadr, ajuz, text
               FROM verses WHERE poem_id = c.id
             ) v
           ), '[]') AS verses
           ${publicPage ? `, ${collectionLinks('p.id = c.id')} AS collections` : ""}
    FROM chosen c LEFT JOIN siblings ON siblings.id = c.id`, params);
  return row || null;
}

async function listPublicSitemapPoems(prefix) {
  const scope = directoryScope(false);
  const uuidBound = digit => {
    const hex = prefix.padEnd(32, digit);
    return hex.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
  };
  const { rows } = await getPool().query(`
    WITH ${directorySources}
    SELECT p.id FROM poems p ${scope.join}
    WHERE p.id BETWEEN $1 AND $2 AND p.poet_id IS NOT NULL AND ${scope.where}
    ORDER BY p.id LIMIT 50001
  `, [uuidBound("0"), uuidBound("f")]);
  return rows.map(row => row.id);
}

async function listPublicSitemapPoets() {
  const scope = directoryScope(false);
  const { rows } = await getPool().query(`
    WITH ${directorySources}
    SELECT p.poet_id AS id FROM poems p ${scope.join}
    WHERE p.poet_id IS NOT NULL AND ${scope.where}
    GROUP BY p.poet_id ORDER BY p.poet_id LIMIT 50001
  `);
  return rows.map(row => row.id);
}

module.exports = {
  listDiwanPeriods,
  listDiwanMeters,
  getDiwanMeter,
  listDiwanPurposes,
  getDiwanPurpose,
  listDiwanRhymes,
  getDiwanRhyme,
  listDiwanPoets,
  getDiwanPoetWithPoems,
  searchDiwanPoems,
  searchDiwanVerses,
  getDiwanPoemById,
  listPublicSitemapPoems,
  listPublicSitemapPoets
};

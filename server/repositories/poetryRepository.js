const { getPool, withTransaction } = require("../db/pool");
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require("../lib/publicationEligibility");

const PUBLIC = PUBLIC_POEM_ELIGIBILITY_SQL;
const SELECT = `
  SELECT v.legacy_data, v.sadr, v.ajuz, v.text, v.unit_type, v.legacy_verse_id, v.id AS verse_id,
         p.title, po.name AS poet, m.arabic_name AS bahr, v.verification_status,
         v.rhyme_letter, v.rhyme_status, v.is_standalone_eligible, p.needs_verification,
         COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS source_url
  FROM verses v
  JOIN poems p ON p.id = v.poem_id
  LEFT JOIN sources s ON s.id = p.source_id
  LEFT JOIN poets po ON po.id = p.poet_id
  LEFT JOIN meters m ON m.id = v.bahr_id
  WHERE ${PUBLIC}`;

function toVerse(row) {
  const stanza = row.unit_type === "stanza";
  return {
    ...(row.legacy_data || { provenance: "community" }),
    id: row.legacy_verse_id ?? row.verse_id,
    type: row.unit_type,
    poet: row.poet,
    poem: row.title,
    ...(stanza ? { text: row.text } : { sadr: row.sadr, ajuz: row.ajuz }),
    bahr: row.bahr,
    bahrStatus: row.verification_status,
    rhyme: row.rhyme_letter,
    rhymeStatus: row.rhyme_status,
    standalone: row.is_standalone_eligible,
    needsVerification: row.needs_verification,
    source_url: row.source_url || ""
  };
}

async function listPublicVerses({ standaloneOnly = false } = {}) {
  const filter = standaloneOnly ? 'AND v.is_standalone_eligible IS TRUE' : '';
  const { rows } = await getPool().query(`${SELECT} ${filter} ORDER BY v.legacy_verse_id, p.created_at, v.verse_order`);
  return rows.map(toVerse);
}

async function listBattleVerses(category = "mixed", mode = "casual") {
  if (!["casual", "ranked"].includes(mode)) return [];
  const { rows } = await getPool().query(
    `${SELECT} AND p.battle_eligible AND $1 = ANY(p.battle_categories)
       AND ($2 <> 'ranked' OR (p.ranked_battle_eligible
         AND v.verification_status = 'verified' AND NOT p.needs_verification))
       ORDER BY v.legacy_verse_id`,
    [category, mode]);
  return rows.map(toVerse);
}

async function isAllowedBattleSnapshot(snapshot, mode = "casual") {
  if (!snapshot || snapshot.id === undefined || !["casual", "ranked"].includes(mode)) return false;
  const { rows } = await getPool().query(
    `${SELECT} AND p.battle_eligible AND ($2 <> 'ranked' OR (p.ranked_battle_eligible
       AND v.verification_status = 'verified' AND NOT p.needs_verification))
       AND (v.legacy_verse_id::text = $1 OR v.id::text = $1)`,
    [String(snapshot.id), mode]);
  return rows.some(row => {
    const stanza = row.unit_type === "stanza";
    if (snapshot.sadr !== undefined && (row.sadr ?? null) !== snapshot.sadr) return false;
    if (snapshot.ajuz !== undefined && (row.ajuz ?? null) !== snapshot.ajuz) return false;
    if (snapshot.text !== undefined && snapshot.text !== null) {
      const fullText = stanza ? row.text : `${row.sadr || ""}\n${row.ajuz || ""}`;
      if (fullText !== snapshot.text) return false;
    }
    return snapshot.sadr !== undefined || snapshot.ajuz !== undefined || snapshot.text !== undefined;
  });
}

async function publishPoem(poemId, actorId) {
  return withTransaction(async db => {
    const { rows } = await db.query(
      "SELECT publication_status, submitted_by_user_id FROM poems WHERE id = $1 FOR UPDATE", [poemId]);
    if (!rows[0] || !actorId || rows[0].submitted_by_user_id !== actorId) {
      throw new Error("Poem not found or not owned by actor");
    }
    await db.query(
      `UPDATE poems SET visibility = 'public', publication_status = 'published',
       published_at = now(), updated_at = now() WHERE id = $1`, [poemId]);
    await db.query(
      `INSERT INTO poem_moderation_events (poem_id, reviewer_user_id, action, previous_status, new_status)
       VALUES ($1, $2, 'owner_publish', $3, 'published')`, [poemId, actorId, rows[0].publication_status]);
  });
}

module.exports = { listPublicVerses, listBattleVerses, isAllowedBattleSnapshot, publishPoem };

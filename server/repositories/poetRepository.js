const { normalizeText } = require('../lib/textSearch');

async function getOrCreatePoet(db, name, periodSlug) {
  await db.query(
    `INSERT INTO poets (name, normalized_name, literary_period_id)
     SELECT $1, $2, id FROM literary_periods WHERE slug = $3
     ON CONFLICT (name) DO NOTHING`,
    [name, normalizeText(name), periodSlug]);
  const { rows } = await db.query('SELECT id FROM poets WHERE name = $1', [name]);
  return rows[0].id;
}

module.exports = { getOrCreatePoet };

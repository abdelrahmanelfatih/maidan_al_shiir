require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { isDeepStrictEqual } = require("util");
const { withTransaction, closePool } = require("./pool");
const { assertAdminTarget } = require("./config");
const { policyFor } = require("../lib/publicationPolicy");
const { normalizeText } = require("../lib/textSearch");
const { seedEntries } = require("../lib/corpus");
const { ensureOwner } = require("../repositories/userRepository");
const { getOrCreatePoet } = require("../repositories/poetRepository");
const battles = require("../repositories/pgBattleRepository");

const PERSONAL = path.join(__dirname, "..", "data", "personal-poems.json");
const matchesPath = () => path.resolve(process.cwd(), process.env.STORE_PATH || "./server/data/matches.json");
const plain = value => JSON.parse(JSON.stringify(value));

function assertUnique(records, getId, label) {
  const ids = records.map(getId);
  if (ids.some(id => id === null || id === undefined || id === "")) {
    throw new Error(`${label} contains a missing legacy ID`);
  }
  if (new Set(ids).size !== ids.length) {
    throw new Error(`${label} contains duplicate legacy IDs`);
  }
}

function validateSources(curated, personal, history) {
  if (!Array.isArray(curated) || !Array.isArray(personal.poems)
      || !Array.isArray(history.matches) || !Array.isArray(history.rounds)) {
    throw new Error("A source JSON file does not have the expected arrays");
  }
  assertUnique(curated, entry => entry.id, "Curated source");
  assertUnique(personal.poems, poem => poem.id, "Personal poem source");
  if (personal.poems.some(poem => !Array.isArray(poem.stanzas))) {
    throw new Error("A personal poem does not have a stanzas array");
  }
  const stanzas = personal.poems.flatMap(poem => poem.stanzas);
  assertUnique(stanzas, stanza => stanza.id, "Personal stanza source");
  assertUnique(history.matches, match => match.id, "Match source");
  assertUnique(history.rounds, round => round.id, "Round source");
  return stanzas;
}

async function insertPoem(db, poem) {
  const { rows } = await db.query(
    `INSERT INTO poems (legacy_source, legacy_id, title, normalized_title, poet_id, submitted_by_user_id,
       literary_period_id, poem_form, language_variant, provenance_status, visibility, publication_status,
       copyright_status, battle_eligible, battle_categories, is_standalone_eligible, source_url,
       needs_verification, published_at, legacy_data)
     VALUES ($1,$2,$3,$4,$5,$6,(SELECT id FROM literary_periods WHERE slug=$7),$8,$9,$10,$11,$12,$13,$14,$15,
       $16,$17,$18, CASE WHEN $12='published' THEN now() END, $19)
     ON CONFLICT (legacy_source, legacy_id) DO NOTHING RETURNING id`,
    [poem.source, poem.legacyId, poem.title ?? null, normalizeText(poem.title), poem.poetId, poem.ownerId,
      poem.period, poem.form, poem.language, poem.provenance, poem.visibility, poem.status, poem.copyright,
      poem.battle, poem.categories, poem.standalone, poem.sourceUrl, poem.needsVerification,
      JSON.stringify(poem.sourceData)]);
  return rows[0]?.id ?? null;
}

async function insertVerse(db, poemId, verse) {
  await db.query(
    `INSERT INTO verses (poem_id, legacy_verse_id, verse_order, unit_type, sadr, ajuz, text, normalized_text,
       bahr_id, rhyme_letter, verification_status, rhyme_status, is_standalone_eligible, legacy_data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT id FROM meters WHERE arabic_name=$9),$10,$11,$12,$13,$14)`,
    [poemId, verse.id, verse.order, verse.unit, verse.sadr, verse.ajuz, verse.text,
      normalizeText(verse.text), verse.bahr, verse.rhyme, verse.bahrStatus || "unknown",
      verse.rhymeStatus || "unknown", verse.standalone, JSON.stringify(verse.raw)]);
}

async function importCurated(db, entries) {
  for (const entry of entries) {
    const policy = policyFor(entry);
    const poetId = await getOrCreatePoet(db, entry.poet, policy.period);
    const poemId = await insertPoem(db, {
      source: "curated", legacyId: entry.id, title: entry.poem, poetId, ownerId: null,
      period: policy.period, form: entry.type, language: entry.languageVariant,
      provenance: policy.provenanceStatus, visibility: policy.visibility,
      status: policy.publicationStatus, copyright: policy.copyrightStatus,
      battle: policy.battleEligible, categories: policy.battleCategories,
      standalone: entry.standalone === true, sourceUrl: entry.source_url || null,
      needsVerification: entry.needsVerification !== false, sourceData: entry
    });
    if (poemId) {
      await insertVerse(db, poemId, {
        id: entry.id, order: 1, unit: entry.type, sadr: entry.sadr ?? null,
        ajuz: entry.ajuz ?? null, text: entry.text ?? `${entry.sadr}\n${entry.ajuz}`,
        bahr: entry.bahr, rhyme: entry.rhyme ?? null, bahrStatus: entry.bahrStatus,
        rhymeStatus: entry.rhymeStatus, standalone: entry.standalone === true, raw: entry
      });
    }
  }
}

async function importPersonal(db, data) {
  const ownerId = await ensureOwner(db);
  for (const poem of data.poems) {
    const poemId = await insertPoem(db, {
      source: "personal", legacyId: poem.id, title: poem.title, poetId: null, ownerId,
      period: "contemporary", form: "stanza", language: poem.languageVariant,
      provenance: "user_submitted", visibility: "private", status: "draft", copyright: "unknown",
      battle: false, categories: [], standalone: false, sourceUrl: null,
      needsVerification: true, sourceData: poem
    });
    if (!poemId) continue;
    for (const stanza of poem.stanzas) {
      await insertVerse(db, poemId, {
        id: stanza.id, order: stanza.stanzaOrder, unit: "stanza", sadr: null, ajuz: null,
        text: stanza.text, bahr: stanza.bahr, rhyme: stanza.rhyme ?? null,
        bahrStatus: stanza.bahrStatus, rhymeStatus: stanza.rhymeStatus,
        standalone: false, raw: stanza
      });
    }
  }
}

async function importBattles(db, history) {
  for (const match of history.matches) {
    await battles.saveMatch(match, db, { insertOnly: true, legacySource: "matches.json" });
  }
  for (const round of history.rounds) {
    await battles.saveRound(round, db, { insertOnly: true, legacySource: "matches.json" });
  }
}

async function verifyBattleImportBaseline(db) {
  for (const table of ["matches", "battle_rounds"]) {
    const { rows } = await db.query(
      `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE legacy_source = $1)::int AS imported
       FROM ${table}`, ["matches.json"]);
    if (rows[0].imported === 0 && rows[0].total !== 0) {
      throw new Error(`${table} is not empty before its first legacy import`);
    }
  }
}

async function verify(db, curated, personal, history, stanzas) {
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  const count = async (sql, args) => Number((await db.query(sql, args)).rows[0].count);
  const load = async source => (await db.query(
    `SELECT v.*, p.title, p.normalized_title, p.language_variant, p.poem_form, p.provenance_status,
       p.legacy_data AS poem_data, p.visibility, p.publication_status, p.copyright_status,
       p.battle_eligible, p.battle_categories, p.is_standalone_eligible AS poem_standalone,
       p.source_url AS poem_source_url, p.needs_verification AS poem_needs_verification,
       p.legacy_id AS poem_legacy_id, p.submitted_by_user_id, po.name AS poet, lp.slug AS period,
       m.arabic_name AS bahr
     FROM verses v JOIN poems p ON p.id = v.poem_id
     LEFT JOIN poets po ON po.id = p.poet_id
     LEFT JOIN literary_periods lp ON lp.id = p.literary_period_id
     LEFT JOIN meters m ON m.id = v.bahr_id
     WHERE p.legacy_source = $1 ORDER BY v.legacy_verse_id`, [source])).rows;

  check(await count("SELECT count(*) FROM poems WHERE legacy_source = 'curated'") === curated.length,
    "curated poem count mismatch");
  const curatedRows = await load("curated");
  check(curatedRows.length === curated.length, "curated verse count mismatch");
  check(new Set(curatedRows.map(row => row.legacy_verse_id)).size === curatedRows.length,
    "duplicate curated legacy verse IDs in destination");
  for (const entry of curated) {
    const row = curatedRows.find(record => record.legacy_verse_id === entry.id);
    const policy = policyFor(entry);
    const text = entry.text ?? `${entry.sadr}\n${entry.ajuz}`;
    check(row && row.legacy_verse_id === entry.id && row.poem_legacy_id === entry.id
      && row.sadr === (entry.sadr ?? null) && row.ajuz === (entry.ajuz ?? null)
      && row.text === text && row.normalized_text === normalizeText(text)
      && row.verse_order === 1 && row.unit_type === entry.type
      && row.poet === entry.poet && row.title === entry.poem
      && row.normalized_title === normalizeText(entry.poem)
      && row.language_variant === entry.languageVariant && row.poem_form === entry.type
      && row.period === policy.period && row.provenance_status === policy.provenanceStatus
      && row.visibility === policy.visibility && row.publication_status === policy.publicationStatus
      && row.copyright_status === policy.copyrightStatus
      && row.battle_eligible === policy.battleEligible
      && isDeepStrictEqual(row.battle_categories, policy.battleCategories)
      && row.poem_standalone === (entry.standalone === true)
      && row.poem_source_url === (entry.source_url || null)
      && row.poem_needs_verification === (entry.needsVerification !== false)
      && row.bahr === (entry.bahr || null)
      && row.rhyme_letter === (entry.rhyme ?? null)
      && row.verification_status === (entry.bahrStatus || "unknown")
      && row.rhyme_status === (entry.rhymeStatus || "unknown")
      && row.is_standalone_eligible === (entry.standalone === true)
      && isDeepStrictEqual(row.legacy_data, plain(entry))
      && isDeepStrictEqual(row.poem_data, plain(entry)), `curated ${entry.id}: mismatch`);
  }

  check(await count("SELECT count(*) FROM poems WHERE legacy_source = 'personal'") === personal.poems.length,
    "personal poem count mismatch");
  const personalRows = await load("personal");
  check(personalRows.length === stanzas.length, "personal stanza count mismatch");
  check(new Set(personalRows.map(row => row.legacy_verse_id)).size === personalRows.length,
    "duplicate personal stanza IDs in destination");
  check(new Set(personalRows.map(row => row.poem_id)).size === personal.poems.length,
    "personal poem relationship count mismatch");
  for (const poem of personal.poems) {
    const poemRows = personalRows.filter(row => row.poem_legacy_id === poem.id);
    check(poemRows.length === poem.stanzas.length, `personal poem ${poem.id}: stanza count mismatch`);
    for (const row of poemRows) {
      check(row.title === poem.title && row.normalized_title === normalizeText(poem.title)
        && row.language_variant === poem.languageVariant
        && row.poem_legacy_id === poem.id
        && row.poem_form === "stanza" && row.provenance_status === "user_submitted"
        && row.visibility === "private" && row.publication_status === "draft"
        && row.copyright_status === "unknown" && !row.battle_eligible
        && row.battle_categories.length === 0 && !row.poem_standalone
        && row.submitted_by_user_id !== null
        && isDeepStrictEqual(row.poem_data, plain(poem)), `personal poem ${poem.id}: metadata mismatch`);
    }
  }
  for (const stanza of stanzas) {
    const row = personalRows.find(record => record.legacy_verse_id === stanza.id);
    check(row && row.text === stanza.text && row.verse_order === stanza.stanzaOrder
      && row.normalized_text === normalizeText(stanza.text) && row.unit_type === "stanza"
      && row.sadr === null && row.ajuz === null
      && row.bahr === (stanza.bahr || null)
      && row.rhyme_letter === (stanza.rhyme ?? null)
      && row.verification_status === (stanza.bahrStatus || "unknown")
      && row.rhyme_status === (stanza.rhymeStatus || "unknown")
      && !row.is_standalone_eligible
      && isDeepStrictEqual(row.legacy_data, plain(stanza)), `personal stanza ${stanza.id}: mismatch`);
  }

  for (const [table, records] of [["matches", history.matches], ["battle_rounds", history.rounds]]) {
    const { rows } = await db.query(
      `SELECT id, data FROM ${table} WHERE legacy_source = $1`, ["matches.json"]);
    const sourceIds = new Set(records.map(record => record.id));
    const destination = new Map(rows.map(row => [row.id, row.data]));
    check(sourceIds.size === records.length, `${table}: duplicate source IDs`);
    check(destination.size === rows.length, `${table}: duplicate destination IDs`);
    check(rows.length === records.length, `${table}: unexpected extra or missing records`);
    check([...destination.keys()].every(id => sourceIds.has(id)), `${table}: unexpected destination ID`);
    for (const record of records) {
      check(destination.has(record.id)
        && isDeepStrictEqual(destination.get(record.id), plain(record)), `${table} ${record.id}: content mismatch`);
    }
  }

  if (errors.length) {
    throw new Error(`Verification failed (transaction rolled back):\n  ${errors.slice(0, 30).join("\n  ")}`);
  }
}

async function runImport() {
  const curated = seedEntries();
  const personal = JSON.parse(fs.readFileSync(PERSONAL, "utf8"));
  const file = matchesPath();
  if (!fs.existsSync(file)) throw new Error(`Match history not found at configured STORE_PATH: ${file}`);
  const history = JSON.parse(fs.readFileSync(file, "utf8"));
  const stanzas = validateSources(curated, personal, history);

  await withTransaction(async db => {
    await assertAdminTarget(db);
    await verifyBattleImportBaseline(db);
    await importCurated(db, curated);
    await importPersonal(db, personal);
    await importBattles(db, history);
    await verify(db, curated, personal, history, stanzas);
  });

  return {
    curatedPoems: curated.length,
    curatedVerses: curated.length,
    personalPoems: personal.poems.length,
    personalStanzas: stanzas.length,
    matches: history.matches.length,
    rounds: history.rounds.length
  };
}

module.exports = { runImport };

if (require.main === module) {
  runImport()
    .then(counts => console.log("Imported and verified against source-file counts:", counts))
    .catch(err => { console.error(err.message || err.code); process.exitCode = 1; })
    .finally(closePool);
}

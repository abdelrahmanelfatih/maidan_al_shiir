require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Client } = require("pg");
const { dbConfig, assertAdminTarget, isLoopbackAddress } = require("../server/db/config");

const url = process.env.TEST_DATABASE_URL;
const configuredName = process.env.TEST_DATABASE_NAME;
const disposableAck = process.env.TEST_DATABASE_DISPOSABLE;
const hasAnyTestSetting = Boolean(url || configuredName || disposableAck);
const expectedName = "maidan_al_shiir_test";
const matchesPath = path.resolve(__dirname, "..", "server", "data", "matches.json");
const personalPath = path.resolve(__dirname, "..", "server", "data", "personal-poems.json");

test("test database loopback validation handles CIDR and rejects non-loopback addresses", () => {
  for (const address of [
    "localhost",
    "127.0.0.1",
    "127.0.0.1/32",
    "127.255.255.254/8",
    "[::1]",
    "[::1]/128",
    "::1",
    "0:0:0:0:0:0:0:1/128",
    "::ffff:127.0.0.1/128",
    "::ffff:7f00:1/128",
    "0:0:0:0:0:ffff:7f00:1"
  ]) {
    assert.equal(isLoopbackAddress(address), true, address);
  }

  for (const address of [
    "10.0.0.1/8",
    "192.168.1.1",
    "127.0.0.1/33",
    "127.0.0.1/not-a-prefix",
    "127.0.0.1/32/4",
    "[::1]not-bracketed",
    "::",
    "::2",
    "::1/129",
    "::ffff:10.0.0.1",
    "not-an-address"
  ]) {
    assert.equal(isLoopbackAddress(address), false, address);
  }
});

test("database config requires explicit SSL for remote hosts and keeps loopback local", () => {
  assert.equal(dbConfig({
    DATABASE_URL: "postgresql://user@127.0.0.1:5432/maidan"
  }).ssl, false);
  assert.throws(() => dbConfig({
    DATABASE_URL: "postgresql://user@db.example:5432/maidan"
  }), /PGSSLMODE=require or verify-full/);
  assert.equal(dbConfig({
    DATABASE_URL: "postgresql://user@db.example:5432/maidan?sslmode=verify-full"
  }).ssl.rejectUnauthorized, true);
  assert.equal(dbConfig({
    PGHOST: "db.example",
    PGDATABASE: "maidan",
    PGUSER: "user",
    PGSSLMODE: "require"
  }).ssl.rejectUnauthorized, false);
});

test("administrative target guard enforces database, role, and loopback", async () => {
  const clientFor = target => ({ query: async () => ({ rows: [target] }) });
  const base = {
    database: "maidan",
    username: "app",
    server_address: "127.0.0.1",
    is_superuser: false
  };
  await assert.rejects(assertAdminTarget(clientFor(base), {}), /DB_EXPECTED_DATABASE/);
  await assert.rejects(assertAdminTarget(clientFor(base), { DB_EXPECTED_DATABASE: "other" }),
    /does not match/);
  await assert.rejects(assertAdminTarget(clientFor({ ...base, is_superuser: true }),
    { DB_EXPECTED_DATABASE: "maidan" }), /must not use a PostgreSQL superuser/);
  await assert.rejects(assertAdminTarget(clientFor({ ...base, server_address: "10.0.0.5" }),
    { DB_EXPECTED_DATABASE: "maidan" }), /require a loopback/);
  assert.deepEqual(await assertAdminTarget(clientFor(base), { DB_EXPECTED_DATABASE: "maidan" }), base);
  const cidrTarget = { ...base, server_address: "127.0.0.1/32" };
  assert.deepEqual(await assertAdminTarget(clientFor(cidrTarget),
    { DB_EXPECTED_DATABASE: "maidan" }), cidrTarget);
});

function validateTestUrl(value) {
  const target = new URL(value);
  assert.ok(["postgres:", "postgresql:"].includes(target.protocol),
    "TEST_DATABASE_URL must be PostgreSQL");
  assert.equal(configuredName, expectedName,
    "TEST_DATABASE_NAME must be maidan_al_shiir_test");
  assert.equal(decodeURIComponent(target.pathname.slice(1)), expectedName,
    "TEST_DATABASE_URL must target maidan_al_shiir_test");
  assert.ok(["localhost", "127.0.0.1", "::1", "[::1]"].includes(target.hostname.toLowerCase()),
    "TEST_DATABASE_URL must use localhost");
  assert.ok(target.port && Number(target.port) > 0 && Number(target.port) <= 65535,
    "TEST_DATABASE_URL must specify a valid local port");
  assert.ok(target.username, "TEST_DATABASE_URL must specify a login");
  assert.equal(disposableAck, "I_UNDERSTAND_THIS_IS_DISPOSABLE",
    "TEST_DATABASE_DISPOSABLE acknowledgement is required");
  for (const key of ["options", "service", "host"]) {
    assert.equal(target.searchParams.has(key), false,
      `TEST_DATABASE_URL must not override ${key}`);
  }
  return target;
}

test("PostgreSQL integration", {
  skip: hasAnyTestSetting ? false : "Dedicated local test database not configured"
}, async t => {
  assert.ok(url && configuredName && disposableAck,
    "All disposable database settings are required");
  const target = validateTestUrl(url);
  const sourceHistory = JSON.parse(fs.readFileSync(matchesPath, "utf8"));
  assert.ok(Array.isArray(sourceHistory.matches) && Array.isArray(sourceHistory.rounds),
    "Actual matches.json must contain matches and rounds arrays");
  const personal = JSON.parse(fs.readFileSync(personalPath, "utf8"));
  assert.ok(Array.isArray(personal.poems), "personal-poems.json must contain a poems array");

  const schema = `m3_test_${crypto.randomBytes(8).toString("hex")}`;
  const adminClient = new Client({
    connectionString: target.toString(),
    connectionTimeoutMillis: 5000
  });
  let schemaCreated = false;
  let connected = false;
  let closePool = null;

  try {
    await adminClient.connect();
    connected = true;
    const identity = (await adminClient.query(`
      SELECT current_database() AS database,
             inet_server_addr()::text AS server_address,
             current_setting('server_version_num') AS server_version,
             COALESCE((SELECT rolsuper FROM pg_roles WHERE rolname = current_user), false) AS is_superuser
    `)).rows[0];
    assert.equal(identity.database, expectedName, "Connected to an unexpected database");
    assert.ok(isLoopbackAddress(identity.server_address),
      "PostgreSQL server address is not loopback");
    assert.equal(identity.is_superuser, false,
      "The test login must not be a PostgreSQL superuser");
    assert.match(identity.server_version, /^18\d{4,}$/, "PostgreSQL 18 is required");

    await adminClient.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    target.searchParams.set("options", `-c search_path=${schema},public`);
    process.env.DATABASE_URL = target.toString();
    process.env.DB_EXPECTED_DATABASE = expectedName;
    process.env.DATA_BACKEND = "postgres";
    process.env.STORE_PATH = matchesPath;

    const { getPool, closePool: close } = require("../server/db/pool");
    closePool = close;
    const { migrate } = require("../server/db/migrate");
    const { runImport } = require("../server/db/import");
    const poetry = require("../server/repositories/poetryRepository");
    const battles = require("../server/repositories/pgBattleRepository");
    const q = async (sql, args) => (await getPool().query(sql, args)).rows;

    assert.equal((await q("SELECT current_schema() AS schema"))[0].schema, schema,
      "Test connection escaped its owned schema");

    await t.test("migrations apply once", async () => {
      assert.equal((await migrate()).length, 2);
      assert.deepEqual(await migrate(), []);
    });

    await t.test("imports actual sources exactly and is repeatable", async () => {
      const first = await runImport();
      assert.deepEqual(first, {
        curatedPoems: 39,
        curatedVerses: 39,
        personalPoems: personal.poems.length,
        personalStanzas: personal.poems.reduce((n, poem) => n + poem.stanzas.length, 0),
        matches: sourceHistory.matches.length,
        rounds: sourceHistory.rounds.length
      });

      const counts = async () => (await q(`SELECT
        (SELECT count(*) FROM poems WHERE legacy_source='curated') AS curated_poems,
        (SELECT count(*) FROM verses v JOIN poems p ON p.id=v.poem_id WHERE p.legacy_source='curated') AS curated_verses,
        (SELECT count(*) FROM poems WHERE legacy_source='personal') AS personal_poems,
        (SELECT count(*) FROM verses v JOIN poems p ON p.id=v.poem_id WHERE p.legacy_source='personal') AS personal_stanzas,
        (SELECT count(*) FROM matches WHERE legacy_source='matches.json') AS matches,
        (SELECT count(*) FROM battle_rounds WHERE legacy_source='matches.json') AS rounds`))[0];
      const before = await counts();
      assert.equal(Number(before.curated_poems), first.curatedPoems);
      assert.equal(Number(before.curated_verses), first.curatedVerses);
      assert.equal(Number(before.personal_poems), first.personalPoems);
      assert.equal(Number(before.personal_stanzas), first.personalStanzas);
      assert.equal(Number(before.matches), sourceHistory.matches.length);
      assert.equal(Number(before.rounds), sourceHistory.rounds.length);

      for (const match of sourceHistory.matches) {
        assert.deepEqual(await battles.getMatch(match.id), match);
      }
      for (const round of sourceHistory.rounds) {
        assert.deepEqual(await battles.getRound(round.id), round);
      }

      const firstMatch = sourceHistory.matches[0];
      await q("UPDATE matches SET data = data || $1::jsonb WHERE id = $2",
        [JSON.stringify({ verification_probe: true }), firstMatch.id]);
      await assert.rejects(runImport(), /Verification failed/,
        "A conflicting record must not be silently accepted or overwritten");
      assert.equal((await battles.getMatch(firstMatch.id)).verification_probe, true,
        "Failed import must leave the pre-existing mismatched row untouched");
      await q("UPDATE matches SET data = $1::jsonb WHERE id = $2",
        [JSON.stringify(firstMatch), firstMatch.id]);

      await runImport();
      assert.deepEqual(await counts(), before, "Repeat import must not create duplicates");
    });

    await t.test("private curated poems stay out of public and random endpoints", async () => {
      const seed = require("../server/data/seed/curated-verses");
      const privateEntry = seed.find(verse => verse.id === 1);
      const privateText = `${privateEntry.sadr}\n${privateEntry.ajuz}`;
      assert.equal((await poetry.listPublicVerses()).length, 0);
      assert.equal((await poetry.listBattleVerses("mixed", "casual")).length, 0);
      const app = require("../server/index");
      const server = await new Promise(resolve => {
        const listening = app.listen(0, () => resolve(listening));
      });
      const base = `http://127.0.0.1:${server.address().port}`;
      try {
        const random = await fetch(`${base}/api/poetry/random`);
        assert.equal(random.status, 404);
        assert.equal((await random.text()).includes(privateText), false);
        const challenge = await fetch(`${base}/api/poetry/challenge`);
        assert.equal(challenge.status, 404);
        assert.equal((await challenge.text()).includes(privateText), false);
        const versesJs = await fetch(`${base}/verses.js`).then(response => response.text());
        const served = new Function(`${versesJs}; return VERSES;`)();
        assert.deepEqual(served, []);
        const serialized = JSON.stringify(served);
        for (const verse of seed) {
          assert.equal(serialized.includes(String(verse.id)), false);
          for (const text of [verse.sadr, verse.ajuz, verse.text]) {
            if (text) assert.equal(serialized.includes(text), false);
          }
        }
        for (const poem of personal.poems) {
          assert.equal(serialized.includes(String(poem.id)), false);
          assert.equal(serialized.includes(poem.title), false);
          for (const stanza of poem.stanzas) {
            assert.equal(serialized.includes(String(stanza.id)), false);
            assert.equal(serialized.includes(stanza.text), false);
          }
        }
      } finally {
        await new Promise(resolve => server.close(resolve));
      }
    });

    await t.test("publication and battle eligibility require separate metadata", async () => {
      await q("UPDATE poems SET visibility='public' WHERE legacy_source='curated' AND legacy_id=1");
      assert.equal((await poetry.listPublicVerses()).length, 0,
        "Visibility without published status must remain hidden");
      await q(`UPDATE poems SET publication_status='published', copyright_status='public_domain'
        WHERE legacy_source='curated' AND legacy_id=1`);
      const publicVerses = await poetry.listPublicVerses();
      assert.equal(publicVerses.length, 1);
      assert.equal(String(publicVerses[0].id), "1");
      assert.equal((await poetry.listBattleVerses("mixed", "casual")).length, 0,
        "Publication must not grant battle eligibility");
      await q(`UPDATE poems SET battle_eligible=true, battle_categories=ARRAY['mixed']::text[]
        WHERE legacy_source='curated' AND legacy_id=1`);
      assert.equal((await poetry.listBattleVerses("mixed", "casual")).length, 1);
      assert.equal((await poetry.listBattleVerses("mixed", "ranked")).length, 0);
      assert.equal((await poetry.listBattleVerses("community", "casual")).length, 0);
      await assert.rejects(q(
        "UPDATE poems SET battle_categories = ARRAY['community']::text[] WHERE legacy_source='personal' AND legacy_id=1"),
      /community_requires_consent/);
      await assert.rejects(q(
        "UPDATE poems SET battle_eligible=true WHERE legacy_source='personal' AND legacy_id=1"),
      /battle_requires_public|submitted_poem_battle_requires_review/);
    });

    await t.test("private match snapshots are hidden from retrieval and rejected by actions", async () => {
      const privateEntry = require("../server/data/seed/curated-verses").find(verse => verse.id === 2);
      const privateText = `${privateEntry.sadr}\n${privateEntry.ajuz}`;
      const matchId = "m3-test-private-snapshot";
      await battles.saveMatch({
        id: matchId,
        mode: "casual",
        status: "completed",
        sourceVerseId: String(privateEntry.id),
        sourceVerse: {
          id: privateEntry.id,
          sadr: privateEntry.sadr,
          ajuz: privateEntry.ajuz,
          text: privateText,
          poet: privateEntry.poet,
          provenance: "curated"
        }
      });
      const app = require("../server/index");
      const server = await new Promise(resolve => {
        const listening = app.listen(0, () => resolve(listening));
      });
      const base = `http://127.0.0.1:${server.address().port}`;
      try {
        const retrieval = await fetch(`${base}/api/battles/${matchId}`);
        assert.equal(retrieval.status, 404);
        assert.equal((await retrieval.text()).includes(privateText), false);
        const submission = await fetch(`${base}/api/battles/${matchId}/rounds/1/player-verse`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ verse: "test" })
        });
        assert.equal(submission.status, 404);
        assert.equal((await submission.text()).includes(privateText), false);
        const abandonment = await fetch(`${base}/api/battles/${matchId}/abandon`, { method: "POST" });
        assert.equal(abandonment.status, 404);
        assert.equal((await abandonment.text()).includes(privateText), false);
      } finally {
        await new Promise(resolve => server.close(resolve));
      }
    });

    await t.test("publishing a personal draft does not grant battle eligibility", async () => {
      const [poem] = await q(
        "SELECT id, submitted_by_user_id AS owner FROM poems WHERE legacy_source='personal' AND legacy_id=1");
      const { publishPoem } = require("../server/repositories/poetryRepository");
      await assert.rejects(publishPoem(poem.id, null), /not owned/);
      await publishPoem(poem.id, poem.owner);
      assert.equal((await poetry.listPublicVerses()).length, 1 + personal.poems[0].stanzas.length);
      assert.equal((await poetry.listBattleVerses("mixed", "casual")).length, 1);
    });
  } finally {
    try {
      if (closePool) await closePool();
    } finally {
      try {
        if (schemaCreated) await adminClient.query(`DROP SCHEMA "${schema}" CASCADE`);
      } finally {
        if (connected) await adminClient.end();
      }
    }
  }
});

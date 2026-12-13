require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { withTransaction, closePool } = require("./pool");
const { assertAdminTarget } = require("./config");

const DIR = path.join(__dirname, "migrations");

async function migrate() {
  return withTransaction(async client => {
    await assertAdminTarget(client);
    await client.query("SELECT pg_advisory_xact_lock(hashtext('maidan_migrate'))");
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const { rows } = await client.query("SELECT version FROM schema_migrations");
    const done = new Set(rows.map(row => row.version));
    const applied = [];
    for (const file of fs.readdirSync(DIR).filter(name => name.endsWith(".sql")).sort()) {
      if (done.has(file)) continue;
      await client.query(fs.readFileSync(path.join(DIR, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
      applied.push(file);
    }
    return applied;
  });
}

module.exports = { migrate };

if (require.main === module) {
  migrate()
    .then(applied => console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Schema already up to date."))
    .catch(err => { console.error("Migration failed:", err.message || err.code); process.exitCode = 1; })
    .finally(closePool);
}

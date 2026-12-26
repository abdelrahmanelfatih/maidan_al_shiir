require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const { getPool, closePool } = require("./pool");
const { assertAdminTarget } = require("./config");
const { importCorpusDataset } = require("./import-corpus");

const ROOT = path.join(__dirname, "../data/corpus");
const STAGED = path.join(ROOT, "raw/hallberg-prepared");
const MANIFEST = path.join(ROOT, "openiti-acquisition-manifest.json");
const SOURCE_VERSION = "10.5878/7rbh-gy93:v1";

function checkpoint(manifest) {
  const temp = MANIFEST + "." + process.pid + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(manifest, null, 2) + "\n");
  fs.renameSync(temp, MANIFEST);
}

async function run({ apply = false } = {}) {
  const staged = JSON.parse(fs.readFileSync(path.join(STAGED, "report.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  manifest.additionalSources ||= {};
  manifest.additionalSources.hallberg ||= { version: SOURCE_VERSION, books: {} };
  const acquisition = manifest.additionalSources.hallberg;
  if (acquisition.version !== SOURCE_VERSION) throw new Error("Hallberg source version mismatch");
  const db = apply ? getPool() : null;
  if (db) await assertAdminTarget(db);
  const totals = { examined: staged.length, prepared: 0, processed: 0, held: 0, extracted: 0,
    accepted: 0, pending: 0, excluded: 0, duplicates: 0, invalid: 0 };
  for (const book of staged) {
    if (!/^\d{8}$/.test(book.bookId)) throw new Error("Invalid Hallberg book ID");
    let entry = acquisition.books[book.bookId];
    if (entry?.status === "processed" && entry.sourceSha256 !== book.sourceSha256) {
      throw new Error("Prepared edition differs from the previously imported edition: " + book.bookId);
    }
    if (entry?.status !== "processed") {
      entry = { ...book };
      if (book.status === "prepared" && apply) {
        const dataset = JSON.parse(fs.readFileSync(path.join(STAGED, book.bookId + ".json"), "utf8"));
        const slug = "hallberg-hindawi-" + book.bookId;
        if (dataset.source.slug !== slug || dataset.poems.length !== book.extracted ||
            !dataset.poems.every(poem => poem.corpusSlug.startsWith(slug + "-block-"))) {
          throw new Error("Prepared dataset does not match the catalogue: " + book.bookId);
        }
        const summary = await importCorpusDataset(dataset, {
          batchSize: dataset.poems.length, screenOnImport: true, foldHistoricalOpenings: true
        });
        const { rows: [counts] } = await db.query(
          "SELECT count(*)::int AS stored, " +
          "count(*) FILTER (WHERE visibility = 'public' AND publication_status = 'published' AND acceptance_status = 'accepted')::int AS accepted, " +
          "count(*) FILTER (WHERE acceptance_status = 'pending_review')::int AS pending, " +
          "count(*) FILTER (WHERE acceptance_status = 'excluded')::int AS excluded " +
          "FROM poems WHERE corpus_slug = ANY($1::text[])",
          [dataset.poems.map(poem => poem.corpusSlug)]);
        Object.assign(entry, counts, { status: "processed", processedAt: new Date().toISOString(),
          invalid: summary.invalidRecordsCount,
          duplicates: book.extracted - summary.invalidRecordsCount - counts.stored });
        console.log(book.bookId + ": " + counts.accepted + " public, " + counts.pending + " pending, " + entry.duplicates + " duplicates");
      }
      acquisition.books[book.bookId] = entry;
      if (apply) checkpoint(manifest);
    }
    totals[entry.status] += 1;
    for (const key of ["extracted", "accepted", "pending", "excluded", "duplicates", "invalid"]) {
      totals[key] += entry[key] || 0;
    }
  }
  return totals;
}

if (require.main === module) {
  run({ apply: process.argv.includes("--import") })
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { run };


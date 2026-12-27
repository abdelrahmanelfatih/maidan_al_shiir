// Metadata-only reconciliation of already published poems with cached editions.
require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { parseNumberedOpenitiDiwan } = require("./extract-historical-poems");
const { withTransaction, closePool } = require("./pool");
const { assertAdminTarget } = require("./config");
const { normalizeText } = require("../lib/textSearch");
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require("../lib/publicationEligibility");

const root = path.join(__dirname, "../data/corpus");
const openiti = path.join(root, "raw/openiti");
const barudi = "hallberg-hindawi-41969168";

function verseKey(verses) {
  return JSON.stringify(verses.map(verse => [verse.sadr, verse.ajuz]));
}

function meterKey(label) {
  const family = normalizeText(label)
    .replace(/^(?:بحر |مجزوء |مشطور |منهوك )+/u, "")
    .replace(/ (?:تام|مجزوء|مشطور|منهوك)$/u, "")
    .replace(/^ال/u, "");
  if (family === "مخلع البسيط") return "بسيط";
  if (family === "كامل احذ") return "كامل";
  return family;
}

function cachedOpeniti(manifest) {
  const witnesses = new Map();
  for (const [version, entry] of Object.entries(manifest.collections)) {
    if (entry.status !== "processed" || !/^[A-Za-z0-9.-]+-ara\d+$/.test(version)) continue;
    const work = version.split(".").slice(0, 2).join(".");
    const cache = [path.join(openiti, "batch", version), path.join(openiti, work, version),
      path.join(openiti, work, version + ".completed")].find(file => fs.existsSync(file));
    if (!cache) continue;
    const source = entry.sourceSlug || "openiti-" + version.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const payload = fs.readFileSync(cache);
    const sha256 = createHash("sha256").update(payload).digest("hex");
    const uri = fs.existsSync(cache + ".url") ? fs.readFileSync(cache + ".url", "utf8").trim() : null;
    const { poems } = parseNumberedOpenitiDiwan(payload.toString("utf8"), {
      stableSourceLines: true,
      slugPrefix: source + "-line",
      legacyJkId: version.includes("AbuNuwasShacir") ? "JK_007604" : null,
      unnumbered: version === "0630IbnCunayn.Diwan.JK007597-ara1"
    });
    const byText = new Map();
    for (const poem of poems) {
      if (!poem.sourceMeter) continue;
      const { label, line } = poem.sourceMeter;
      const key = verseKey(poem.verses);
      const list = byText.get(key) || [];
      list.push({ slug: poem.corpusSlug, label, meter: label, sha256, uri, version,
        locator: version + ":line " + line, kind: "openiti_meter_heading" });
      byText.set(key, list);
    }
    if (witnesses.has(source)) throw new Error("Ambiguous cached OpenITI source: " + source);
    witnesses.set(source, byText);
  }
  return witnesses;
}

async function reconcile({ apply, hallbergFile }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "openiti-acquisition-manifest.json"), "utf8"));
  const witnesses = cachedOpeniti(manifest);
  const barudiEvidence = new Map();
  if (hallbergFile) {
    const book = manifest.additionalSources.hallberg.books["41969168"];
    for (const entry of JSON.parse(fs.readFileSync(hallbergFile, "utf8").replace(/^\uFEFF/, ""))) {
      if (!/^hallberg-hindawi-41969168-block-\d+$/.test(entry.slug) || entry.sha256 !== book.sourceSha256
          || !entry.locator.startsWith(book.sourceUrl + "#") || barudiEvidence.has(entry.slug)) {
        throw new Error("Unexpected Hallberg evidence record");
      }
      barudiEvidence.set(entry.slug, { ...entry, kind: "hallberg_meter_rubric" });
    }
  }
  return withTransaction(async db => {
    await assertAdminTarget(db);
    const { rows: meters } = await db.query("SELECT id, arabic_name FROM meters");
    const meterIds = new Map(meters.map(row => [meterKey(row.arabic_name), row.id]));
    const { rows } = await db.query(`
      SELECT p.id, p.corpus_slug, p.source_id, p.source_url, p.source_edition, s.slug AS source,
             json_agg(json_build_object('sadr', v.sadr, 'ajuz', v.ajuz) ORDER BY v.verse_order) AS verses
      FROM poems p JOIN sources s ON s.id = p.source_id JOIN verses v ON v.poem_id = p.id
      WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL} AND p.completeness_status = 'complete'
        AND s.slug = ANY($1::text[])
      GROUP BY p.id, s.slug
    `, [[...witnesses.keys(), ...(hallbergFile ? [barudi] : [])]]);
    const summary = { examined: rows.length, matched: {}, held: {}, headingVariants: {}, inserted: 0 };
    const records = [];
    for (const row of rows) {
      const key = verseKey(row.verses);
      let evidence;
      if (row.source === barudi) {
        const matches = barudiEvidence.get(row.corpus_slug);
        if (matches && verseKey(matches.verses) === key) evidence = matches;
      } else {
        const candidates = (witnesses.get(row.source).get(key) || []).filter(candidate =>
          (row.source_edition?.includes(candidate.version) || row.source_url?.includes(candidate.version)) &&
          (!candidate.uri || candidate.uri === row.source_url));
        evidence = candidates.find(candidate => candidate.slug === row.corpus_slug);
        if (!evidence && !row.corpus_slug?.includes("-line-") && candidates.length === 1) evidence = candidates[0];
      }
      const meterId = evidence && meterIds.get(meterKey(evidence.meter));
      if (!meterId) {
        const reason = evidence ? "unrecognized_heading" : "no_exact_unique_witness";
        summary.held[reason] = (summary.held[reason] || 0) + 1;
        if (evidence) {
          const label = evidence.label;
          summary.headingVariants[label] = (summary.headingVariants[label] || 0) + 1;
        }
        continue;
      }
      summary.matched[evidence.kind] = (summary.matched[evidence.kind] || 0) + 1;
      records.push({ poem_id: row.id, meter_id: meterId, source_id: row.source_id, source_label: evidence.label,
        source_locator: evidence.locator, source_sha256: evidence.sha256, evidence_kind: evidence.kind });
    }
    if (apply && records.length) {
      const result = await db.query(`
        INSERT INTO poem_meter_evidence
          (poem_id, meter_id, source_id, source_label, source_locator, source_sha256, evidence_kind)
        SELECT e.* FROM jsonb_to_recordset($1::jsonb) AS e(
          poem_id uuid, meter_id int, source_id int, source_label text,
          source_locator text, source_sha256 text, evidence_kind text
        )
        JOIN poems p ON p.id = e.poem_id AND p.source_id = e.source_id
        JOIN sources s ON s.id = p.source_id WHERE ${PUBLIC_POEM_ELIGIBILITY_SQL}
        ON CONFLICT (poem_id) DO NOTHING
      `, [JSON.stringify(records)]);
      summary.inserted = result.rowCount;
    }
    return summary;
  });
}

if (require.main === module) {
  const hallbergIndex = process.argv.indexOf("--hallberg-evidence");
  reconcile({ apply: process.argv.includes("--apply"),
    hallbergFile: hallbergIndex < 0 ? null : process.argv[hallbergIndex + 1] })
    .then(summary => console.log(JSON.stringify(summary, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { withTransaction, closePool } = require("./pool");
const { classifyPoemForAcceptance } = require("../lib/corpusAcceptance");

async function screenCorpus({ apply = true, batchSize = 500 } = {}) {
  const report = {
    scanned: 0,
    automatedPass: 0,
    contextualReview: 0,
    technicalFailures: 0,
    rightsBlockers: 0,
    recordsRestricted: 0,
    reasonCounts: {},
    samples: { contextualReview: [], technicalFailures: [], rightsBlockers: [] }
  };
  const rows = await withTransaction(async db => {
    const { rows: poems } = await db.query(`
      SELECT p.id, p.title, po.name AS poet, p.completeness_status AS "completenessStatus",
             p.provenance_status AS "provenanceStatus", p.copyright_status AS "copyrightStatus",
             p.source_id AS "sourceId",
             COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "sourceUrl",
             s.attribution_information AS "attributionEvidence",
             s.license_information AS "licenseEvidence"
      FROM poems p
      JOIN poets po ON po.id = p.poet_id
      LEFT JOIN sources s ON s.id = p.source_id
      WHERE p.visibility = 'public' AND p.publication_status = 'published'
      ORDER BY p.id
    `);
    const { rows: verses } = await db.query(`
      SELECT poem_id AS "poemId", verse_order AS "verseOrder", unit_type AS "unitType",
             sadr, ajuz, text
      FROM verses ORDER BY poem_id, verse_order
    `);
    const byPoem = new Map();
    for (const verse of verses) {
      if (!byPoem.has(verse.poemId)) byPoem.set(verse.poemId, []);
      byPoem.get(verse.poemId).push(verse);
    }
    return poems.map(poem => ({ poem, verses: byPoem.get(poem.id) || [] }));
  });

  report.scanned = rows.length;
  const decisions = rows.map(({ poem, verses }) => {
    const decision = classifyPoemForAcceptance(poem, verses);
    for (const reason of decision.reasonCodes) report.reasonCounts[reason] = (report.reasonCounts[reason] || 0) + 1;
    if (decision.acceptanceStatus === "accepted") report.automatedPass += 1;
    if (decision.acceptanceStatus === "pending_review") report.contextualReview += 1;
    if (decision.technicalCodes.length) report.technicalFailures += 1;
    if (decision.rightsCodes.length) report.rightsBlockers += 1;
    const sample = { id: poem.id, title: poem.title, reasonCodes: decision.reasonCodes };
    if (decision.acceptanceStatus === "pending_review" && report.samples.contextualReview.length < 10) report.samples.contextualReview.push(sample);
    if (decision.technicalCodes.length && report.samples.technicalFailures.length < 10) report.samples.technicalFailures.push(sample);
    if (decision.rightsCodes.length && report.samples.rightsBlockers.length < 10) report.samples.rightsBlockers.push(sample);
    const contextOnly = decision.sensitiveCodes.length > 0 &&
      [decision.technicalStatus, decision.rightsStatus, decision.authenticityStatus, decision.boundaryStatus]
        .every(status => status === "accepted");
    return { poem, decision, contextOnly };
  });

  if (apply) {
    for (let start = 0; start < decisions.length; start += batchSize) {
      const batch = decisions.slice(start, start + batchSize);
      await withTransaction(async db => {
        for (const { poem, decision, contextOnly } of batch) {
          // A lexical signal alone never withdraws an existing public poem.
          // Preserve recorded decisions rather than replacing them with an automated pass.
          if (contextOnly || decision.acceptanceStatus === "accepted") continue;
          const restricted = decision.acceptanceStatus !== "accepted";
          if (restricted) report.recordsRestricted += 1;
          await db.query(`
            UPDATE poems
            SET acceptance_status = $2,
                acceptance_reason_codes = $3,
                acceptance_evidence = $4,
                authenticity_status = $5,
                literary_significance_status = 'pending_review',
                text_integrity_status = $6,
                content_suitability_status = $7,
                boundary_status = $8,
                visibility = CASE WHEN $9 THEN 'private' ELSE visibility END,
                publication_status = CASE WHEN $9 THEN 'pending_review' ELSE publication_status END,
                moderation_approved = CASE WHEN $9 THEN false ELSE moderation_approved END,
                needs_verification = CASE WHEN $9 THEN true ELSE needs_verification END,
                updated_at = now()
            WHERE id = $1
          `, [
            poem.id,
            decision.acceptanceStatus,
            decision.reasonCodes,
            decision.evidence,
            decision.authenticityStatus,
            decision.technicalStatus,
            decision.contentStatus,
            decision.boundaryStatus,
            restricted
          ]);
        }
      });
    }
  }
  report.applied = apply;
  report.screenedAt = new Date().toISOString();
  return report;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const report = await screenCorpus({ apply: !dryRun });
  const outDir = path.join(__dirname, "..", "data", "corpus", "reports");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `acceptance-screen-${new Date().toISOString().slice(0, 10)}.json`);
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ ...report, reportPath: outPath }, null, 2));
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; }).finally(closePool);
module.exports = { screenCorpus };

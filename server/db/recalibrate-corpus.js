require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const { withTransaction, closePool } = require("./pool");
const { assertAdminTarget } = require("./config");
const { classifyPoemForAcceptance, LEGACY_SCREEN_EVIDENCE } = require("../lib/corpusAcceptance");
const { isPublicationEligible } = require("../lib/publicationEligibility");

const LEGACY_REASONS = ["sensitive_explicit_sexual", "sensitive_wine"];

async function recalibrate({ apply = false } = {}) {
  const report = { apply, legacyCandidates: 0, eligibleToRestore: 0, stillHeld: 0,
    nonContentBlockers: 0, restored: 0, publicScanned: 0, newlyFlagged: 0, restricted: 0,
    retainedReasons: {}, newReasons: {} };
  let cursor = null;
  while (true) {
    const last = await withTransaction(async db => {
      if (apply && cursor === null) await assertAdminTarget(db);
      const { rows } = await db.query(
        "SELECT p.id, p.title, po.name AS poet, p.visibility, " +
        "p.completeness_status AS \"completenessStatus\", p.provenance_status AS \"provenanceStatus\", " +
        "p.copyright_status AS \"copyrightStatus\", p.source_id AS \"sourceId\", " +
        "COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS \"sourceUrl\", " +
        "COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) AS \"provenanceEvidence\", " +
        "s.attribution_information AS \"attributionEvidence\", s.license_information AS \"licenseEvidence\", " +
        "p.authenticity_status, p.text_integrity_status, p.boundary_status " +
        "FROM poems p JOIN poets po ON po.id = p.poet_id LEFT JOIN sources s ON s.id = p.source_id " +
        "WHERE ($1::uuid IS NULL OR p.id > $1) AND (" +
        "(p.visibility = 'public' AND p.publication_status = 'published' AND p.acceptance_status = 'accepted') OR " +
        "(p.visibility = 'private' AND p.publication_status = 'pending_review' AND p.acceptance_status = 'pending_review' " +
        "AND p.content_suitability_status = 'pending_review' AND p.moderation_approved IS FALSE AND p.needs_verification IS TRUE " +
        "AND p.acceptance_evidence = $2 AND cardinality(p.acceptance_reason_codes) > 0 " +
        "AND p.acceptance_reason_codes <@ $3::text[])) ORDER BY p.id LIMIT 500" + (apply ? " FOR UPDATE OF p" : ""),
        [cursor, LEGACY_SCREEN_EVIDENCE, LEGACY_REASONS]);
      if (!rows.length) return null;
      const { rows: verses } = await db.query(
        "SELECT poem_id, verse_order AS \"verseOrder\", unit_type AS \"unitType\", sadr, ajuz, text " +
        "FROM verses WHERE poem_id = ANY($1::uuid[]) ORDER BY poem_id, verse_order",
        [rows.map(row => row.id)]);
      const byPoem = new Map(rows.map(row => [row.id, []]));
      for (const verse of verses) byPoem.get(verse.poem_id).push(verse);
      for (const poem of rows) {
        const decision = classifyPoemForAcceptance(poem, byPoem.get(poem.id));
        if (poem.visibility === "public") {
          report.publicScanned += 1;
          if (!decision.sensitiveCodes.length) continue;
          report.newlyFlagged += 1;
          tally(report.newReasons, decision.sensitiveCodes);
          if (apply) {
            await db.query("UPDATE poems SET visibility = 'private', publication_status = 'pending_review', " +
              "moderation_approved = false, needs_verification = true, acceptance_status = $2, " +
              "content_suitability_status = 'pending_review', acceptance_reason_codes = $3, " +
              "acceptance_evidence = $4, text_integrity_status = $5, updated_at = now() WHERE id = $1",
              [poem.id, decision.acceptanceStatus, decision.reasonCodes, decision.evidence, decision.technicalStatus]);
            report.restricted += 1;
          }
          continue;
        }
        report.legacyCandidates += 1;
        const candidate = { ...poem, ...PUBLIC_STATE };
        const eligible = [poem.authenticity_status, poem.text_integrity_status, poem.boundary_status,
          decision.authenticityStatus, decision.technicalStatus, decision.boundaryStatus,
          decision.rightsStatus].every(status => status === "accepted") &&
          isPublicationEligible(candidate);
        if (!eligible) report.nonContentBlockers += 1;
        if (!eligible || decision.acceptanceStatus !== "accepted") {
          report.stillHeld += 1;
          tally(report.retainedReasons, decision.reasonCodes.filter(code => code !== "automated_policy_pass"));
          continue;
        }
        report.eligibleToRestore += 1;
        if (apply) {
          await db.query("UPDATE poems SET visibility = 'public', publication_status = 'published', " +
            "moderation_approved = true, needs_verification = false, acceptance_status = 'accepted', " +
            "content_suitability_status = 'accepted', acceptance_reason_codes = ARRAY['legacy_content_signal_resolved_v2'], " +
            "acceptance_evidence = $2, updated_at = now() WHERE id = $1",
            [poem.id, decision.evidence + " Restored after an exclusive legacy content hold."]);
          report.restored += 1;
        }
      }
      return rows.at(-1).id;
    });
    if (!last) break;
    cursor = last;
  }
  return report;
}

const PUBLIC_STATE = Object.freeze({
  visibility: "public", publicationStatus: "published", moderationApproved: true, needsVerification: false,
  acceptanceStatus: "accepted"
});

function tally(counts, reasons) {
  for (const reason of reasons) counts[reason] = (counts[reason] || 0) + 1;
}

if (require.main === module) {
  recalibrate({ apply: process.argv.includes("--apply") })
    .then(report => {
      if (report.apply) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const reportPath = path.join(__dirname, "../data/corpus/reports", `acceptance-calibration-v2-${timestamp}.json`);
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
      }
      console.log(JSON.stringify(report, null, 2));
    })
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { recalibrate };


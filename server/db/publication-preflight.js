require('dotenv').config();

const { assertAdminTarget } = require('./config');
const { getPool, closePool } = require('./pool');
const { getPublicationEligibilityFailures } = require('../lib/publicationEligibility');

async function runPublicationPreflight() {
  const client = await getPool().connect();
  let transactionStarted = false;
  let transactionFinished = false;

  try {
    await client.query('BEGIN READ ONLY');
    transactionStarted = true;
    await assertAdminTarget(client);
    const { rows } = await client.query(`
      SELECT p.id::text AS id,
             p.legacy_source AS "legacySource",
             p.legacy_id AS "legacyId",
             p.visibility,
             p.publication_status AS "publicationStatus",
             p.moderation_approved AS "moderationApproved",
             p.provenance_status AS "provenanceStatus",
             p.copyright_status AS "copyrightStatus",
             p.needs_verification AS "needsVerification",
             p.source_id AS "sourceId",
             COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "sourceUrl",
             s.attribution_information AS "attributionEvidence",
             COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) AS "provenanceEvidence",
             s.license_information AS "licenseEvidence"
      FROM poems p
      LEFT JOIN sources s ON s.id = p.source_id
      WHERE p.visibility = 'public' AND p.publication_status = 'published'
      ORDER BY p.created_at, p.id
    `);
    const failures = rows.map(row => ({
      id: row.id,
      legacySource: row.legacySource,
      legacyId: row.legacyId,
      reasons: getPublicationEligibilityFailures(row)
    })).filter(record => record.reasons.length > 0);

    await client.query('COMMIT');
    transactionFinished = true;
    return {
      publishedCandidates: rows.length,
      eligible: rows.length - failures.length,
      failures
    };
  } catch (error) {
    if (transactionStarted && !transactionFinished) {
      await client.query('ROLLBACK').catch(() => {});
    }
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  try {
    const report = await runPublicationPreflight();
    console.log(`Published candidates: ${report.publishedCandidates}`);
    console.log(`Eligible under publication policy: ${report.eligible}`);
    console.log(`Ineligible published records: ${report.failures.length}`);
    for (const record of report.failures) {
      const source = record.legacySource || 'unknown';
      const legacyId = record.legacyId === null ? 'none' : record.legacyId;
      console.log(`id=${record.id} legacy=${source}:${legacyId} reasons=${record.reasons.join(',')}`);
    }
  } catch (error) {
    console.error(`Publication preflight failed (${error.code || 'database check failed'}).`);
    process.exitCode = 1;
  }
  try {
    await closePool();
  } catch (error) {
    console.error(`Publication preflight cleanup failed (${error.code || 'database cleanup failed'}).`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = { runPublicationPreflight };

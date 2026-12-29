require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { getPool, closePool } = require('./pool');

async function buildFinalReport() {
  const db = getPool();
  const { rows: [groups] } = await db.query(`
    SELECT count(*)::int AS assessed,
      count(*) FILTER (WHERE review_group='A')::int AS group_a,
      count(*) FILTER (WHERE review_group='B')::int AS group_b,
      count(*) FILTER (WHERE review_group='C')::int AS group_c,
      count(*) FILTER (WHERE review_group='D')::int AS group_d,
      count(*) FILTER (WHERE assessment_status='accepted')::int AS accepted,
      count(*) FILTER (WHERE assessment_status='unresolved')::int AS unresolved,
      count(*) FILTER (WHERE assessment_status='blocked')::int AS blocked
    FROM archival_reconciliation_assessments`);
  const { rows: [ledger] } = await db.query(`
    SELECT count(*)::int AS decisions,
      count(*) FILTER (WHERE decision='approved_for_archive')::int AS approved,
      count(*) FILTER (WHERE policy_version IS NOT NULL)::int AS policy_versioned
    FROM poem_archival_reviews`);
  const { rows: [corpus] } = await db.query(`
    SELECT count(DISTINCT p.id) FILTER (WHERE p.visibility='public' AND p.publication_status='published')::int AS public_poems,
      count(v.id) FILTER (WHERE p.visibility='public' AND p.publication_status='published')::int AS public_verses,
      count(DISTINCT p.id) FILTER (WHERE p.visibility='private' AND p.publication_status='pending_review'
        AND p.acceptance_reason_codes && ARRAY['sensitive_explicit_sexual','sensitive_wine','sensitive_wine_context','sensitive_group_abuse'])::int AS contextual_private,
      count(DISTINCT p.id) FILTER (WHERE a.assessment_status='blocked')::int AS blocked_assessments,
      count(DISTINCT p.id) FILTER (WHERE a.assessment_status='unresolved')::int AS unresolved_assessments,
      count(DISTINCT p.id) FILTER (WHERE a.assessment_status='accepted' AND (p.battle_eligible OR p.ranked_battle_eligible OR p.is_standalone_eligible))::int AS accepted_with_game_flags,
      count(DISTINCT p.id) FILTER (WHERE a.assessment_status='accepted')::int AS restored_poems,
      count(v.id) FILTER (WHERE a.assessment_status='accepted')::int AS restored_verses
    FROM poems p LEFT JOIN verses v ON v.poem_id=p.id
    LEFT JOIN archival_reconciliation_assessments a ON a.poem_id=p.id`);
  const { rows: [isolation] } = await db.query(`
    SELECT count(*) FILTER (WHERE a.assessment_status='accepted' AND (p.battle_eligible OR p.ranked_battle_eligible OR p.is_standalone_eligible))::int AS violations,
      count(*) FILTER (WHERE a.review_group='D' AND (p.visibility='public' OR p.publication_status='published'))::int AS blocked_exposed
    FROM archival_reconciliation_assessments a JOIN poems p ON p.id=a.poem_id`);
  const { rows: blockerCounts } = await db.query(`
    SELECT code, count(*)::int AS total
    FROM archival_reconciliation_assessments a, unnest(a.independent_blockers) AS code
    WHERE a.review_group='D' GROUP BY code ORDER BY code`);
  const report = {
    schema: 'diwan.archival-reconciliation.final.v1',
    generatedAt: new Date().toISOString(),
    policyVersion: 'docs/diwan-acceptance-policy.md@2026-12-29',
    authorization: 'Project owner: conditional authorization for qualifying historical literary witnesses',
    completion: { originalManifestRecords: 2078, ...groups, remainingUnassessed: Math.max(0, 2078 - groups.assessed) },
    archivalLedger: ledger,
    corpus,
    isolation,
    remainingBlockerCodes: blockerCounts,
    methodology: {
      deterministicLocalProcessing: true,
      externalAiCalls: 0,
      batchSize: 100,
      passageEvidence: 'signal-bearing verse orders, whole-witness SHA-256, source and rights evidence stored per assessment',
      unresolvedC: 'specific curator or subject-matter expert question stored; not represented as rejection',
      independentD: 'source, rights, attribution, boundary, or text-integrity blockers retained private'
    },
    safeguards: { originalPoetryModified: false, fannOrFlopRightsReopened: false, meterClassificationStarted: false }
  };
  const output = path.join(__dirname, '..', 'data', 'corpus', 'reports', 'archival-reconciliation-final.json');
  fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return { output, report };
}

if (require.main === module) buildFinalReport().then(result => console.log(JSON.stringify(result, null, 2)))
  .catch(error => { console.error(error.stack || error.message); process.exitCode = 1; })
  .finally(closePool);
module.exports = { buildFinalReport };

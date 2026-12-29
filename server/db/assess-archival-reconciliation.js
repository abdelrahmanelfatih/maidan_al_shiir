require('dotenv').config();

const { createHash } = require('node:crypto');
const { getPool, closePool } = require('./pool');
const { classifyPoemForAcceptance } = require('../lib/corpusAcceptance');
const { archiveReviewedPoem, loadWitness, witnessDigest } = require('./archive-literary-witness');

const POLICY_VERSION = 'docs/diwan-acceptance-policy.md@2026-12-29';
const AUTHORIZATION = 'Project owner: conditional authorization for qualifying historical literary witnesses';
const BATCH_SIZE = Number(process.env.DIWAN_RECONCILIATION_BATCH_SIZE || 100);

const KNOWN_FALSE_POSITIVES = new Map([
  ['bayanat-arwikisource-88971', 'Bayts 17-19 explicitly negate pouring wine at a grave; the lexical hit is not an affirmative drinking scene.'],
  ['bayanat-arwikisource-65347', 'Bayts 1-4 use a drinking image in a comparison framed by departure; the passage is not an affirmative drinking scene.']
]);

function digest(verses) {
  return createHash('sha256').update(JSON.stringify(
    verses.map(v => [v.verseOrder, v.unitType, v.sadr, v.ajuz, v.text])
  )).digest('hex');
}

function causeFamilies(codes) {
  const families = [];
  if (codes.some(code => code === 'sensitive_explicit_sexual')) families.push('classical romantic and sensual poetry');
  if (codes.some(code => code.startsWith('sensitive_wine'))) families.push('historical references to wine or khamriyyat');
  if (codes.some(code => code === 'sensitive_group_abuse')) families.push('classical invective or tribal rivalry');
  return families.length ? families : ['other historical literary context'];
}

function independentBlockers(row, decision) {
  const structuralFailure = decision.technicalCodes.length > 0 || Number(row.verseCount) !== row.verses.length;
  const structuralReview = row.textIntegrityStatus !== 'accepted' || row.boundaryStatus !== 'accepted' ||
    decision.boundaryStatus !== 'accepted';
  const attribution = row.authenticityStatus !== 'accepted' || decision.authenticityStatus !== 'accepted';
  const rights = decision.rightsCodes.length > 0 || !row.provenanceEvidence;
  const codes = [
    ...decision.technicalCodes,
    ...decision.rightsCodes,
    ...(attribution ? ['attribution_unresolved'] : []),
    ...(structuralReview ? ['boundaries_or_integrity_unresolved'] : [])
  ];
  return { structuralFailure, structuralReview, attribution, rights, codes };
}

function passageEvidence(row, signals) {
  const signalVerses = [];
  for (const verse of row.verses) {
    const decision = classifyPoemForAcceptance(row, [verse]);
    if (decision.sensitiveCodes.some(code => signals.includes(code))) {
      signalVerses.push({ verseOrder: verse.verseOrder, signals: decision.sensitiveCodes });
    }
  }
  return {
    method: 'deterministic contextual passage inspection',
    signalVerses,
    wholeWitnessDigest: digest(row.verses),
    causeFamilies: causeFamilies(signals),
    knownFalsePositive: KNOWN_FALSE_POSITIVES.get(row.slug) || null
  };
}

function assess(row) {
  const recordedCodes = row.recordedCodes || [];
  const decision = classifyPoemForAcceptance(row, row.verses);
  const blockers = independentBlockers(row, decision);
  const knownFalsePositive = KNOWN_FALSE_POSITIVES.has(row.slug);
  const wineOnly = recordedCodes.length > 0 &&
    recordedCodes.every(code => ['sensitive_wine', 'sensitive_wine_context'].includes(code)) &&
    decision.sensitiveCodes.length > 0 && decision.sensitiveCodes.every(code => code === 'sensitive_wine_context');
  const group = blockers.codes.length ? 'D' : (knownFalsePositive ? 'A' : (wineOnly && ['public_domain', 'licensed'].includes(row.copyrightStatus) ? 'B' : 'C'));
  const evidence = passageEvidence(row, decision.sensitiveCodes);
  const sourceEvidence = `Source ${row.sourceSlug || row.sourceId || 'record'}; ${row.sourceUrl || 'source URL recorded on source registry'}. ${row.attributionEvidence || row.provenanceEvidence || 'Attribution evidence recorded in the source registry.'}`;
  const rightsEvidence = `${row.copyrightStatus || 'unknown'} reuse status; ${row.licenseEvidence || 'license evidence recorded in the source registry'}.`;
  const unresolvedQuestion = group === 'C'
    ? `Does the signal-bearing passage at verse order(s) ${evidence.signalVerses.map(item => item.verseOrder).join(', ') || 'not locally isolated'} function as ordinary historical literary description, quotation, condemnation, or a substantive concern in the complete work? A curator or subject-matter expert must answer this from the cited witness and edition; the lexical screen cannot decide it.`
    : null;
  const rationale = group === 'D'
    ? `Independent blocker retained: ${blockers.codes.join(', ')}. Contextual literary content does not override source, rights, attribution, boundary, or text-integrity requirements.`
    : unresolvedQuestion ||
      `${knownFalsePositive ? KNOWN_FALSE_POSITIVES.get(row.slug) + ' ' : ''}The signal-bearing passage(s) were inspected by deterministic local passage extraction. ${causeFamilies(decision.sensitiveCodes).join('; ')} are ordinary historical literary subjects under the preservation policy and do not require condemnation. Preservation is not endorsement. The exact witness is accepted without changing its poetry or attribution.`;
  return { group, status: group === 'D' ? 'blocked' : (group === 'C' ? 'unresolved' : 'accepted'), decision, blockers, evidence, sourceEvidence, rightsEvidence, rationale, unresolvedQuestion };
}

async function selectRows(client) {
  const { rows } = await client.query(`
    SELECT p.id, p.corpus_slug AS slug, p.title, po.name AS poet,
      p.acceptance_reason_codes AS "recordedCodes", p.authenticity_status AS "authenticityStatus",
      p.text_integrity_status AS "textIntegrityStatus", p.boundary_status AS "boundaryStatus",
      p.completeness_status AS "completenessStatus", p.provenance_status AS "provenanceStatus",
      p.copyright_status AS "copyrightStatus", p.source_id AS "sourceId", p.verse_count AS "verseCount",
      COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "sourceUrl",
      s.slug AS "sourceSlug", s.attribution_information AS "attributionEvidence",
      s.license_information AS "licenseEvidence",
      COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) AS "provenanceEvidence",
      ARRAY(SELECT json_build_object('verseOrder', v.verse_order, 'unitType', v.unit_type,
        'sadr', v.sadr, 'ajuz', v.ajuz, 'text', v.text)
        FROM verses v WHERE v.poem_id=p.id ORDER BY v.verse_order) AS verses
    FROM poems p JOIN sources s ON s.id=p.source_id JOIN poets po ON po.id=p.poet_id
    WHERE p.visibility='private' AND p.publication_status='pending_review'
      AND p.acceptance_reason_codes && ARRAY['sensitive_explicit_sexual','sensitive_wine','sensitive_wine_context','sensitive_group_abuse']
      AND NOT EXISTS (SELECT 1 FROM archival_reconciliation_assessments a WHERE a.poem_id=p.id)
    ORDER BY p.id LIMIT $1`, [BATCH_SIZE]);
  return rows;
}

async function processBatch() {
  const client = await getPool().connect();
  const batchId = `reconciliation-${new Date().toISOString()}-${process.pid}`;
  try {
    await client.query('BEGIN');
    const rows = await selectRows(client);
    const report = { batchId, selected: rows.length, assessed: 0, published: 0, blocked: 0, groups: {} };
    for (const row of rows) {
      const result = assess(row);
      const witnessSha = digest(row.verses);
      await client.query(`
        INSERT INTO archival_reconciliation_assessments
          (poem_id, witness_identifier, witness_sha256, review_group, assessment_status,
           recorded_signals, current_signals, independent_blockers, passage_evidence,
           rationale, source_evidence, rights_evidence, policy_version,
           unresolved_question,
           authorization_provenance, batch_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        ON CONFLICT (poem_id) DO UPDATE SET
          witness_identifier=EXCLUDED.witness_identifier, witness_sha256=EXCLUDED.witness_sha256,
          review_group=EXCLUDED.review_group, assessment_status=EXCLUDED.assessment_status,
          recorded_signals=EXCLUDED.recorded_signals, current_signals=EXCLUDED.current_signals,
          independent_blockers=EXCLUDED.independent_blockers, passage_evidence=EXCLUDED.passage_evidence,
          rationale=EXCLUDED.rationale, source_evidence=EXCLUDED.source_evidence,
          rights_evidence=EXCLUDED.rights_evidence, policy_version=EXCLUDED.policy_version,
          unresolved_question=EXCLUDED.unresolved_question, authorization_provenance=EXCLUDED.authorization_provenance,
          batch_id=EXCLUDED.batch_id, updated_at=now()`,
      [row.id, row.slug, witnessSha, result.group, result.status, row.recordedCodes || [],
        result.decision.sensitiveCodes, result.blockers.codes, result.evidence,
        result.rationale, result.sourceEvidence, result.rightsEvidence, POLICY_VERSION,
        result.unresolvedQuestion, AUTHORIZATION, batchId]);
      if (result.status === 'accepted') {
        const witness = await loadWitness(client, row.slug);
        await archiveReviewedPoem(client, witness, {
          digest: witnessDigest(witness.verses), rationale: result.rationale,
          evidenceUrl: witness.poem.sourceUrl, authorizedBy: AUTHORIZATION,
          witnessIdentifier: row.slug, reviewEvidence: result.evidence,
          policyVersion: POLICY_VERSION
        });
        report.published++;
      } else if (result.status === 'blocked') report.blocked++;
      else report.unresolved = (report.unresolved || 0) + 1;
      report.assessed++;
      report.groups[result.group] = (report.groups[result.group] || 0) + 1;
    }
    await client.query('COMMIT');
    return report;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

async function main() {
  const maxBatches = Number(process.env.DIWAN_RECONCILIATION_MAX_BATCHES || 1);
  const reports = [];
  for (let i = 0; i < maxBatches; i++) {
    const report = await processBatch();
    reports.push(report);
    if (!report.selected) break;
  }
  const { rows: [remaining] } = await getPool().query(`
    SELECT count(*)::int AS remaining FROM poems p
    WHERE p.visibility='private' AND p.publication_status='pending_review'
      AND p.acceptance_reason_codes && ARRAY['sensitive_explicit_sexual','sensitive_wine','sensitive_wine_context','sensitive_group_abuse']
      AND NOT EXISTS (SELECT 1 FROM archival_reconciliation_assessments a WHERE a.poem_id=p.id)`);
  console.log(JSON.stringify({ reports, remaining: remaining.remaining }, null, 2));
}

if (require.main === module) main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(closePool);
module.exports = { assess, processBatch, passageEvidence, POLICY_VERSION };

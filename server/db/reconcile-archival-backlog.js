require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { createHash } = require('node:crypto');
const { getPool, closePool } = require('./pool');
const { classifyPoemForAcceptance } = require('../lib/corpusAcceptance');

// This is a read-only reconciliation. It deliberately does not call the
// archival publisher and does not change publication, visibility, or flags.
const KNOWN_FALSE_POSITIVES = new Map([
  ['bayanat-arwikisource-88971', {
    evidence: 'Bayts 17-19 explicitly negate pouring wine at a grave; the lexical hit is not a drinking scene.',
    locator: 'bayts 17-19',
    family: 'historical religious or cultural context'
  }],
  ['bayanat-arwikisource-65347', {
    evidence: 'Bayts 1-4 use the drinking image in a comparison framed by departure; the passage is not evidence of an affirmative drinking scene.',
    locator: 'bayts 1-4',
    family: 'demonstrable lexical/comparative false positive'
  }]
]);

function digest(verses) {
  return createHash('sha256').update(JSON.stringify(
    verses.map(v => [v.verseOrder, v.unitType, v.sadr, v.ajuz, v.text])
  )).digest('hex');
}

function causeFamilies(record) {
  const codes = new Set([...record.recordedCodes, ...record.currentSignals]);
  const families = [];
  if ([...codes].some(code => code.includes('explicit_sexual'))) {
    families.push('classical romantic and sensual poetry');
  }
  if ([...codes].some(code => code.includes('wine'))) {
    families.push('historical references to wine');
    families.push('khamriyyat or wine-scene signal');
  }
  if ([...codes].some(code => code.includes('group_abuse'))) {
    families.push('classical invective / tribal rivalry');
  }
  // These families are literary review labels, not automated conclusions.
  if (!families.length) families.push('other historically appropriate literary material');
  return families;
}

async function reconcileArchivalBacklog() {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN READ ONLY');
    const { rows } = await client.query(`
      SELECT p.id::text AS id, p.corpus_slug AS slug, p.title, po.name AS poet,
        p.acceptance_reason_codes AS "recordedCodes",
        p.authenticity_status AS "authenticityStatus",
        p.text_integrity_status AS "textIntegrityStatus",
        p.boundary_status AS "boundaryStatus",
        p.completeness_status AS "completenessStatus",
        p.provenance_status AS "provenanceStatus",
        p.copyright_status AS "copyrightStatus", p.source_id AS "sourceId",
        COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "sourceUrl",
        s.slug AS "sourceSlug", s.attribution_information AS "attributionEvidence",
        s.license_information AS "licenseEvidence",
        COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) AS "provenanceEvidence",
        p.verse_count AS "verseCount",
        ARRAY(SELECT json_build_object('verseOrder', v.verse_order, 'unitType', v.unit_type,
          'sadr', v.sadr, 'ajuz', v.ajuz, 'text', v.text)
          FROM verses v WHERE v.poem_id=p.id ORDER BY v.verse_order) AS verses
      FROM poems p
      LEFT JOIN sources s ON s.id=p.source_id
      LEFT JOIN poets po ON po.id=p.poet_id
      WHERE p.visibility='private' AND p.publication_status='pending_review'
      ORDER BY p.id
    `);

    const records = [];
    for (const row of rows) {
      const recordedCodes = row.recordedCodes || [];
      const contextual = recordedCodes.some(code => code.startsWith('sensitive_'));
      if (!contextual) continue;
      const decision = classifyPoemForAcceptance(row, row.verses);
      const structuralFailure = decision.technicalCodes.length > 0 || row.verseCount !== row.verses.length;
      const structuralReview = row.textIntegrityStatus !== 'accepted' || row.boundaryStatus !== 'accepted' ||
        decision.boundaryStatus !== 'accepted';
      const attribution = row.authenticityStatus !== 'accepted' || decision.authenticityStatus !== 'accepted';
      const rights = decision.rightsCodes.length > 0 || !row.provenanceEvidence;
      const independentBlockers = {
        structuralFailure, structuralReview, attribution, rights,
        codes: [...decision.technicalCodes, ...decision.rightsCodes,
          ...(attribution ? ['attribution_unresolved'] : []),
          ...(structuralReview ? ['boundaries_or_integrity_unresolved'] : [])]
      };
      const knownFalsePositive = KNOWN_FALSE_POSITIVES.get(row.slug);
      let group;
      if (independentBlockers.structuralFailure || independentBlockers.structuralReview ||
          independentBlockers.attribution || independentBlockers.rights) {
        group = 'D_independent_source_rights_or_integrity_blocker';
      } else if (knownFalsePositive) {
        group = 'A_demonstrable_screening_false_positive';
      } else if (recordedCodes.length &&
          recordedCodes.every(code => ['sensitive_wine', 'sensitive_wine_context'].includes(code)) &&
          decision.sensitiveCodes.every(code => code === 'sensitive_wine_context') &&
          row.copyrightStatus === 'public_domain') {
        // A literal drinking scene need not condemn drinking. This proposal
        // relies on this record's accepted historical attribution and gates,
        // not on a sample or on the author's popularity. Owner approval remains
        // separate from this read-only recommendation.
        group = 'B_historical_literary_preservation';
      } else {
        group = 'C_further_contextual_or_expert_review';
      }
      records.push({
        id: row.id, slug: row.slug, title: row.title, poet: row.poet,
        group, recordedCodes, currentSignals: decision.sensitiveCodes,
        causeFamilies: causeFamilies({ recordedCodes, currentSignals: decision.sensitiveCodes }),
        independentBlockers, authenticityStatus: row.authenticityStatus,
        textIntegrityStatus: row.textIntegrityStatus, boundaryStatus: row.boundaryStatus,
        completenessStatus: row.completenessStatus, provenanceStatus: row.provenanceStatus,
        copyrightStatus: row.copyrightStatus, sourceId: row.sourceId,
        sourceSlug: row.sourceSlug, sourceUrl: row.sourceUrl,
        attributionEvidence: row.attributionEvidence, licenseEvidence: row.licenseEvidence,
        provenanceEvidence: Boolean(row.provenanceEvidence), verseCount: row.verseCount,
        actualVerseRows: row.verses.length, witnessSha256: digest(row.verses),
        evidence: knownFalsePositive?.evidence || (group === 'B_historical_literary_preservation'
          ? 'Accepted attribution, integrity and boundaries; cleared public-domain source evidence; recorded and current holds concern wine only. Literal drinking and khamriyyat are permitted literary subjects; condemnation is not required.' :
          'Existing deterministic signal only; no individual passage-level acceptance decision recorded.'),
        locator: knownFalsePositive?.locator || null,
        restorationEligible: ['A_demonstrable_screening_false_positive', 'B_historical_literary_preservation'].includes(group)
      });
    }

    const counts = records.reduce((acc, record) => {
      acc[record.group] = (acc[record.group] || 0) + 1;
      return acc;
    }, {});
    const causeCounts = {};
    for (const record of records) for (const family of record.causeFamilies) {
      causeCounts[family] = (causeCounts[family] || 0) + 1;
    }
    const candidateRecords = records.filter(r => r.restorationEligible);
    const candidateVerses = candidateRecords.reduce((sum, r) => sum + Number(r.verseCount || 0), 0);
    const contextOnly = records.filter(r => r.group !== 'D_independent_source_rights_or_integrity_blocker');
    const contextOnlyVerses = contextOnly.reduce((sum, r) => sum + Number(r.verseCount || 0), 0);
    const manifest = {
      schema: 'diwan.archival-reconciliation.v1',
      generatedAt: new Date().toISOString(),
      policy: 'docs/diwan-acceptance-policy.md',
      audit: { pendingPrivateRecords: rows.length, contextualRecords: records.length,
        contextOnlyRecords: contextOnly.length, independentBlockerRecords: counts.D_independent_source_rights_or_integrity_blocker || 0 },
      decision: {
        A: { count: counts.A_demonstrable_screening_false_positive || 0, ownerApprovalRequired: true,
          criterion: 'Existing cited passage evidence demonstrates a lexical false positive and all independent gates pass.' },
        B: { count: counts.B_historical_literary_preservation || 0, ownerApprovalRequired: true,
          criterion: 'Record-level independent gates pass, public-domain rights are cleared, and recorded/current holds concern wine only; no condemnation requirement.' },
        C: { count: counts.C_further_contextual_or_expert_review || 0, ownerApprovalRequired: true,
          criterion: 'Contextual signal remains or the existing evidence is insufficient to resolve the work without expert/curator review.' },
        D: { count: counts.D_independent_source_rights_or_integrity_blocker || 0, ownerApprovalRequired: false,
          criterion: 'Keep separate until source, rights, attribution, boundary, or integrity blockers are independently resolved.' },
        E: { count: 0, ownerApprovalRequired: true,
          criterion: 'No unsuitable material is inferred from a keyword; a future explicit editorial decision must be recorded here.' }
      },
      causeCounts,
      dryRunImpact: {
        currentPublicPoems: 38156, currentPublicVerses: 427491, currentSitemapUrls: 38453,
        recommendedRestorationPoems: candidateRecords.length,
        recommendedRestorationVerses: candidateVerses,
        estimatedPublicPoemsAfterApprovedRestoration: 38156 + candidateRecords.length,
        estimatedPublicVersesAfterApprovedRestoration: 427491 + candidateVerses,
        estimatedSitemapUrlsAfterApprovedRestoration: 38453 + candidateRecords.length,
        contextOnlyPoolIfAllLaterApproved: { poems: contextOnly.length, verses: contextOnlyVerses }
      },
      safeguards: {
        noPublicationMutation: true, noTextMutation: true, noDuplicateCreation: true,
        restrictedFannOrFlopInvestigationReopened: false,
        recommendationBattleEducationEligibilityChanged: false
      },
      records
    };
    await client.query('COMMIT');
    return manifest;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

async function main() {
  const manifest = await reconcileArchivalBacklog();
  const out = path.join(__dirname, '..', 'data', 'corpus', 'reports', 'archival-reconciliation-dry-run.json');
  fs.writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ...manifest, records: `[${manifest.records.length} records written to ${out}]` }, null, 2));
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; }).finally(closePool);
module.exports = { reconcileArchivalBacklog, KNOWN_FALSE_POSITIVES };

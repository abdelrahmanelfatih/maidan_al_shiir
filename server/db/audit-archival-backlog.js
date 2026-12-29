require('dotenv').config();
const { getPool, closePool } = require('./pool');
const { classifyPoemForAcceptance } = require('../lib/corpusAcceptance');

// Proposals only. No mutation option and no poems made public by a match.
async function auditArchivalBacklog() {
  const result = { totalPending: 0, contextualSignals: 0, independent: {}, groups: {}, samples: {} };
  let cursor = null;
  let rows;
  do {
    ({ rows } = await getPool().query(`
      SELECT p.id, p.corpus_slug, p.title, po.name AS poet, p.acceptance_reason_codes,
        p.authenticity_status, p.text_integrity_status, p.boundary_status,
        p.completeness_status AS "completenessStatus", p.provenance_status AS "provenanceStatus",
        p.copyright_status AS "copyrightStatus", p.source_id AS "sourceId",
        COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "sourceUrl",
        s.attribution_information AS "attributionEvidence", s.license_information AS "licenseEvidence",
        COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) AS "provenanceEvidence",
        p.verse_count,
        ARRAY(SELECT json_build_object('verseOrder', v.verse_order, 'unitType', v.unit_type,
          'sadr', v.sadr, 'ajuz', v.ajuz, 'text', v.text) FROM verses v WHERE v.poem_id=p.id ORDER BY v.verse_order) AS verses
      FROM poems p LEFT JOIN sources s ON s.id=p.source_id LEFT JOIN poets po ON po.id=p.poet_id
      WHERE p.publication_status='pending_review' AND p.visibility='private'
        AND ($1::uuid IS NULL OR p.id>$1)
      ORDER BY p.id LIMIT 200`, [cursor]));
    for (const poem of rows) {
      result.totalPending++;
      const decision = classifyPoemForAcceptance(poem, poem.verses);
      const contextual = poem.acceptance_reason_codes.some(code => code.startsWith('sensitive_'));
      if (contextual) result.contextualSignals++;
      const structuralFailure = decision.technicalCodes.length > 0 || poem.verse_count !== poem.verses.length;
      const structuralReview = poem.text_integrity_status !== 'accepted' || poem.boundary_status !== 'accepted' ||
        decision.boundaryStatus !== 'accepted';
      const attribution = poem.authenticity_status !== 'accepted' || decision.authenticityStatus !== 'accepted';
      const rights = decision.rightsCodes.length > 0 || !poem.provenanceEvidence;
      const dimensions = { structuralFailure, structuralReview, attribution, rights,
        contextualWithNonContentBlocker: contextual && (structuralFailure || structuralReview || attribution || rights),
        contextualWithoutCurrentSignal: contextual && !decision.sensitiveCodes.length };
      for (const [key, flagged] of Object.entries(dimensions)) {
        result.independent[key] = (result.independent[key] ?? 0) + Number(flagged);
      }
      let group;
      if (structuralFailure || structuralReview) group = 'text_or_boundaries_unresolved';
      else if (attribution) group = 'attribution_unresolved';
      else if (rights) group = 'rights_or_source_evidence_unresolved';
      else if (!contextual || poem.acceptance_reason_codes.some(code => !code.startsWith('sensitive_'))) group = 'other_human_review';
      else if (decision.sensitiveCodes.length) group = 'context_only_needs_literary_reading';
      else group = 'context_only_signal_no_longer_reproduced';
      result.groups[group] = (result.groups[group] ?? 0) + 1;
      result.samples[group] ??= [];
      if (result.samples[group].length < 3) result.samples[group].push({
        slug: poem.corpus_slug, recorded: poem.acceptance_reason_codes, currentSignals: decision.sensitiveCodes
      });
    }
    cursor = rows.at(-1)?.id;
  } while (rows.length);
  return result;
}

if (require.main === module) {
  auditArchivalBacklog().then(report => console.log(JSON.stringify(report, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; }).finally(closePool);
}

module.exports = { auditArchivalBacklog };

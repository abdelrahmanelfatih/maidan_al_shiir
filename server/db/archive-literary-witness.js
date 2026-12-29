const { createHash } = require('node:crypto');
const { classifyPoemForAcceptance } = require('../lib/corpusAcceptance');
const { isPublicationEligible } = require('../lib/publicationEligibility');

async function loadWitness(client, slug) {
  const { rows: [poem] } = await client.query(`
    SELECT p.*, po.name AS poet, p.source_id AS "sourceId",
      COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) AS "sourceUrl",
      p.provenance_status AS "provenanceStatus", p.copyright_status AS "copyrightStatus",
      p.completeness_status AS "completenessStatus", s.slug AS source_slug,
      s.license_information AS "licenseEvidence", s.attribution_information AS "attributionEvidence",
      COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) AS "provenanceEvidence"
    FROM poems p JOIN poets po ON po.id=p.poet_id JOIN sources s ON s.id=p.source_id
    WHERE p.corpus_slug=$1 FOR UPDATE OF p FOR SHARE OF s`, [slug]);
  if (!poem) throw new Error('Missing witness: ' + slug);
  const { rows: verses } = await client.query(`
    SELECT verse_order AS "verseOrder", unit_type AS "unitType", sadr, ajuz, text
    FROM verses WHERE poem_id=$1 ORDER BY verse_order FOR SHARE`, [poem.id]);
  return { poem, verses };
}

function witnessDigest(verses) {
  return createHash('sha256').update(JSON.stringify(
    verses.map(({ verseOrder, unitType, sadr, ajuz, text }) => [verseOrder, unitType, sadr, ajuz, text])
  )).digest('hex');
}

async function archiveReviewedPoem(client, { poem, verses }, review) {
  if (poem.submitted_by_user_id || !review.rationale?.trim() || !review.authorizedBy?.trim() ||
      verses.length !== poem.verse_count || witnessDigest(verses) !== review.digest) {
    throw new Error('Archival review does not match the admitted witness: ' + poem.corpus_slug);
  }
  const decision = classifyPoemForAcceptance(poem, verses, { archivalContextReviewed: true });
  if (decision.acceptanceStatus !== 'accepted' ||
      [poem.authenticity_status, poem.text_integrity_status, poem.boundary_status].some(status => status !== 'accepted') ||
      !isPublicationEligible({ ...poem, visibility: 'public', publicationStatus: 'published',
        moderationApproved: true, needsVerification: false, acceptanceStatus: 'accepted' })) {
    throw new Error('Archival rights, attribution, boundaries or text checks failed: ' + poem.corpus_slug);
  }

  const { rows: [prior] } = await client.query('SELECT * FROM poem_archival_reviews WHERE poem_id=$1', [poem.id]);
  if (prior) {
    if (prior.source_id !== poem.sourceId || prior.witness_sha256 !== review.digest ||
        poem.visibility !== 'public' || poem.publication_status !== 'published' || poem.acceptance_status !== 'accepted') {
      throw new Error('Existing archival decision or publication state changed: ' + poem.corpus_slug);
    }
    return 'preserved';
  }
  if (poem.visibility !== 'private' || poem.publication_status !== 'pending_review' ||
      poem.acceptance_status !== 'pending_review') {
    throw new Error('Archival workflow requires an individually reviewed pending witness: ' + poem.corpus_slug);
  }

  await client.query(`
    INSERT INTO poem_archival_reviews
      (poem_id, source_id, witness_sha256, decision, rationale, evidence_url,
       authorized_by, witness_identifier, review_evidence, policy_version)
    VALUES ($1,$2,$3,'approved_for_archive',$4,$5,$6,$7,$8,$9)`,
  [poem.id, poem.sourceId, review.digest, review.rationale, review.evidenceUrl,
    review.authorizedBy, review.witnessIdentifier || poem.corpus_slug,
    review.reviewEvidence || {}, review.policyVersion || 'docs/diwan-acceptance-policy.md']);
  await client.query(`
    UPDATE poems SET visibility='public', publication_status='published',
      moderation_approved=true, needs_verification=false, acceptance_status='accepted',
      content_suitability_status='accepted', acceptance_reason_codes=ARRAY['archival_context_reviewed'],
      acceptance_evidence=$2, published_at=now(), updated_at=now(),
      battle_eligible=false, ranked_battle_eligible=false, battle_categories='{}', is_standalone_eligible=false
    WHERE id=$1`, [poem.id, review.rationale]);
  await client.query('UPDATE verses SET is_standalone_eligible=false WHERE poem_id=$1 AND is_standalone_eligible', [poem.id]);
  return 'published';
}

module.exports = { loadWitness, witnessDigest, archiveReviewedPoem };

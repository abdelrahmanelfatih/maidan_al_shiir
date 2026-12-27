const VERIFIED_PROVENANCE_STATUSES = Object.freeze([
  'verified_historical',
  'attributed',
  'anonymous',
  'dataset_import'
]);
const CLEARED_COPYRIGHT_STATUSES = Object.freeze(['public_domain', 'licensed']);

const PUBLIC_POEM_STATUS_SQL = `
  p.visibility = 'public'
  AND p.publication_status = 'published'
  AND p.moderation_approved IS TRUE
  AND p.needs_verification IS FALSE
  AND p.provenance_status IN ('verified_historical', 'attributed', 'anonymous', 'dataset_import')
  AND p.copyright_status IN ('public_domain', 'licensed')
  AND COALESCE(p.acceptance_status, 'accepted') = 'accepted'
  AND p.source_id IS NOT NULL`;

const PUBLIC_POEM_ELIGIBILITY_SQL = `${PUBLIC_POEM_STATUS_SQL}
  AND COALESCE(NULLIF(BTRIM(p.source_url), ''), NULLIF(BTRIM(s.source_url), '')) IS NOT NULL
  AND NULLIF(BTRIM(s.attribution_information), '') IS NOT NULL
  AND COALESCE(NULLIF(BTRIM(p.notes), ''), NULLIF(BTRIM(s.notes), '')) IS NOT NULL
  AND NULLIF(BTRIM(s.license_information), '') IS NOT NULL`;

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasIdentifier(value) {
  return value !== undefined && value !== null && String(value).trim().length > 0;
}

function getPublicationEligibilityFailures(poem = {}) {
  const failures = [];

  if (poem.acceptanceStatus !== undefined && poem.acceptanceStatus !== 'accepted') {
    failures.push('acceptance_policy_not_accepted');
  }
  if (poem.visibility !== 'public') failures.push('not_public');
  if (poem.publicationStatus !== 'published') failures.push('not_published');
  if (poem.moderationApproved !== true) failures.push('not_moderation_approved');
  if (!VERIFIED_PROVENANCE_STATUSES.includes(poem.provenanceStatus)) {
    failures.push('provenance_not_verified');
  }
  if (poem.needsVerification !== false) failures.push('verification_incomplete');
  if (!CLEARED_COPYRIGHT_STATUSES.includes(poem.copyrightStatus)) {
    failures.push('copyright_not_cleared');
  }
  if (!hasIdentifier(poem.sourceId)) failures.push('source_record_missing');
  if (!hasText(poem.sourceUrl)) failures.push('source_url_missing');
  if (!hasText(poem.attributionEvidence)) failures.push('attribution_evidence_missing');
  if (!hasText(poem.provenanceEvidence)) failures.push('provenance_evidence_missing');
  if (!hasText(poem.licenseEvidence)) failures.push('copyright_evidence_missing');

  return failures;
}

function isPublicationEligible(poem) {
  return getPublicationEligibilityFailures(poem).length === 0;
}

module.exports = {
  VERIFIED_PROVENANCE_STATUSES,
  CLEARED_COPYRIGHT_STATUSES,
  PUBLIC_POEM_ELIGIBILITY_SQL,
  PUBLIC_POEM_STATUS_SQL,
  getPublicationEligibilityFailures,
  isPublicationEligible
};

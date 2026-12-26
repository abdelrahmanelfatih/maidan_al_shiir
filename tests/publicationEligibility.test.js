const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getPublicationEligibilityFailures,
  isPublicationEligible,
  PUBLIC_POEM_ELIGIBILITY_SQL
} = require('../server/lib/publicationEligibility');

const eligiblePoem = Object.freeze({
  visibility: 'public',
  publicationStatus: 'published',
  moderationApproved: true,
  provenanceStatus: 'verified_historical',
  copyrightStatus: 'public_domain',
  needsVerification: false,
  sourceId: 'source-1',
  sourceUrl: 'https://example.test/poem',
  attributionEvidence: 'Verified attribution citation',
  provenanceEvidence: 'Primary-source bibliographic reference',
  licenseEvidence: 'Documented public-domain determination'
});

test('publication eligibility accepts a fully verified, cleared record', () => {
  assert.deepEqual(getPublicationEligibilityFailures(eligiblePoem), []);
  assert.equal(isPublicationEligible(eligiblePoem), true);
});

test('publication visibility and status are independently required', () => {
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    visibility: 'private'
  }).includes('not_public'));
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    publicationStatus: 'pending_review'
  }).includes('not_published'));
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    moderationApproved: false
  }).includes('not_moderation_approved'));
});

test('only reviewable provenance classifications with evidence and completed verification pass', () => {
  for (const provenanceStatus of ['unknown', 'disputed', 'user_submitted', '']) {
    assert.ok(getPublicationEligibilityFailures({
      ...eligiblePoem,
      provenanceStatus
    }).includes('provenance_not_verified'), provenanceStatus);
  }
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    needsVerification: true
  }).includes('verification_incomplete'));
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    needsVerification: undefined
  }).includes('verification_incomplete'));
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    provenanceEvidence: '  '
  }).includes('provenance_evidence_missing'));
});

test('copyright status and its evidence are independently required', () => {
  for (const copyrightStatus of [
    'unknown',
    'disputed',
    'restricted',
    'permission_required',
    'copyright-protected-likely'
  ]) {
    assert.ok(getPublicationEligibilityFailures({
      ...eligiblePoem,
      copyrightStatus
    }).includes('copyright_not_cleared'), copyrightStatus);
  }
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    copyrightStatus: 'licensed',
    licenseEvidence: ''
  }).includes('copyright_evidence_missing'));
});

test('source record, URL, and attribution evidence are independently required', () => {
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    sourceId: null
  }).includes('source_record_missing'));
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    sourceUrl: ''
  }).includes('source_url_missing'));
  assert.ok(getPublicationEligibilityFailures({
    ...eligiblePoem,
    attributionEvidence: ''
  }).includes('attribution_evidence_missing'));
});

test('standalone and battle flags do not affect publication eligibility', () => {
  assert.equal(isPublicationEligible({
    ...eligiblePoem,
    isStandaloneEligible: false,
    battleEligible: false
  }), true);
});

test('shared SQL predicate requires every public publication gate', () => {
  for (const fragment of [
    "p.visibility = 'public'",
    "p.publication_status = 'published'",
    'p.moderation_approved IS TRUE',
    'p.needs_verification IS FALSE',
    'p.provenance_status IN',
    'p.copyright_status IN',
    'p.source_id IS NOT NULL',
    'COALESCE(NULLIF(BTRIM(p.source_url)',
    's.attribution_information',
    'p.notes',
    's.license_information'
  ]) {
    assert.ok(PUBLIC_POEM_ELIGIBILITY_SQL.includes(fragment), fragment);
  }
});

const { policyFor } = require("./publicationPolicy");
const { isPublicationEligible } = require("./publicationEligibility");

function seedEntries() {
  return require("../data/seed/curated-verses.js");
}

function publishedSeedEntries() {
  return seedEntries().filter(entry => {
    const policy = policyFor(entry);
    return isPublicationEligible(seedPublicationRecord(entry, policy));
  });
}

function battleSeedEntries({ mode = "casual" } = {}) {
  if (mode !== "casual") return [];
  return seedEntries().filter(entry => {
    const policy = policyFor(entry);
    return policy.battleEligible && isPublicationEligible(seedPublicationRecord(entry, policy));
  });
}

function seedPublicationRecord(entry, policy) {
  return {
    visibility: policy.visibility,
    publicationStatus: policy.publicationStatus,
    moderationApproved: policy.moderationApproved,
    provenanceStatus: policy.provenanceStatus,
    copyrightStatus: policy.copyrightStatus,
    needsVerification: entry.needsVerification,
    sourceId: entry.sourceId,
    sourceUrl: entry.source_url || entry.sourceUrl,
    attributionEvidence: entry.attributionEvidence,
    provenanceEvidence: entry.provenanceEvidence,
    licenseEvidence: entry.licenseEvidence
  };
}

module.exports = { seedEntries, publishedSeedEntries, battleSeedEntries };

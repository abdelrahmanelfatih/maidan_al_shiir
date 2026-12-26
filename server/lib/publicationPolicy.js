/**
 * Curated entries stay private until an explicit, reviewed per-ID override is added.
 * Publication and battle eligibility are separate metadata decisions.
 */
const POLICY_OVERRIDES = new Map();

function policyFor(entry) {
  const id = Number(entry.id);
  const reviewed = POLICY_OVERRIDES.get(id) || {};
  return {
    period: reviewed.period || 'unknown',
    visibility: reviewed.visibility || 'private',
    publicationStatus: reviewed.publicationStatus || 'pending_review',
    copyrightStatus: reviewed.copyrightStatus || 'unknown',
    provenanceStatus: reviewed.provenanceStatus || 'unknown',
    moderationApproved: reviewed.moderationApproved === true,
    battleEligible: reviewed.battleEligible === true,
    battleCategories: Array.isArray(reviewed.battleCategories) ? [...reviewed.battleCategories] : [],
    rankedEligible: reviewed.rankedEligible === true
  };
}

module.exports = { policyFor };

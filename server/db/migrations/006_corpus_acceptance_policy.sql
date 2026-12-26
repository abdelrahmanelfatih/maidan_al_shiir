-- Additive acceptance-policy fields. Existing records remain stored verbatim.
ALTER TABLE poems
  ADD COLUMN IF NOT EXISTS acceptance_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (acceptance_status IN ('accepted', 'pending_review', 'excluded')),
  ADD COLUMN IF NOT EXISTS acceptance_reason_codes TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS acceptance_evidence TEXT,
  ADD COLUMN IF NOT EXISTS authenticity_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (authenticity_status IN ('accepted', 'pending_review', 'excluded')),
  ADD COLUMN IF NOT EXISTS literary_significance_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (literary_significance_status IN ('accepted', 'pending_review', 'excluded')),
  ADD COLUMN IF NOT EXISTS text_integrity_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (text_integrity_status IN ('accepted', 'pending_review', 'excluded')),
  ADD COLUMN IF NOT EXISTS content_suitability_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (content_suitability_status IN ('accepted', 'pending_review', 'excluded')),
  ADD COLUMN IF NOT EXISTS boundary_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (boundary_status IN ('accepted', 'pending_review', 'excluded'));

-- Existing published corpus records already passed the publication gates. Mark
-- that as an automated acceptance-policy pass, not as expert literary review.
UPDATE poems
SET acceptance_status = 'accepted',
    authenticity_status = 'accepted',
    literary_significance_status = 'pending_review',
    text_integrity_status = 'accepted',
    content_suitability_status = 'accepted',
    boundary_status = CASE WHEN completeness_status IN ('complete', 'excerpt') THEN 'accepted' ELSE 'pending_review' END,
    acceptance_reason_codes = ARRAY['automated_policy_baseline'],
    acceptance_evidence = 'Inherited existing published status and publication eligibility; automated policy screen pending.',
    updated_at = now()
WHERE visibility = 'public' AND publication_status = 'published';

CREATE INDEX IF NOT EXISTS poems_acceptance_status_idx ON poems (acceptance_status);
CREATE INDEX IF NOT EXISTS poems_review_queue_idx ON poems (acceptance_status, content_suitability_status)
  WHERE acceptance_status = 'pending_review';

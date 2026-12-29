-- Record the completed review of every contextual witness independently from
-- the publication ledger.  This makes interrupted reconciliation resumable and
-- prevents an unassessed record from being reported as rejected or accepted.
CREATE TABLE archival_reconciliation_assessments (
  poem_id UUID PRIMARY KEY REFERENCES poems(id) ON DELETE RESTRICT,
  witness_identifier TEXT NOT NULL,
  witness_sha256 TEXT NOT NULL CHECK (witness_sha256 ~ '^[0-9a-f]{64}$'),
  review_group TEXT NOT NULL CHECK (review_group IN ('A', 'B', 'C', 'D')),
  assessment_status TEXT NOT NULL CHECK (assessment_status IN ('accepted', 'blocked')),
  recorded_signals TEXT[] NOT NULL DEFAULT '{}',
  current_signals TEXT[] NOT NULL DEFAULT '{}',
  independent_blockers TEXT[] NOT NULL DEFAULT '{}',
  passage_evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  rationale TEXT NOT NULL CHECK (btrim(rationale) <> ''),
  source_evidence TEXT NOT NULL CHECK (btrim(source_evidence) <> ''),
  rights_evidence TEXT NOT NULL CHECK (btrim(rights_evidence) <> ''),
  policy_version TEXT NOT NULL,
  authorization_provenance TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX archival_reconciliation_assessments_group_idx
  ON archival_reconciliation_assessments (review_group, assessment_status);

ALTER TABLE poem_archival_reviews
  ADD COLUMN IF NOT EXISTS witness_identifier TEXT,
  ADD COLUMN IF NOT EXISTS review_evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS policy_version TEXT NOT NULL DEFAULT 'docs/diwan-acceptance-policy.md';

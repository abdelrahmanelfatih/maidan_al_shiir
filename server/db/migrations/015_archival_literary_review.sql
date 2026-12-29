-- An archival decision describes one reviewed witness, not a change to the
-- random, battle, educational, or community publication policies.
CREATE TABLE poem_archival_reviews (
  poem_id UUID PRIMARY KEY REFERENCES poems(id) ON DELETE RESTRICT,
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  witness_sha256 TEXT NOT NULL CHECK (witness_sha256 ~ '^[0-9a-f]{64}$'),
  decision TEXT NOT NULL CHECK (decision = 'approved_for_archive'),
  rationale TEXT NOT NULL CHECK (btrim(rationale) <> ''),
  evidence_url TEXT NOT NULL CHECK (evidence_url ~ '^https://'),
  authorized_by TEXT NOT NULL CHECK (btrim(authorized_by) <> ''),
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

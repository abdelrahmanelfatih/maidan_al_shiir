-- Poem-level testimony is separate from verified verse-level meter.
CREATE TABLE poem_meter_evidence (
  poem_id UUID PRIMARY KEY REFERENCES poems(id) ON DELETE CASCADE,
  meter_id INT NOT NULL REFERENCES meters(id),
  source_id INT NOT NULL REFERENCES sources(id),
  source_label TEXT NOT NULL,
  source_locator TEXT NOT NULL,
  source_sha256 TEXT NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
  evidence_kind TEXT NOT NULL CHECK (evidence_kind IN ('openiti_meter_heading', 'hallberg_meter_rubric'))
);

-- Identity links preserve both stable profile IDs and original attributions.
CREATE TABLE poet_identity_links (
  variant_poet_id UUID PRIMARY KEY REFERENCES poets(id),
  canonical_poet_id UUID NOT NULL REFERENCES poets(id),
  evidence JSONB NOT NULL,
  CHECK (variant_poet_id <> canonical_poet_id)
);

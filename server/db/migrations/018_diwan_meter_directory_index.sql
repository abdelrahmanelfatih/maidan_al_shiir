-- Meter discovery filters only source-backed poem evidence. Keep this index
-- local to that feature; publication eligibility remains evaluated at read time.
CREATE INDEX IF NOT EXISTS poem_meter_evidence_meter_source_poem_idx
  ON poem_meter_evidence (meter_id, source_id, poem_id)
  INCLUDE (source_label, evidence_kind);

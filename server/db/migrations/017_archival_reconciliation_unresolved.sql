ALTER TABLE archival_reconciliation_assessments
  DROP CONSTRAINT archival_reconciliation_assessments_assessment_status_check;

ALTER TABLE archival_reconciliation_assessments
  ADD CONSTRAINT archival_reconciliation_assessments_assessment_status_check
  CHECK (assessment_status IN ('accepted', 'blocked', 'unresolved'));

ALTER TABLE archival_reconciliation_assessments
  ADD COLUMN unresolved_question TEXT;

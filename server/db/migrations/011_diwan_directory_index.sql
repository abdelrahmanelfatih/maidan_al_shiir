-- Keep the facts on the poem transactional and the source check live. This
-- index contains no derived public totals and never caches source eligibility.
ALTER TABLE poems
  ADD COLUMN diwan_has_url boolean GENERATED ALWAYS AS (NULLIF(BTRIM(source_url), '') IS NOT NULL) STORED,
  ADD COLUMN diwan_has_notes boolean GENERATED ALWAYS AS (NULLIF(BTRIM(notes), '') IS NOT NULL) STORED;

CREATE INDEX poems_diwan_directory_idx ON poems (
  literary_period_id, (CASE WHEN completeness_status = 'complete' THEN 0 ELSE 1 END), title, id
) INCLUDE (poet_id, source_id, verse_count, completeness_status, diwan_has_url, diwan_has_notes)
WHERE visibility = 'public' AND publication_status = 'published'
  AND moderation_approved IS TRUE AND needs_verification IS FALSE
  AND provenance_status IN ('verified_historical', 'attributed', 'anonymous', 'dataset_import')
  AND copyright_status IN ('public_domain', 'licensed')
  AND COALESCE(acceptance_status, 'accepted') = 'accepted'
  AND source_id IS NOT NULL;

ANALYZE poems;

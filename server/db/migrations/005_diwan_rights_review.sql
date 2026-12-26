-- The benchmark license does not establish rights in each underlying text.
-- Retain source references, verse order, publication history and battle settings.
UPDATE poems
SET visibility = 'private',
    publication_status = 'pending_review',
    moderation_approved = false,
    needs_verification = true,
    copyright_status = 'unknown',
    reuse_permission = NULL,
    updated_at = now()
WHERE corpus_slug LIKE 'fannorflop-%'
   OR source_id IN (SELECT id FROM sources WHERE slug = 'fannorflop-emnlp-2025');

UPDATE sources
SET notes = 'Apache-2.0 applies to the dataset. Verify the poem, edition and transcription separately before publication.'
WHERE slug = 'fannorflop-emnlp-2025';

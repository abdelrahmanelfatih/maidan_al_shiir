-- Performance indexes for large-scale Diwan pagination, period filtering, and opening-verse search.

CREATE INDEX IF NOT EXISTS poems_diwan_public_idx
  ON poems (poet_id, completeness_status, title)
  WHERE visibility = 'public'
    AND publication_status = 'published'
    AND moderation_approved IS TRUE
    AND needs_verification IS FALSE;

CREATE INDEX IF NOT EXISTS poems_period_public_idx
  ON poems (literary_period_id, completeness_status)
  WHERE visibility = 'public'
    AND publication_status = 'published'
    AND moderation_approved IS TRUE
    AND needs_verification IS FALSE;

CREATE INDEX IF NOT EXISTS poets_name_sort_idx
  ON poets (name);

CREATE INDEX IF NOT EXISTS verses_order1_norm_idx
  ON verses (poem_id, normalized_text)
  WHERE verse_order = 1;

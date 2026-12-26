-- Additive migration to support full-poem corpus imports, completeness tracking,
-- poet transliterations, and Diwan corpus slugs without altering existing records.

ALTER TABLE poets
  ADD COLUMN IF NOT EXISTS transliterated_name TEXT;

ALTER TABLE poems
  ADD COLUMN IF NOT EXISTS corpus_slug TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS completeness_status TEXT NOT NULL DEFAULT 'excerpt'
    CHECK (completeness_status IN ('complete', 'excerpt', 'unknown')),
  ADD COLUMN IF NOT EXISTS source_edition TEXT,
  ADD COLUMN IF NOT EXISTS reuse_permission TEXT;

CREATE INDEX IF NOT EXISTS poets_normalized_name_idx ON poets (normalized_name);
CREATE INDEX IF NOT EXISTS poems_poet_id_idx ON poems (poet_id);
CREATE INDEX IF NOT EXISTS poems_normalized_title_idx ON poems (normalized_title);
CREATE INDEX IF NOT EXISTS verses_poem_order_idx ON verses (poem_id, verse_order);

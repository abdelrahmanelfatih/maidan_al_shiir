ALTER TABLE literary_collections ADD COLUMN coverage_note TEXT;

CREATE TABLE literary_collection_chapters (
  collection_id UUID NOT NULL REFERENCES literary_collections(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK (ordinal > 0),
  name_ar TEXT NOT NULL CHECK (btrim(name_ar) <> ''),
  reference_url TEXT NOT NULL CHECK (reference_url ~ '^https?://'),
  PRIMARY KEY (collection_id, ordinal)
);

ALTER TABLE literary_collection_members
  DROP CONSTRAINT literary_collection_members_pkey,
  ADD COLUMN id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ADD COLUMN chapter_ordinal INTEGER,
  ADD COLUMN edition_attribution TEXT,
  ADD COLUMN first_verse INTEGER,
  ADD COLUMN last_verse INTEGER,
  ADD FOREIGN KEY (collection_id, chapter_ordinal)
    REFERENCES literary_collection_chapters (collection_id, ordinal),
  ADD FOREIGN KEY (poem_id, first_verse) REFERENCES verses (poem_id, verse_order),
  ADD FOREIGN KEY (poem_id, last_verse) REFERENCES verses (poem_id, verse_order),
  ADD CONSTRAINT literary_collection_members_passage_bounds CHECK (
    (first_verse IS NULL AND last_verse IS NULL)
    OR (first_verse IS NOT NULL AND last_verse IS NOT NULL AND first_verse > 0
        AND last_verse >= first_verse AND member_form = 'excerpt' AND position IS NOT NULL)
  );

CREATE UNIQUE INDEX literary_collection_members_whole_work_idx
  ON literary_collection_members (collection_id, poem_id) WHERE first_verse IS NULL;

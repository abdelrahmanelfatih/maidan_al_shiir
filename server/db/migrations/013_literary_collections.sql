-- One collection record describes one documented tradition or edition.
CREATE TABLE literary_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar TEXT NOT NULL CHECK (btrim(name_ar) <> ''),
  kind TEXT NOT NULL CHECK (kind IN ('historical_collection', 'anthology', 'collected_works', 'editorial_selection')),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  attribution TEXT,
  edition TEXT NOT NULL CHECK (btrim(edition) <> ''),
  introduction TEXT,
  reference_url TEXT NOT NULL CHECK (reference_url ~ '^https?://'),
  contents_url TEXT CHECK (contents_url ~ '^https?://'),
  documented_count INTEGER NOT NULL CHECK (documented_count > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE literary_collection_members (
  collection_id UUID NOT NULL REFERENCES literary_collections(id) ON DELETE CASCADE,
  poem_id UUID NOT NULL REFERENCES poems(id),
  -- Bind the review to the actual admitted source witness.
  source_id INTEGER NOT NULL REFERENCES sources(id),
  position INTEGER CHECK (position > 0),
  member_form TEXT NOT NULL CHECK (member_form IN ('complete', 'excerpt')),
  witness_form TEXT NOT NULL CHECK (witness_form IN ('complete', 'excerpt')),
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  reference_url TEXT NOT NULL CHECK (reference_url ~ '^https?://'),
  source_locator TEXT NOT NULL CHECK (btrim(source_locator) <> ''),
  comparison_url TEXT CHECK (comparison_url ~ '^https?://'),
  evidence TEXT NOT NULL CHECK (btrim(evidence) <> ''),
  notes TEXT,
  verified_at TIMESTAMPTZ,
  CHECK (verification_status <> 'verified' OR verified_at IS NOT NULL),
  PRIMARY KEY (collection_id, poem_id),
  UNIQUE (collection_id, position)
);

CREATE INDEX literary_collection_members_verified_poem_idx
  ON literary_collection_members (poem_id, collection_id)
  WHERE verification_status = 'verified';

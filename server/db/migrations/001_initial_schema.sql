CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','moderator','member')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','suspended','pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE literary_periods (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  broad_category TEXT NOT NULL CHECK (broad_category IN ('classical','post_classical','modern','contemporary','unknown')),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  display_order INT NOT NULL
);

CREATE TABLE poets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL UNIQUE,
  normalized_name TEXT NOT NULL,
  alternative_names TEXT[] NOT NULL DEFAULT '{}',
  biography TEXT,
  birth_year INT,
  death_year INT,
  literary_period_id INT NOT NULL REFERENCES literary_periods(id),
  attribution_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (attribution_status IN ('verified','attributed','anonymous','unknown','disputed','community')),
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE meters (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  arabic_name TEXT NOT NULL UNIQUE,
  transliterated_name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE sources (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  source_name TEXT NOT NULL,
  source_url TEXT,
  dataset_name TEXT,
  license_information TEXT,
  attribution_information TEXT,
  access_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE poems (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_source TEXT,
  legacy_id INT,
  title TEXT,
  normalized_title TEXT,
  poet_id UUID REFERENCES poets(id) ON DELETE SET NULL,
  submitted_by_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  literary_period_id INT NOT NULL REFERENCES literary_periods(id),
  poem_form TEXT NOT NULL DEFAULT 'bayt' CHECK (poem_form IN ('bayt','qasida','stanza','free_verse')),
  language_variant TEXT NOT NULL DEFAULT 'classical',
  provenance_status TEXT NOT NULL CHECK (provenance_status IN
    ('verified_historical','attributed','anonymous','unknown','disputed','user_submitted','dataset_import')),
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  publication_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft','pending_review','published','rejected','archived')),
  copyright_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (copyright_status IN ('public_domain','permission_required','licensed','unknown','restricted')),
  battle_eligible BOOLEAN NOT NULL DEFAULT false,
  battle_categories TEXT[] NOT NULL DEFAULT '{}'
    CHECK (battle_categories <@ ARRAY['classical','modern','mixed','community']::TEXT[]),
  ranked_battle_eligible BOOLEAN NOT NULL DEFAULT false,
  author_battle_opt_in BOOLEAN NOT NULL DEFAULT false,
  moderation_approved BOOLEAN NOT NULL DEFAULT false,
  is_standalone_eligible BOOLEAN NOT NULL DEFAULT false,
  source_id INT REFERENCES sources(id) ON DELETE SET NULL,
  source_url TEXT,
  needs_verification BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  legacy_data JSONB,
  UNIQUE (legacy_source, legacy_id),
  CONSTRAINT user_poem_has_owner CHECK (provenance_status <> 'user_submitted' OR submitted_by_user_id IS NOT NULL),
  CONSTRAINT battle_requires_public CHECK (
    NOT battle_eligible OR (visibility = 'public' AND publication_status = 'published'
      AND copyright_status NOT IN ('restricted','permission_required'))),
  CONSTRAINT ranked_requires_battle CHECK (NOT ranked_battle_eligible OR battle_eligible),
  CONSTRAINT community_requires_consent CHECK (
    NOT ('community' = ANY(battle_categories)) OR (author_battle_opt_in AND moderation_approved
      AND battle_eligible AND visibility = 'public' AND publication_status = 'published')),
  CONSTRAINT submitted_poem_battle_requires_review CHECK (
    provenance_status <> 'user_submitted' OR NOT battle_eligible
      OR (author_battle_opt_in AND moderation_approved))
);
CREATE INDEX poems_public_idx ON poems (literary_period_id) WHERE visibility = 'public' AND publication_status = 'published';

CREATE TABLE verses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poem_id UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  legacy_verse_id INT UNIQUE,
  verse_order INT NOT NULL CHECK (verse_order > 0),
  unit_type TEXT NOT NULL DEFAULT 'bayt' CHECK (unit_type IN ('bayt','stanza')),
  sadr TEXT,
  ajuz TEXT,
  text TEXT NOT NULL,
  normalized_text TEXT NOT NULL,
  bahr_id INT REFERENCES meters(id) ON DELETE SET NULL,
  rhyme_letter TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unknown' CHECK (verification_status IN ('verified','probable','unverified','unknown')),
  rhyme_status TEXT NOT NULL DEFAULT 'unknown' CHECK (rhyme_status IN ('verified','probable','unverified','unknown')),
  is_standalone_eligible BOOLEAN NOT NULL DEFAULT false,
  legacy_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poem_id, verse_order)
);

CREATE TABLE themes (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL
);
CREATE TABLE poem_themes (
  poem_id UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  theme_id INT NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  PRIMARY KEY (poem_id, theme_id)
);

CREATE TABLE poem_moderation_events (
  id BIGSERIAL PRIMARY KEY,
  poem_id UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  reviewer_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Match ids are TEXT so a malformed id in a URL yields "not found" rather than a cast error.
-- "data" holds the complete original record; the other columns are projections for querying.
CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  legacy_source TEXT,
  mode TEXT,
  status TEXT,
  source_verse_id TEXT,
  current_round INT,
  winner TEXT,
  player_mean NUMERIC,
  ai_mean NUMERIC,
  created_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  data JSONB NOT NULL
);
CREATE TABLE battle_rounds (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  round_number INT NOT NULL CHECK (round_number > 0),
  status TEXT,
  player_score NUMERIC,
  ai_score NUMERIC,
  round_winner TEXT,
  created_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  legacy_source TEXT,
  data JSONB NOT NULL,
  UNIQUE (match_id, round_number)
);

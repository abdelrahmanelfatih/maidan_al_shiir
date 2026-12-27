-- Built-in GIN array indexing, without requiring CREATE EXTENSION privileges.
-- These are candidate indexes only: the original LIKE/ILIKE predicates still
-- verify contiguous, ordered substrings.
CREATE FUNCTION diwan_search_grams(value TEXT) RETURNS TEXT[]
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT ARRAY(SELECT DISTINCT substr(value, pos, 3)
               FROM generate_series(1, char_length(value) - 2) AS pos)
$$;

CREATE INDEX poems_normalized_title_grams_idx
  ON poems USING gin (diwan_search_grams(normalized_title));
CREATE INDEX poems_title_grams_idx
  ON poems USING gin (diwan_search_grams(title));
CREATE INDEX verses_opening_normalized_grams_idx
  ON verses USING gin (diwan_search_grams(normalized_text)) WHERE verse_order = 1;

-- The eligibility predicate uses this exact expression. Without statistics,
-- PostgreSQL estimated far too few eligible poems and chose repeated joins.
CREATE STATISTICS poems_diwan_acceptance_stats ON (COALESCE(acceptance_status, 'accepted')) FROM poems;
ANALYZE poems;
ANALYZE verses;

-- Use the same normalized copies as the opening-verse search. No changes to
-- verse text or source records, and no requirement for an extension.
CREATE INDEX verses_diwan_full_grams_idx
  ON verses USING gin (diwan_search_grams(normalized_text));

-- Keep in sync with server/lib/textSearch.js. Half-line and alias normalization
-- happens only on candidates; the full-text index uses the stored copy.
CREATE FUNCTION diwan_normalize_arabic(value TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(
    translate(regexp_replace(value, U&'[\0610-\061A\064B-\065F\0670\0640]', '', 'g'),
              U&'\0623\0625\0622\0671\0649', U&'\0627\0627\0627\0627\064A'),
    U&'[\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+', ' ', 'g'))
$$;

ANALYZE verses;

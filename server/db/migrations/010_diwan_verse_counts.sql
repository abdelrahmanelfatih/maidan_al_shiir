-- Cache only the number of verses on a poem, not its public status or any
-- public aggregate. Live reads still join sources and evaluate eligibility.
LOCK TABLE verses IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE poems ADD COLUMN verse_count INTEGER NOT NULL DEFAULT 0 CHECK (verse_count >= 0);

UPDATE poems p SET verse_count = totals.total
FROM (SELECT poem_id, count(*)::int AS total FROM verses GROUP BY poem_id) totals
WHERE totals.poem_id = p.id;

CREATE FUNCTION diwan_adjust_verse_counts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE poems p SET verse_count = p.verse_count + delta.total
    FROM (SELECT poem_id, count(*)::int AS total FROM new_verses GROUP BY poem_id) delta
    WHERE p.id = delta.poem_id;
  ELSIF TG_OP = 'DELETE' THEN
    -- If the parent itself is being deleted, its count no longer matters.
    UPDATE poems p SET verse_count = p.verse_count - delta.total
    FROM (SELECT poem_id, count(*)::int AS total FROM old_verses GROUP BY poem_id) delta
    WHERE p.id = delta.poem_id;
  ELSE
    UPDATE poems p SET verse_count = p.verse_count + delta.total
    FROM (
      SELECT poem_id, sum(change)::int AS total FROM (
        SELECT poem_id, count(*)::int AS change FROM new_verses GROUP BY poem_id
        UNION ALL
        SELECT poem_id, -count(*)::int FROM old_verses GROUP BY poem_id
      ) changes GROUP BY poem_id HAVING sum(change) <> 0
    ) delta WHERE p.id = delta.poem_id;
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER diwan_count_insert AFTER INSERT ON verses
  REFERENCING NEW TABLE AS new_verses FOR EACH STATEMENT EXECUTE FUNCTION diwan_adjust_verse_counts();
CREATE TRIGGER diwan_count_delete AFTER DELETE ON verses
  REFERENCING OLD TABLE AS old_verses FOR EACH STATEMENT EXECUTE FUNCTION diwan_adjust_verse_counts();
CREATE TRIGGER diwan_count_update AFTER UPDATE ON verses
  REFERENCING OLD TABLE AS old_verses NEW TABLE AS new_verses
  FOR EACH STATEMENT EXECUTE FUNCTION diwan_adjust_verse_counts();

ANALYZE poems;

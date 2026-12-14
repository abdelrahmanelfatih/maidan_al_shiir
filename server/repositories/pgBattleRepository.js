const { getPool } = require('../db/pool');

const num = v => (typeof v === 'number' ? v : null);

async function saveMatch(match, db = getPool(), { insertOnly = false, legacySource = null } = {}) {
  if (!match || !match.id) throw new Error('Match must have an id');
  const conflict = insertOnly ? 'DO NOTHING' : `DO UPDATE SET mode=EXCLUDED.mode, status=EXCLUDED.status,
    source_verse_id=EXCLUDED.source_verse_id, current_round=EXCLUDED.current_round, winner=EXCLUDED.winner,
    player_mean=EXCLUDED.player_mean, ai_mean=EXCLUDED.ai_mean, created_at=EXCLUDED.created_at,
    completed_at=EXCLUDED.completed_at, data=EXCLUDED.data`;
  await db.query(
    `INSERT INTO matches (id, mode, status, source_verse_id, current_round, winner, player_mean, ai_mean,
       created_at, completed_at, legacy_source, data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (id) ${conflict}`,
    [match.id, match.mode ?? null, match.status ?? null,
      match.sourceVerseId != null ? String(match.sourceVerseId) : null,
      match.currentRound ?? null, match.winner ?? null, num(match.playerMean), num(match.aiMean),
      match.createdAt ?? null, match.completedAt ?? null, legacySource, JSON.stringify(match)]);
  return { ...match };
}

async function saveRound(round, db = getPool(), { insertOnly = false, legacySource = null } = {}) {
  if (!round || !round.id) throw new Error('Round must have an id');
  const conflict = insertOnly ? 'DO NOTHING' : `DO UPDATE SET match_id=EXCLUDED.match_id,
    round_number=EXCLUDED.round_number, status=EXCLUDED.status, player_score=EXCLUDED.player_score,
    ai_score=EXCLUDED.ai_score, round_winner=EXCLUDED.round_winner, created_at=EXCLUDED.created_at,
    completed_at=EXCLUDED.completed_at, data=EXCLUDED.data`;
  await db.query(
    `INSERT INTO battle_rounds (id, match_id, round_number, status, player_score, ai_score, round_winner,
       created_at, completed_at, legacy_source, data)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) ${conflict}`,
    [round.id, round.matchId, round.roundNumber, round.status ?? null, num(round.playerScore),
      num(round.aiScore), round.roundWinner ?? null, round.createdAt ?? null, round.completedAt ?? null,
      legacySource, JSON.stringify(round)]);
  return { ...round };
}

async function getMatch(id) {
  const { rows } = await getPool().query('SELECT data FROM matches WHERE id = $1', [id]);
  return rows[0]?.data ?? null;
}

async function getRound(id) {
  const { rows } = await getPool().query('SELECT data FROM battle_rounds WHERE id = $1', [id]);
  return rows[0]?.data ?? null;
}

async function getRoundsForMatch(matchId) {
  const { rows } = await getPool().query(
    'SELECT data FROM battle_rounds WHERE match_id = $1 ORDER BY round_number', [matchId]);
  return rows.map(r => r.data);
}

async function getAllMatches() {
  const { rows } = await getPool().query('SELECT data FROM matches ORDER BY created_at, id');
  return rows.map(r => r.data);
}

async function claimRoundEvaluation(matchId, roundNumber, claimToken) {
  const { rows } = await getPool().query(
    `UPDATE battle_rounds
     SET status='evaluating',
         data=(data || jsonb_build_object('status','evaluating','evaluationClaimToken',$3::text))
     WHERE match_id=$1
       AND round_number=$2
       AND status='awaiting_player'
     RETURNING data`,
    [matchId, roundNumber, claimToken]);
  return rows[0]?.data ?? null;
}

async function releaseRoundEvaluation(matchId, roundNumber, claimToken) {
  const { rows } = await getPool().query(
    `UPDATE battle_rounds
     SET status='awaiting_player',
         data=(data - 'evaluationClaimToken') || '{"status":"awaiting_player"}'::jsonb
     WHERE match_id=$1
       AND round_number=$2
       AND status='evaluating'
       AND data->>'evaluationClaimToken'=$3
     RETURNING data`,
    [matchId, roundNumber, claimToken]);
  return rows[0]?.data ?? null;
}

async function saveRoundResult(matchId, roundNumber, claimToken, round) {
  const completed = { ...round, status: 'completed' };
  delete completed.evaluationClaimToken;
  const { rows } = await getPool().query(
    `UPDATE battle_rounds
     SET status='completed',
         player_score=$5,
         ai_score=$6,
         round_winner=$7,
         completed_at=$8,
         data=$4::jsonb
     WHERE match_id=$1
       AND round_number=$2
       AND status='evaluating'
       AND data->>'evaluationClaimToken'=$3
     RETURNING data`,
    [matchId, roundNumber, claimToken,
      JSON.stringify(completed), num(completed.playerScore), num(completed.aiScore),
      completed.roundWinner ?? null, completed.completedAt ?? null]);
  return rows[0]?.data ?? null;
}

module.exports = {
  saveMatch,
  saveRound,
  getMatch,
  getRound,
  getRoundsForMatch,
  getAllMatches,
  claimRoundEvaluation,
  releaseRoundEvaluation,
  saveRoundResult
};

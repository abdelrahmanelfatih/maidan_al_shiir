const fs = require('fs');
const path = require('path');

const STORE_PATH = path.resolve(process.cwd(), process.env.STORE_PATH || './server/data/matches.json');

const matchMap = new Map();
const roundMap = new Map();

function initStore() {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const content = fs.readFileSync(STORE_PATH, 'utf-8');
      if (content.trim()) {
        const data = JSON.parse(content);
        if (Array.isArray(data.matches)) {
          for (const m of data.matches) {
            if (m && m.id) matchMap.set(m.id, m);
          }
        }
        if (Array.isArray(data.rounds)) {
          for (const r of data.rounds) {
            if (r && r.id) roundMap.set(r.id, r);
          }
        }
      }
    } else {
      fs.writeFileSync(STORE_PATH, JSON.stringify({ matches: [], rounds: [] }, null, 2), 'utf-8');
    }
  } catch (err) {
    console.error('[store] Error initializing store:', err.message);
  }
}

initStore();

/**
 * Persists in-memory records to disk.
 */
async function persistToDisk() {
  try {
    const data = {
      matches: Array.from(matchMap.values()),
      rounds: Array.from(roundMap.values())
    };
    await fs.promises.writeFile(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('[store] Error persisting store to disk:', err.message);
  }
}

/**
 * Saves or updates a match.
 * @param {Object} match
 * @returns {Promise<Object>}
 */
async function saveMatch(match) {
  if (!match || !match.id) throw new Error('Match must have an id');
  matchMap.set(match.id, { ...match });
  await persistToDisk();
  return matchMap.get(match.id);
}

/**
 * Retrieves a match by ID.
 * @param {string} matchId
 * @returns {Promise<Object|null>}
 */
async function getMatch(matchId) {
  const match = matchMap.get(matchId);
  return match ? { ...match } : null;
}

/**
 * Saves or updates a round.
 * @param {Object} round
 * @returns {Promise<Object>}
 */
async function saveRound(round) {
  if (!round || !round.id) throw new Error('Round must have an id');
  roundMap.set(round.id, { ...round });
  await persistToDisk();
  return roundMap.get(round.id);
}

/**
 * Retrieves a round by ID.
 * @param {string} roundId
 * @returns {Promise<Object|null>}
 */
async function getRound(roundId) {
  const round = roundMap.get(roundId);
  return round ? { ...round } : null;
}

/**
 * Retrieves all rounds for a match sorted by roundNumber.
 * @param {string} matchId
 * @returns {Promise<Array>}
 */
async function getRoundsForMatch(matchId) {
  const rounds = [];
  for (const r of roundMap.values()) {
    if (r.matchId === matchId) {
      rounds.push({ ...r });
    }
  }
  return rounds.sort((a, b) => (a.roundNumber || 0) - (b.roundNumber || 0));
}

/**
 * Retrieves all matches.
 * @returns {Promise<Array>}
 */
async function getAllMatches() {
  return Array.from(matchMap.values()).map(m => ({ ...m }));
}

async function claimRoundEvaluation(matchId, roundNumber, claimToken) {
  const round = Array.from(roundMap.values()).find(r =>
    r.matchId === matchId && r.roundNumber === roundNumber);
  if (!round || round.status !== 'awaiting_player') return null;
  const claimed = {
    ...round,
    status: 'evaluating',
    evaluationClaimToken: claimToken
  };
  roundMap.set(claimed.id, claimed);
  await persistToDisk();
  return { ...claimed };
}

async function releaseRoundEvaluation(matchId, roundNumber, claimToken) {
  const round = Array.from(roundMap.values()).find(r =>
    r.matchId === matchId && r.roundNumber === roundNumber);
  if (!round || round.status !== 'evaluating' || round.evaluationClaimToken !== claimToken) return null;
  const released = { ...round };
  released.status = 'awaiting_player';
  delete released.evaluationClaimToken;
  roundMap.set(released.id, released);
  await persistToDisk();
  return { ...released };
}

async function saveRoundResult(matchId, roundNumber, claimToken, round) {
  const current = Array.from(roundMap.values()).find(r =>
    r.matchId === matchId && r.roundNumber === roundNumber);
  if (!current
    || current.status !== 'evaluating'
    || current.evaluationClaimToken !== claimToken) {
    return null;
  }
  const completed = { ...round, status: 'completed' };
  delete completed.evaluationClaimToken;
  roundMap.set(completed.id, completed);
  await persistToDisk();
  return { ...completed };
}

module.exports = {
  saveMatch,
  getMatch,
  saveRound,
  getRound,
  getRoundsForMatch,
  getAllMatches,
  claimRoundEvaluation,
  releaseRoundEvaluation,
  saveRoundResult
};

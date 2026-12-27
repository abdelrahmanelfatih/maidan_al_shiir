const { Pool } = require('pg');
const { performance } = require('node:perf_hooks');
const { dbConfig } = require('./config');

let pool = null;

function warmupSize() {
  const value = process.env.PGPOOL_WARMUP ?? '4';
  if (!/^[1-4]$/.test(value)) throw new Error('PGPOOL_WARMUP must be an integer from 1 to 4');
  return Number(value);
}

function getPool() {
  if (!pool) {
    pool = new Pool({
      ...dbConfig(), max: 10, min: Math.min(2, warmupSize()),
      idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5000
    });
    // An idle-client error must not crash the process. Messages carry no credentials.
    pool.on('error', err => console.error('[db] idle client error:', err.message));
  }
  return pool;
}

async function preparePostgres() {
  const db = getPool();
  const started = performance.now();
  const first = await db.connect();
  const firstConnectMs = performance.now() - started;
  try {
    const probeStarted = performance.now();
    await first.query('SELECT 1');
    const probeSqlMs = performance.now() - probeStarted;
    // Keep the first client checked out so node-postgres opens distinct
    // clients. Failure to warm extra connections does not defeat readiness.
    const warmStarted = performance.now();
    const extras = await Promise.allSettled(Array.from({ length: warmupSize() - 1 }, () => db.connect()));
    for (const result of extras) {
      if (result.status === 'fulfilled') result.value.release();
    }
    return { firstConnectMs, probeSqlMs, extraWarmupMs: performance.now() - warmStarted,
      warmClients: db.totalCount };
  } finally {
    first.release();
  }
}

async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  if (pool) {
    const current = pool;
    pool = null;
    await current.end();
  }
}

module.exports = { getPool, preparePostgres, withTransaction, closePool };

const { Pool } = require('pg');
const { dbConfig } = require('./config');

let pool = null;

function getPool() {
  if (!pool) {
    pool = new Pool({ ...dbConfig(), connectionTimeoutMillis: 5000 });
    // An idle-client error must not crash the process. Messages carry no credentials.
    pool.on('error', err => console.error('[db] idle client error:', err.message));
  }
  return pool;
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

module.exports = { getPool, withTransaction, closePool };

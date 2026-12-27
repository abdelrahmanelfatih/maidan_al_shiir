const shellPort = process.env.PORT;
require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());

const { publicSite } = require('./lib/diwanPublicUrls');
app.use((req, res, next) => {
  if (!publicSite().indexable) res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});
app.use(require('./routes/diwanPublic'));

// Serve only the approved frontend assets.
app.use(express.static(path.join(__dirname, '..', 'public')));

// API routes
app.use('/api/poetry', require('./routes/poetry'));
app.use('/api/diwan', require('./routes/diwan'));
app.use('/api/battles', require('./routes/battles'));

// Global error handler — never expose stack traces
app.use((err, req, res, next) => {
  console.error('[error]', err.message);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'حدث خطأ داخلي. يرجى المحاولة مرة أخرى.',
      retryable: true
    }
  });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  const hasExplicitPort = Boolean(shellPort);
  const preview = require('./lib/diwanPreview');
  const host = preview.enabled() ? preview.host : undefined;
  if (host) console.log('[Diwan] Local preview enabled for authorized development use only.');
  else if (process.env.DIWAN_LOCAL_PREVIEW === 'true') {
    console.warn('[Diwan] Preview disabled outside development.');
  }

  function startServer(port) {
    const server = app.listen(port, host, () => {
      console.log(`[ميدان الشعر] Server running at http://localhost:${port}`);
      console.log(`[ميدان الشعر] Home:      http://localhost:${port}/index.html`);
      console.log(`[ميدان الشعر] Generator: http://localhost:${port}/generator.html`);
      console.log(`[ميدان الشعر] Battle:    http://localhost:${port}/battle.html`);
    });

    server.on('error', err => {
      if (err.code === 'EADDRINUSE' && !hasExplicitPort) {
        console.warn(`[server] Port ${port} is busy; trying port ${Number(port) + 1}.`);
        startServer(Number(port) + 1);
        return;
      }

      console.error(`[server] Could not start on port ${port}: ${err.message}`);
      process.exitCode = 1;
    });
  }

  const { usePostgres } = require('./db/config');
  Promise.resolve().then(() => usePostgres()
    ? require('./db/pool').preparePostgres()
    : undefined
  ).then(() => startServer(PORT)).catch(err => {
    const reason = typeof err.message === 'string'
      && err.message.startsWith('PostgreSQL configuration is missing:')
      ? err.message
      : (err.code || 'DB_CONNECTION_ERROR');
    console.error('[server] PostgreSQL is unavailable; server was not started.',
      reason);
    process.exitCode = 1;
    return require('./db/pool').closePool();
  }).catch(() => {
    process.exitCode = 1;
  });
}

module.exports = app;

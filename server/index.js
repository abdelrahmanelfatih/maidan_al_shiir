const shellPort = process.env.PORT;
require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());

// The generator's data comes from the active backend, never from a static copy.
app.get('/verses.js', async (req, res, next) => {
  try {
    const verses = await require('./routes/poetry').loadPublicVerses();
    res.set('Cache-Control', 'no-store').type('application/javascript')
      .send(`const VERSES = ${JSON.stringify(verses)};\n`);
  } catch (err) {
    next(err);
  }
});

// Serve only the approved frontend assets.
app.use(express.static(path.join(__dirname, '..', 'public')));

// API routes
app.use('/api/poetry', require('./routes/poetry'));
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

  function startServer(port) {
    const server = app.listen(port, () => {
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

  startServer(PORT);
}

module.exports = app;

require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());

// Serve the entire project root as static (generator + battle pages)
app.use(express.static(path.join(__dirname, '..')));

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
  app.listen(PORT, () => {
    console.log(`[ميدان الشعر] Server running at http://localhost:${PORT}`);
    console.log(`[ميدان الشعر] Generator: http://localhost:${PORT}/index.html`);
    console.log(`[ميدان الشعر] Battle:    http://localhost:${PORT}/battle.html`);
  });
}

module.exports = app;

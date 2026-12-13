const { usePostgres } = require('../db/config');

// Chosen once at startup. No silent fallback: a database failure surfaces as an error.
module.exports = usePostgres() ? require('./pgBattleRepository') : require('../lib/store');

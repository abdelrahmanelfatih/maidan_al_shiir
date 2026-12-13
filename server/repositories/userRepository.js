async function ensureOwner(db) {
  await db.query(
    `INSERT INTO users (username, display_name, role) VALUES ('owner', 'Owner', 'owner')
     ON CONFLICT (username) DO NOTHING`);
  const { rows } = await db.query("SELECT id FROM users WHERE username = 'owner'");
  return rows[0].id;
}

module.exports = { ensureOwner };

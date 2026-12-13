const { usePostgres } = require("../db/config");

function matchesSnapshot(verse, snapshot) {
  if (String(verse.id) !== String(snapshot.id)) return false;
  let hasText = false;
  if (snapshot.sadr !== undefined) {
    hasText = true;
    if ((verse.sadr ?? null) !== snapshot.sadr) return false;
  }
  if (snapshot.ajuz !== undefined) {
    hasText = true;
    if ((verse.ajuz ?? null) !== snapshot.ajuz) return false;
  }
  if (snapshot.text !== undefined && snapshot.text !== null) {
    hasText = true;
    const fullText = verse.text ?? `${verse.sadr || ""}\n${verse.ajuz || ""}`;
    if (fullText !== snapshot.text) return false;
  }
  return hasText;
}

async function isPrivateSnapshot(snapshot, mode = "casual") {
  if (!snapshot) return true;
  if (snapshot.provenance === "user_generated" || snapshot.poet === "الشاعر") return true;
  if (usePostgres()) {
    const repository = require("../repositories/poetryRepository");
    return !(await repository.isAllowedBattleSnapshot(snapshot, mode));
  }
  const { battleSeedEntries } = require("./corpus");
  return !battleSeedEntries({ mode }).some(verse => matchesSnapshot(verse, snapshot));
}

module.exports = { isPrivateSnapshot };

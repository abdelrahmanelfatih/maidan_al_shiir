const baytEl       = document.getElementById("bayt");
const sadrEl       = document.getElementById("sadr");
const ajuzEl       = document.getElementById("ajuz");
const stanzaEl     = document.getElementById("stanza");
const attributionEl = document.getElementById("attribution");
const nextBtn      = document.getElementById("next");

// Only serve verses flagged standalone.
const pool = VERSES.filter((v) => v.standalone);
console.log(`[bayt] loaded ${VERSES.length} verses, ${pool.length} standalone`);

let lastId = null;

function pickRandom() {
  if (pool.length === 0) return null;
  const candidates = pool.length > 1 ? pool.filter((v) => v.id !== lastId) : pool;
  const verse = candidates[Math.floor(Math.random() * candidates.length)];
  lastId = verse.id;
  return verse;
}

function showVerse() {
  const verse = pickRandom();

  if (!verse) {
    sadrEl.textContent = "لا توجد أبيات";
    ajuzEl.textContent = "";
    stanzaEl.textContent = "";
    attributionEl.textContent = "أضف أبياتًا في verses.js";
    baytEl.classList.remove("is-stanza");
    return;
  }

  console.log("[bayt] showing", verse);

  const lines = verse.type === "stanza"
    ? String(verse.text || "").split(/\n+/).map((line) => line.trim()).filter(Boolean)
    : [];
  const sadr = verse.sadr || lines[0] || "";
  const ajuz = verse.ajuz || lines[1] || lines[0] || "";

  baytEl.classList.remove("is-stanza");
  stanzaEl.textContent = "";
  sadrEl.textContent = sadr;
  ajuzEl.textContent = ajuz;

  const poet = verse.poet === "الشاعر" ? "مجهول" : verse.poet;
  attributionEl.textContent = `${poet} — ${verse.poem}`;
}

nextBtn.addEventListener("click", showVerse);
showVerse();

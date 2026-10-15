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

  if (verse.type === "stanza") {
    // Free-verse: hide the two-column split, show the stanza block.
    baytEl.classList.add("is-stanza");
    sadrEl.textContent = "";
    ajuzEl.textContent = "";
    // \n becomes real line breaks via white-space: pre-line in CSS.
    stanzaEl.textContent = verse.text;
  } else {
    // Classical bayt: two hemistichs side by side.
    baytEl.classList.remove("is-stanza");
    sadrEl.textContent = verse.sadr;
    ajuzEl.textContent = verse.ajuz;
    stanzaEl.textContent = "";
  }

  // Attribution: poet — poem name. Mark personal poems with a pen glyph.
  const tag = verse.poet === "الشاعر" ? "✍ " : "";
  attributionEl.textContent = `${tag}${verse.poet} — ${verse.poem}`;
}

nextBtn.addEventListener("click", showVerse);
showVerse();

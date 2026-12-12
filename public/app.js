const PRIVATE_POET_MARKERS = new Set(["الشاعر", "—"]);

function isPublicStandaloneVerse(verse) {
  return Boolean(
    verse &&
    verse.standalone === true &&
    verse.provenance !== "user_generated" &&
    !PRIVATE_POET_MARKERS.has(verse.poet)
  );
}

function getPublicPool(verses) {
  return Array.isArray(verses) ? verses.filter(isPublicStandaloneVerse) : [];
}

function pickRandomFromPool(pool, lastId = null) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const candidates = pool.length > 1 ? pool.filter((v) => v.id !== lastId) : pool;
  const active = candidates.length > 0 ? candidates : pool;
  return active[Math.floor(Math.random() * active.length)];
}

function formatVerseDisplay(verse) {
  if (!verse) {
    return {
      mode: "empty",
      sadr: "لا توجد أبيات",
      ajuz: "",
      stanza: "",
      attribution: "أضف أبياتًا في verses.js"
    };
  }

  const poet = PRIVATE_POET_MARKERS.has(verse.poet)
    ? "مجهول"
    : (verse.poet || "مجهول");
  const attribution = verse.poem ? `${poet} — ${verse.poem}` : poet;

  if (verse.type === "stanza" || (!verse.sadr && !verse.ajuz && verse.text)) {
    return {
      mode: "stanza",
      sadr: "",
      ajuz: "",
      stanza: String(verse.text || "").trim(),
      attribution
    };
  }

  return {
    mode: "bayt",
    sadr: verse.sadr || "",
    ajuz: verse.ajuz || "",
    stanza: "",
    attribution
  };
}

if (typeof document !== "undefined") {
  const baytEl        = document.getElementById("bayt");
  const sadrEl        = document.getElementById("sadr");
  const ajuzEl        = document.getElementById("ajuz");
  const stanzaEl      = document.getElementById("stanza");
  const attributionEl = document.getElementById("attribution");
  const nextBtn       = document.getElementById("next");

  const sourceVerses = typeof VERSES !== "undefined" ? VERSES : [];
  const pool = getPublicPool(sourceVerses);
  console.log(`[bayt] loaded ${sourceVerses.length} verses, ${pool.length} standalone`);

  let lastId = null;

  function showVerse() {
    const verse = pickRandomFromPool(pool, lastId);
    if (verse) {
      lastId = verse.id;
      console.log("[bayt] showing", verse);
    }

    const display = formatVerseDisplay(verse);
    if (display.mode === "stanza") {
      baytEl.classList.add("is-stanza");
    } else {
      baytEl.classList.remove("is-stanza");
    }

    sadrEl.textContent = display.sadr;
    ajuzEl.textContent = display.ajuz;
    stanzaEl.textContent = display.stanza;
    attributionEl.textContent = display.attribution;
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", showVerse);
    showVerse();
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    isPublicStandaloneVerse,
    getPublicPool,
    pickRandomFromPool,
    formatVerseDisplay
  };
}

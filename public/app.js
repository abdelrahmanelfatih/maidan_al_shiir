async function requestRandomVerse(lastId = null, fetcher = fetch) {
  const query = lastId === null ? "" : `?excludeId=${encodeURIComponent(lastId)}`;
  let response;
  try {
    response = await fetcher(`/api/poetry/random${query}`, {
      headers: { Accept: "application/json" }
    });
  } catch {
    throw new Error("تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.");
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("تعذر قراءة استجابة الخادم.");
  }
  if (!response.ok) {
    const error = new Error(data?.error?.message || "تعذر تحميل بيت الشعر.");
    error.code = data?.error?.code;
    throw error;
  }
  if (!data?.verse) throw new Error("لم يُرجع الخادم بيتًا شعريًا صالحًا.");
  return data.verse;
}

function formatVerseDisplay(verse) {
  if (!verse) {
    return {
      mode: "empty",
      sadr: "لا توجد أبيات منشورة ومتاحة حاليًا",
      ajuz: "",
      stanza: "",
      attribution: ""
    };
  }

  const poet = verse.poet || "مجهول";
  const poem = verse.poem || verse.poemTitle;
  const attribution = poem ? `${poet} — ${poem}` : poet;

  if (verse.type === "stanza" || (!verse.sadr && !verse.ajuz && verse.text)) {
    return {
      mode: "stanza",
      sadr: "",
      ajuz: "",
      stanza: String(verse.text || ""),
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

  let lastId = null;

  async function showVerse() {
    nextBtn.disabled = true;
    baytEl.setAttribute("aria-busy", "true");
    sadrEl.textContent = "جاري تحميل بيت الشعر...";
    ajuzEl.textContent = "";
    stanzaEl.textContent = "";
    attributionEl.textContent = "";

    let display;
    try {
      const verse = await requestRandomVerse(lastId);
      lastId = verse.id;
      display = formatVerseDisplay(verse);
    } catch (err) {
      display = err.code === "NO_VERSE_AVAILABLE"
        ? formatVerseDisplay(null)
        : {
          mode: "error",
          sadr: "تعذر تحميل بيت الشعر",
          ajuz: "",
          stanza: "",
          attribution: err.message || "يرجى المحاولة مرة أخرى."
        };
    } finally {
      nextBtn.disabled = false;
      baytEl.setAttribute("aria-busy", "false");
    }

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
    requestRandomVerse,
    formatVerseDisplay
  };
}

// Leave capacity for browsing in the ten-client application pool. A short
// or single-word query may match much of the corpus, even when it uses GIN.
const MAX_ACTIVE = 8;
const MAX_BROAD = 3;
const MAX_SHORT = 2;
const MAX_WAITING = 8;
const MAX_WAIT_MS = 8000;

let active = 0;
let activeBroad = 0;
let activeShort = 0;
const waiting = [];

function available(kind) {
  return active < MAX_ACTIVE
    && (kind === "phrase" || activeBroad < MAX_BROAD)
    && (kind !== "short" || activeShort < MAX_SHORT);
}

function reserve(kind) {
  active++;
  if (kind !== "phrase") activeBroad++;
  if (kind === "short") activeShort++;
  return () => {
    active--;
    if (kind !== "phrase") activeBroad--;
    if (kind === "short") activeShort--;
    // Full scans waiting for their lane must not block indexed words or phrases.
    for (const item of [...waiting]) {
      if (available(item.kind)) item.finish(reserve(item.kind));
    }
  };
}

function acquireVerseSearch(term, signal) {
  if (signal.aborted) return Promise.resolve(null);
  const kind = [...term].length < 3 ? "short" : term.includes(" ") ? "phrase" : "word";
  if (available(kind)) return Promise.resolve(reserve(kind));
  if (waiting.length >= MAX_WAITING) return Promise.resolve(null);

  return new Promise(resolve => {
    const abort = () => item.finish(null);
    const item = {
      kind,
      finish(release) {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        waiting.splice(waiting.indexOf(item), 1);
        resolve(release);
      }
    };
    const timer = setTimeout(abort, MAX_WAIT_MS);
    waiting.push(item);
    signal.addEventListener("abort", abort, { once: true });
  });
}

module.exports = { acquireVerseSearch };

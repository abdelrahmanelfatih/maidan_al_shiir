const ARABIC_RE = /[\u0600-\u06ff]/;
const REPLACEMENT_RE = /[�]/;
const MOJIBAKE_RE = /(?:Ø.|Ù.|Ã.|Â.){2,}/;

const SENSITIVE_PATTERNS = Object.freeze([
  { code: "sensitive_explicit_sexual", pattern: /(اغتصاب|لواط|زنا|مباضعة|فاحشة|نهود|ثدي|عري|عارية|فرج)/ },
  { code: "sensitive_wine", pattern: /(خمر|خمرة|سلاف|مدام)/ }
]);

const LEGACY_SCREEN_EVIDENCE = "Deterministic acceptance-policy screen; not expert literary verification or a final contextual content decision.";
const SCREEN_EVIDENCE = "Diwan contextual screen v2; deterministic review signals, not expert literary verification.";
const SEXUAL_WORD = /^(?:[وفبلك]{0,3}(?:ال)?)(?:اغتصاب|لواط|زنا|زنى|مباضع[هة]|فاحش[هة]|فواحش|نهود|ثدي(?:ان|ين)?|اثداء|عري(?:ان[هة]?|انين)?|عرا[هة]|عاري(?:[هة]|ات|ين|ان)?|فرج)(?:ا|ه[مان]?|ي|نا|ك[من]?|ها|هم|هن)?$/;
const WINE_WORD = /^(?:[وفبلك]{0,3}(?:ال)?)(?:خمر(?:[هة]|ا|ين|ات)?|خمور|سلاف(?:[هة]|ا)?|مدام(?:[هة]|ا)?|عقار(?:ا)?)(?:ه|ها|هم|نا|ك|ي)?$/;
const WINE_SCENE = /^(?:[وفبلك]{0,3}(?:ال)?)(?:اشرب(?:وا)?|شرب(?:ت|ه|ها|تم|وا)?|نشرب|سق(?:اني|ني)(?:ها)?|اسقني(?:ها)?|طلبوا|تعلل|كاس(?:ه|ها|ي|ا)?|كؤوس(?:ها)?|خمار(?:ه|ها)?|خمار[هة]|راقود|دن(?:ه|ها)?|سكران(?:[هة])?|سكر(?:ه|ها|ا)?|مزجت|مزاجها|نديم|ندامى|عتيق[هة]|لنطرب|تستعذب)$/;
const GROUP = "(?:اليهود|النصارى|المسلمون|المسيحيون|العرب|العجم)";
const GROUP_ABUSE = new RegExp(`(?:^| )${GROUP} (?:كلهم |هم )?(?:حشرات|حثالة|انجاس|خنازير|قرود)(?: |$)|دسائس لا تدري ${GROUP} بعشرها`);

function normalizeScreenText(text) {
  return String(text || "").normalize("NFKC")
    .replace(/[\p{M}\u0640\u200c-\u200f]/gu, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[^\p{L}]+/gu, " ").trim();
}

function contentSignals(title, verses) {
  const units = [title, ...verses.map(v => v.text || `${v.sadr || ""} ${v.ajuz || ""}`)]
    .map(normalizeScreenText);
  const wineUnits = units.map(unit => unit.replace(
    /(?:^| )(?:(?:[وفب]?خمر (?:المحبة|الغرام|الصبا|الشباب|الحب|الهوى))|(?:شربت السهاد فيه مداما)|(?:نعتك الخمر)|(?:سلافة من ضياء الفهم لا العنب))(?= |$)/g, " "));
  const signals = new Set();
  for (const [index, unit] of units.entries()) {
    // Remove only phrases whose immediate syntax resolves the ambiguous word.
    const sexualContext = unit
      .replace(/(?:^| )(?:(?:[وف]?(?:من|بعد|قرب|انتظر|يرتجي) (?:ال)?فرج(?:ا)?(?: من طول هجرت[هكي]| من الله)?)|(?:[وف]?لم يكن فرج من طول هجرت[هكي])|(?:[وف]?فرج الله (?:هم[هكي]|كرب[هكي])))(?= |$)/g, " ");
    if (sexualContext.split(" ").some(word => SEXUAL_WORD.test(word)) ||
        /(?:^| )فمثلك حبلى قد طرقت ومرضع(?: |$)/.test(unit)) {
      signals.add("sensitive_explicit_sexual");
    }
    const nearby = wineUnits.slice(Math.max(0, index - 1), index + 2).join(" ").split(" ");
    if (wineUnits[index].split(" ").some(word => WINE_WORD.test(word)) &&
        (nearby.some(word => WINE_SCENE.test(word)) ||
          /(?:^| )(?:غاد المدام|ف?جود لنا الخمرا|تعلنا بمدام|بنت الكروم|قف جانب الدير سل عنها القساسيسا)(?: |$)/.test(unit))) {
      signals.add("sensitive_wine_context");
    }
    if (GROUP_ABUSE.test(unit)) signals.add("sensitive_group_abuse");
  }
  return [...signals];
}

function classifyPoemForAcceptance(poem, verses = [], { archivalContextReviewed = false } = {}) {
  const reasons = [];
  const technical = [];
  const rights = [];
  const sensitive = contentSignals(poem.title, verses);

  if (!poem.title || !String(poem.title).trim()) technical.push("missing_title");
  if (!poem.poet || !String(poem.poet).trim()) technical.push("missing_poet");
  if (!verses.length) technical.push("missing_verses");

  const orders = verses.map(v => Number(v.verseOrder));
  if (orders.some(order => !Number.isInteger(order) || order < 1)) technical.push("invalid_verse_order");
  if (orders.length && orders.some((order, index) => order !== index + 1)) technical.push("non_contiguous_verse_order");

  for (const verse of verses) {
    const text = String(verse.text || `${verse.sadr || ""} ${verse.ajuz || ""}`).trim();
    if (!text) technical.push("empty_verse");
    if (REPLACEMENT_RE.test(text)) technical.push("replacement_character");
    if (MOJIBAKE_RE.test(text)) technical.push("encoding_corruption");
    if (/\b(?:PageV\d+P\d+|ms\d+)\b|%~%/.test(text)) technical.push("unremoved_editorial_marker");
    if (!ARABIC_RE.test(text)) technical.push("no_arabic_script");
    if (verse.unitType === "bayt" && (!String(verse.sadr || "").trim() || !String(verse.ajuz || "").trim())) {
      technical.push("incomplete_hemistich");
    }
    if (verse.unitType === "stanza" && (!String(verse.text || "").trim())) technical.push("empty_stanza");
  }

  if (!(["public_domain", "licensed"].includes(poem.copyrightStatus))) {
    rights.push("rights_not_cleared");
  }
  if (!poem.sourceId) rights.push("source_record_missing");
  if (!poem.sourceUrl || !poem.attributionEvidence || !poem.licenseEvidence) rights.push("rights_evidence_incomplete");

  const uniqueTechnical = [...new Set(technical)];
  const uniqueRights = [...new Set(rights)];
  const uniqueSensitive = [...new Set(sensitive)];
  const hasTechnicalFailure = uniqueTechnical.length > 0;
  const hasRightsIssue = uniqueRights.length > 0;
  // Only an editorial decision, not a poet name, genre or keyword, resolves
  // a context signal. It cannot change source, attribution or text checks.
  const hasContextualIssue = uniqueSensitive.length > 0 && !archivalContextReviewed;
  const attributionUnresolved = !["verified_historical", "attributed", "anonymous", "dataset_import"]
    .includes(poem.provenanceStatus);
  const boundariesUnresolved = poem.completenessStatus === "unknown";
  const acceptanceStatus = hasTechnicalFailure
    ? "excluded"
    : (hasRightsIssue || hasContextualIssue || attributionUnresolved || boundariesUnresolved ? "pending_review" : "accepted");

  if (hasTechnicalFailure) reasons.push(...uniqueTechnical.map(code => `technical_${code}`));
  if (hasRightsIssue) reasons.push(...uniqueRights);
  if (attributionUnresolved) reasons.push("attribution_unresolved");
  if (boundariesUnresolved) reasons.push("boundaries_unresolved");
  if (hasContextualIssue) reasons.push(...uniqueSensitive);
  if (archivalContextReviewed) reasons.push("archival_context_reviewed");

  return {
    acceptanceStatus,
    reasonCodes: reasons.length ? [...new Set(reasons)] : ["automated_policy_pass"],
    technicalStatus: hasTechnicalFailure ? "excluded" : "accepted",
    contentStatus: hasContextualIssue ? "pending_review" : "accepted",
    authenticityStatus: attributionUnresolved ? "pending_review" : "accepted",
    boundaryStatus: boundariesUnresolved ? "pending_review" : "accepted",
    rightsStatus: hasRightsIssue ? "pending_review" : "accepted",
    sensitiveCodes: uniqueSensitive,
    technicalCodes: uniqueTechnical,
    rightsCodes: uniqueRights,
    evidence: SCREEN_EVIDENCE
  };
}

module.exports = { SENSITIVE_PATTERNS, LEGACY_SCREEN_EVIDENCE, classifyPoemForAcceptance };

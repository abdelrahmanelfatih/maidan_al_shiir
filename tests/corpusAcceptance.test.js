const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyPoemForAcceptance } = require("../server/lib/corpusAcceptance");

const basePoem = {
  title: "قصيدة موثقة",
  poet: "شاعر عربي",
  provenanceStatus: "dataset_import",
  copyrightStatus: "public_domain",
  sourceId: 1,
  sourceUrl: "https://example.test/source",
  attributionEvidence: "Source attribution",
  licenseEvidence: "Public domain",
  completenessStatus: "complete"
};

test("acceptance policy accepts structurally valid ordinary poetry", () => {
  const decision = classifyPoemForAcceptance(basePoem, [{
    verseOrder: 1, unitType: "bayt", sadr: "هذا نص عربي", ajuz: "وهذا شطر ثان", text: "هذا نص عربي\nوهذا شطر ثان"
  }]);
  assert.equal(decision.acceptanceStatus, "accepted");
  assert.deepEqual(decision.reasonCodes, ["automated_policy_pass"]);
});

function reviewVerse(sadr, ajuz, poem = basePoem) {
  return classifyPoemForAcceptance(poem, [{ verseOrder: 1, unitType: "bayt", sadr, ajuz }]);
}

test("wine vocabulary alone, literary discussion, and explicit metaphors are not blockers", () => {
  assert.equal(reviewVerse("خمر في قصيدة", "نص عربي").acceptanceStatus, "accepted");
  assert.equal(reviewVerse("فقد طال ما أزرى به نعتك الخمر", "دعاني إلى نعت الطلول").acceptanceStatus, "accepted");
  assert.equal(reviewVerse("فقد سكرَت نفسي بخمرِ المحبّة", "كذا طيّبوا شَعري").acceptanceStatus, "accepted");
});

test("literal drinking scenes with contextual cues stay in review", () => {
  const decision = classifyPoemForAcceptance(basePoem, [{
    verseOrder: 1, unitType: "bayt", sadr: "فسقنيها سلافاً سلسلا", ajuz: "حجبت في دنها حقبا"
  }]);
  assert.equal(decision.acceptanceStatus, "pending_review");
  assert.equal(decision.contentStatus, "pending_review");
  assert.equal(decision.technicalStatus, "accepted");
});

test("Arabic word boundaries rule out author names, homographs, and longer innocent words", () => {
  const decision = reviewVerse("فيا ليت شِعري ما يحاول شعره", "وأسلافي وعريقي والزنار",
    { ...basePoem, poet: "أبو العلاء المعري" });
  assert.equal(decision.acceptanceStatus, "accepted");
  assert.equal(reviewVerse("يا رب إن لم يكن في وصله طمع", "ولم يكن فرج من طول هجرته").acceptanceStatus, "accepted");
  const marked = reviewVerse("ذكروا الزِّنَا والفاحشة", "وهذا موضع يحتمل السياق");
  assert.ok(marked.sensitiveCodes.includes("sensitive_explicit_sexual"));
});

test("a contextual exception does not suppress other signals in the same poem", () => {
  const decision = reviewVerse("سكرَت نفسي بخمر المحبة", "ووصف الاغتصاب ونهودا");
  assert.deepEqual(decision.sensitiveCodes, ["sensitive_explicit_sexual"]);
  assert.ok(reviewVerse("سقاني عقارا صب فيها مزاجها", "فأضحك عن ثغر الحباب فم الكاس")
    .sensitiveCodes.includes("sensitive_wine_context"));
});

test("criticism of conduct is not conflated with dehumanizing groups", () => {
  assert.equal(reviewVerse("بئس البخيل إذا توانى", "ما كان يرحم سائلا").contentStatus, "accepted");
  assert.deepEqual(reviewVerse("زعموا أن اليهود هم حشرات", "فهذا قول مذكور").sensitiveCodes,
    ["sensitive_group_abuse"]);
});

test("a resolved content flag cannot override licensing or unresolved markup", () => {
  assert.equal(reviewVerse("قد سكرَت نفسي بخمر المحبة", "نص عربي",
    { ...basePoem, licenseEvidence: null }).acceptanceStatus, "pending_review");
  assert.equal(reviewVerse("هذا ms095 كلام", "نص عربي").acceptanceStatus, "excluded");
});

test("corrupt or incomplete structure is excluded from publication but remains reviewable", () => {
  const decision = classifyPoemForAcceptance(basePoem, [{
    verseOrder: 2, unitType: "bayt", sadr: "هذا نص عربي", ajuz: "", text: "هذا نص عربي"
  }]);
  assert.equal(decision.acceptanceStatus, "excluded");
  assert.ok(decision.reasonCodes.includes("technical_non_contiguous_verse_order"));
  assert.ok(decision.reasonCodes.includes("technical_incomplete_hemistich"));
});

test("an individual archival review resolves context without overriding independent gates", () => {
  const verses = [{ verseOrder: 1, unitType: "bayt", sadr: "فسقنيها سلافاً سلسلا", ajuz: "حجبت في دنها حقبا" }];
  const options = { archivalContextReviewed: true };
  const reviewed = classifyPoemForAcceptance(basePoem, verses, options);
  assert.equal(reviewed.acceptanceStatus, "accepted");
  assert.deepEqual(reviewed.reasonCodes, ["archival_context_reviewed"]);
  assert.deepEqual(reviewed.sensitiveCodes, ["sensitive_wine_context"]);
  assert.equal(classifyPoemForAcceptance({ ...basePoem, licenseEvidence: "" }, verses, options).acceptanceStatus, "pending_review");
  assert.equal(classifyPoemForAcceptance({ ...basePoem, provenanceStatus: "disputed" }, verses, options).acceptanceStatus, "pending_review");
  assert.equal(classifyPoemForAcceptance({ ...basePoem, completenessStatus: "unknown" }, verses, options).acceptanceStatus, "pending_review");
  assert.equal(classifyPoemForAcceptance(basePoem, [{ ...verses[0], ajuz: "" }], options).acceptanceStatus, "excluded");
});

test("pinned recovery keeps one source representation and does not skip Zuhayr’s first parameter", () => {
  const { sourceBlocks, recovered } = require("../server/db/publish-reviewed-muallaqat");
  const [labid, zuhayr] = recovered.map(sourceBlocks);
  assert.deepEqual(labid.map(block => block.length), [88, 88]);
  assert.notEqual(labid[0][12].ajuz, labid[1][12].ajuz);
  assert.ok(labid[0][12].ajuz.includes("وق"));
  assert.equal(zuhayr[0].length, 62);
  assert.equal(zuhayr[0][0].verseOrder, 1);
  assert.match(zuhayr[0][0].sadr, /^أَمِنْ أُمِّ أَوْفَى/);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseNumberedOpenitiDiwan, parseLaqitPreface } = require("../server/db/extract-historical-poems");

const header = "######OpenITI#\n#META#Header#End#\n";
const options = { poet: "شاعر", slugPrefix: "test", stableSourceLines: true };

test("Laqit's four-verse preface requires agreement and does not extend into the ode", () => {
  const primary = ["# البحر : وافر تام 1",
    "# % شطر أول % عجز أول % 2", "# % شطر ثاني % عجز ثاني % 4",
    "# % شطر ثالث % عجز ثالث % 5", "# % شطر أخير % عجز أخير % PageV01P001 البحر",
    "~~: بسيط تام 1", "# % الشطر من القصيدة % وليس من المقدمة % 2"].join("\n");
  const witness = ["البحر : وافر تام ( شطر أول %~% عجز أول", "# شطر ثاني %~% عجز ثاني",
    "# شطر ثالث %~% عجز ثالث", "# شطر أخير %~% عجز أخير",
    "PageV01P001", "# البحر : بسيط تام"].join("\n");
  const result = parseLaqitPreface(primary, witness, options);
  assert.equal(result.poems.length, 1);
  assert.equal(result.poems[0].verses.length, 4);
  assert.equal(result.poems[0].completenessStatus, "excerpt");
  assert.equal(parseLaqitPreface(primary, witness.replace("عجز ثاني", "عجز مخالف"), options).poems.length, 0);
  assert.equal(parseLaqitPreface(primary, witness.replace("# البحر : بسيط تام", ""), options).poems.length, 0);
});

test("the verified Abu Nuwas cache has a version-specific Arabica header", () => {
  const source = "#####ARABICA#SUBJECT#\n#NewRec# 010.AuthorNAME :: الحسن بن هانئ\n" +
    "#####FILENAME#JK_007604\n# البحر : بسيط تام 1\n" +
    "# % هذا شطر % وهذا شطر آخر % 2\n# % وهذا بيت % وهذا عجزه % 3";
  assert.equal(parseNumberedOpenitiDiwan(source, { ...options, legacyJkId: "JK_007604" }).poems.length, 1);
  assert.equal(parseNumberedOpenitiDiwan(source, { ...options, legacyJkId: "JK_007610" }).poems.length, 0);
  assert.equal(parseNumberedOpenitiDiwan(source, options).poems.length, 0);
});

test("al-Maarri uses meter headings, leading numbers, and percent-tilde-percent", () => {
  const result = parseNumberedOpenitiDiwan(header + `# البحر : بسيط تام
# 1 الدهر كالربع لم يعلم بحالته %~% هل عند ذي الدار من سكانها خبر ؟
# 2 وسوف يقدم حتى يستسر به %~% سنا النهار ويفني شرخه ms001 الكبر
PageV01P001
# البحر : بسيط تام
# 1 منازل المجد من سكانها دثر %~% قد عثرتهم صروف بالفتى عثر
# 2 هب الديانة لا ترعى فما لهم %~% حق المروءة لم يرعوا وإن كثروا ؟`, options);
  assert.deepEqual(result.poems.map(p => p.corpusSlug), ["test-00003", "test-00007"]);
  assert.deepEqual(result.poems[0].sourceMeter, { label: "بسيط تام", line: 3 });
  assert.equal(result.poems[0].bahr, null);
  assert.equal(result.poems[0].verses[1].ajuz, "سنا النهار ويفني شرخه الكبر");
  assert.equal(result.poems[0].verses[0].ajuz, "هل عند ذي الدار من سكانها خبر ؟");
  assert.equal(result.rejected.length, 0);
});

test("legacy JK page wrapping and an explicit terminal heading preserve numbered boundaries", () => {
  const result = parseNumberedOpenitiDiwan(header + `# البحر : طويل 1
# % صبوت وهل تصبو ورأسك أشيب % وفاتتك بالرهن المرامق زينب % PageV01P001
~~2
# % وغيرها عن وصلها الشيب إنه % شفيع إلى بيض الخدور مدرب % %
~~البحر : كامل تام 1
# % حلت تماضر بعدنا رببا % فالغمر فالمرين فالشعبا % 2
# % حلت شآمية وحل قسا % أهلي فكان طلابها نصبا % 3`, options);
  assert.deepEqual(result.poems.map(p => p.verses.length), [2, 2]);
  assert.deepEqual(result.poems[1].sourceMeter, { label: "كامل تام", line: 7 });
  assert.equal(result.poems[0].verses[1].ajuz, "شفيع إلى بيض الخدور مدرب");
  assert.equal(result.rejected.length, 0);
});

test("gaps, unnumbered endings, and lacunae are not silently repaired", () => {
  const result = parseNumberedOpenitiDiwan(header + `# البحر : بسيط تام
# 1 هذا شطر %~% وهذا شطر
# 3 هنا شطر %~% وهنا شطر
# البحر : بسيط تام
# 1 هذا شطر %~% . . . كلام
# 2 هذا شطر %~% وهذا شطر
# البحر : بسيط تام
# 1 هذا شطر %~% وهذا شطر
# 2 شطر بلا عجز`, options);
  assert.equal(result.poems.length, 0);
  assert.deepEqual(result.rejected.map(r => r.reason),
    ["missing_or_unexpected_verse_number", "ambiguous_or_corrupt_hemistich", "ambiguous_or_corrupt_hemistich"]);
  const noEnding = parseNumberedOpenitiDiwan(header + `# البحر : طويل 1
# % هذا شطر % وهذا شطر % 2
# % هذا شطر % وهذا شطر %`, options);
  assert.equal(noEnding.poems.length, 0);
  assert.equal(noEnding.rejected[0].reason, "missing_or_unexpected_verse_number");
});

test("headings are required and singleton pieces retain the existing minimum", () => {
  assert.equal(parseNumberedOpenitiDiwan(header + "# 1 أقول هنا %~% وهذا كلام", options).poems.length, 0);
  const singleton = parseNumberedOpenitiDiwan(header + "# البحر : سريع\n# 1 أقول هنا %~% وهذا كلام", options);
  assert.equal(singleton.tooShort, 1);
  assert.equal(singleton.poems.length, 0);
  const oneHeading = parseNumberedOpenitiDiwan(header + `# البحر : سريع
# 1 أقول هنا %~% وهذا كلام
# 2 هذا شطر %~% وهذا شطر`, { ...options, requireCollectionHeadings: true });
  assert.equal(oneHeading.poems.length, 0);
  assert.equal(oneHeading.rejected[0].reason, "collection_has_only_one_boundary");
});

test("only the identified unnumbered edition may omit verse numbers", () => {
  const source = header + `# البحر : كامل تام
# ماذا على طيف الأحبة لو سرى %~% وعليهم لو سامحوني بالكرى
PageV01P001
# جنحوا إلى قول الوشاة فأعرضوا %~% والله يعلم أن ذلك مفترى
# البحر : طويل
# 1 هذا ترقيم لا ينتمي إلى هذه الطبعة %~% وهذا شطر ثان`;
  const result = parseNumberedOpenitiDiwan(source, { ...options, unnumbered: true });
  assert.deepEqual(result.poems.map(poem => poem.verses.length), [2]);
  assert.equal(result.rejected.length, 1);
  assert.equal(parseNumberedOpenitiDiwan(source, options).poems.length, 0);
});

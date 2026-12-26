require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { withTransaction, closePool } = require("./pool");
const { assertAdminTarget } = require("./config");
const { normalizeText } = require("../lib/textSearch");
const { isPublicationEligible, getPublicationEligibilityFailures } = require("../lib/publicationEligibility");
const { classifyPoemForAcceptance } = require("../lib/corpusAcceptance");

const DEFAULT_CORPUS_PATH = path.join(__dirname, "..", "data", "corpus", "wikisource-classical.json");

const VALID_PERIODS = new Set([
  "pre_islamic", "islamic", "umayyad", "abbasid", "andalusian",
  "mamluk", "ottoman", "nahda", "modern", "contemporary", "unknown"
]);
const VALID_REUSE_CLASSES = new Set([
  "commercial_reusable",
  "noncommercial_only",
  "restricted_pending_review"
]);

const FANNORFLOP_ERA_MAP = {
  "قبل الإسلام": "pre_islamic",
  "العصر الإسلامي": "islamic",
  "الشعراء المخضرمون": "islamic",
  "العصر الأموي": "umayyad",
  "العصر العباسي": "abbasid",
  "عصر بين الدولتين": "abbasid",
  "الدولة الفاطمية": "abbasid",
  "الدولة الايوبية": "abbasid",
  "المغرب والأندلس": "andalusian",
  "الدولة المملوكية": "mamluk",
  "العصر العثماني": "ottoman",
  "العصر الحديث": "modern"
};

function cleanArabicText(text) {
  return String(text || "")
    .replace(/ـ+/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function adaptFannOrFlopDataset(rawArray) {
  if (!Array.isArray(rawArray)) {
    throw new Error("FannOrFlop dataset must be a JSON array");
  }

  const poems = [];
  const adapterRejected = [];

  for (let i = 0; i < rawArray.length; i++) {
    const item = rawArray[i];
    if (!item || typeof item !== "object") {
      adapterRejected.push({ index: i, id: null, reason: "not_an_object" });
      continue;
    }

    const title = cleanArabicText(item.title);
    const poet = cleanArabicText(item.author);
    const period = FANNORFLOP_ERA_MAP[item.era] || "unknown";
    const rawVerses = Array.isArray(item.explanation) ? item.explanation : [];
    const verses = [];
    let hasMalformedVerse = false;

    for (let vIdx = 0; vIdx < rawVerses.length; vIdx++) {
      const rawText = String(rawVerses[vIdx]?.verse || "");
      const lines = rawText.split(/\r?\n+/).map(cleanArabicText).filter(Boolean);
      if (lines.length === 2) {
        verses.push({
          verseOrder: vIdx + 1,
          unitType: "bayt",
          sadr: lines[0],
          ajuz: lines[1]
        });
      } else if (lines.length === 1 && lines[0]) {
        // Single-line verse without clear hemistich split: preserve as stanza without guessing
        verses.push({
          verseOrder: vIdx + 1,
          unitType: "stanza",
          sadr: null,
          ajuz: null,
          text: lines[0]
        });
      } else {
        hasMalformedVerse = true;
        break;
      }
    }

    if (!title || !poet || verses.length === 0 || hasMalformedVerse) {
      adapterRejected.push({
        index: i,
        id: item.id || null,
        reason: hasMalformedVerse ? "malformed_verse_structure" : "missing_required_fields"
      });
      continue;
    }

    const isComplete = Number.isInteger(item.verse_count) && item.verse_count > 0 && verses.length === item.verse_count;
    const meterName = item.meter && item.meter !== "غير محدد" ? `بحر ${cleanArabicText(item.meter)}` : null;

    poems.push({
      corpusSlug: `fannorflop-${item.id || i}`,
      title,
      poet,
      poetTransliteration: null,
      literaryPeriod: period,
      bahr: meterName,
      completenessStatus: isComplete ? "complete" : "excerpt",
      sourceName: "FannOrFlop (MBZUAI Oryx, EMNLP 2025)",
      sourceUrl: item.source && String(item.source).startsWith("http")
        ? item.source
        : "https://huggingface.co/datasets/omkarthawakar/FannOrFlop",
      sourceEdition: "mbzuai-oryx/FannOrFlop v1",
      reusePermission: null,
      provenanceStatus: "dataset_import",
      copyrightStatus: "unknown",
      verses
    });
  }

  return {
    source: {
      slug: "fannorflop-emnlp-2025",
      name: "FannOrFlop (MBZUAI Oryx, EMNLP 2025)",
      url: "https://huggingface.co/datasets/omkarthawakar/FannOrFlop",
      license: "Apache-2.0",
      attribution: "MBZUAI Oryx / FannOrFlop contributors",
      notes: "Apache-2.0 applies to the dataset. Verify the poem, edition and transcription separately before publication."
    },
    poems,
    adapterRejected
  };
}

function validatePoemRecord(poem, index) {
  const errors = [];
  if (!poem || typeof poem !== "object") {
    return [`Record #${index}: not an object`];
  }
  if (!poem.corpusSlug || typeof poem.corpusSlug !== "string") {
    errors.push("missing corpusSlug");
  }
  if (!poem.title || typeof poem.title !== "string" || !poem.title.trim()) {
    errors.push("missing title");
  }
  if (!poem.poet || typeof poem.poet !== "string" || !poem.poet.trim()) {
    errors.push("missing poet");
  }
  if (!poem.literaryPeriod || !VALID_PERIODS.has(poem.literaryPeriod)) {
    errors.push(`invalid literaryPeriod: ${poem.literaryPeriod}`);
  }
  if (!poem.sourceUrl || typeof poem.sourceUrl !== "string" || !poem.sourceUrl.startsWith("http")) {
    errors.push("missing or invalid sourceUrl");
  }
  if (poem.reuseClass && !VALID_REUSE_CLASSES.has(poem.reuseClass)) {
    errors.push(`invalid reuseClass: ${poem.reuseClass}`);
  }
  if (!String(poem.corpusSlug).startsWith("fannorflop-") &&
      (!poem.reusePermission || typeof poem.reusePermission !== "string")) {
    errors.push("missing reusePermission");
  }
  if (!Array.isArray(poem.verses) || poem.verses.length === 0) {
    errors.push("verses must be a non-empty array");
  } else {
    const seenOrders = new Set();
    poem.verses.forEach((v, vIdx) => {
      const order = v.verseOrder ?? (vIdx + 1);
      if (!Number.isInteger(order) || order < 1) {
        errors.push(`verse[${vIdx}]: invalid verseOrder`);
      } else if (seenOrders.has(order)) {
        errors.push(`verse[${vIdx}]: duplicate verseOrder ${order}`);
      }
      seenOrders.add(order);
      const unitType = v.unitType || "bayt";
      if (unitType === "bayt") {
        if (!v.sadr || !String(v.sadr).trim() || !v.ajuz || !String(v.ajuz).trim()) {
          errors.push(`verse[${vIdx}]: missing sadr or ajuz hemistich`);
        }
      } else if (!v.text || !String(v.text).trim()) {
        errors.push(`verse[${vIdx}]: missing stanza text`);
      }
    });
  }
  return errors;
}

function validateCorpusDataset(dataset) {
  if (!dataset || typeof dataset !== "object" || !Array.isArray(dataset.poems)) {
    throw new Error("Corpus JSON must be an object with a 'poems' array");
  }

  const seenSlugs = new Set();
  const seenPoetTitles = new Set();
  const validPoems = [];
  const invalidRecords = [];
  const duplicates = [];

  dataset.poems.forEach((poem, idx) => {
    const errors = validatePoemRecord(poem, idx);
    if (errors.length > 0) {
      invalidRecords.push({ index: idx, slug: poem?.corpusSlug || null, errors });
      return;
    }

    const slug = poem.corpusSlug.trim();
    const poetTitleKey = `${normalizeText(poem.poet)}::${normalizeText(poem.title)}`;

    if (seenSlugs.has(slug) || seenPoetTitles.has(poetTitleKey)) {
      duplicates.push({ index: idx, slug, title: poem.title, poet: poem.poet });
      return;
    }

    seenSlugs.add(slug);
    seenPoetTitles.add(poetTitleKey);
    validPoems.push(poem);
  });

  return {
    source: dataset.source || {},
    validPoems,
    invalidRecords,
    duplicates
  };
}

async function ensureSourceRecord(db, sourceMeta = {}) {
  const slug = sourceMeta.slug || "arabic-wikisource";
  const name = sourceMeta.name || "Arabic Wikisource (ويكي مصدر)";
  const url = sourceMeta.url || "https://ar.wikisource.org";
  const license = sourceMeta.license || "CC-BY-SA-4.0 / Public Domain historical text";
  const attribution = sourceMeta.attribution || "Arabic Wikisource contributors";
  const reuseClass = sourceMeta.reuseClass || "commercial_reusable";
  if (!VALID_REUSE_CLASSES.has(reuseClass)) {
    throw new Error(`Invalid source reuseClass: ${reuseClass}`);
  }
  const notes = [
    sourceMeta.notes || "Verified open-licensed classical and modern Arabic poetry transcriptions.",
    `Reuse classification: ${reuseClass}.`
  ].join(" ");

  await db.query(
    `INSERT INTO sources (slug, source_name, source_url, dataset_name, license_information, attribution_information, access_date, notes)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, $7)
     ON CONFLICT (slug) DO UPDATE SET
       source_name = EXCLUDED.source_name,
       source_url = COALESCE(sources.source_url, EXCLUDED.source_url),
       license_information = COALESCE(sources.license_information, EXCLUDED.license_information),
       attribution_information = COALESCE(sources.attribution_information, EXCLUDED.attribution_information),
       notes = COALESCE(sources.notes, EXCLUDED.notes)`,
    [slug, name, url, slug, license, attribution, notes]
  );

  const { rows } = await db.query("SELECT id FROM sources WHERE slug = $1", [slug]);
  return { id: rows[0].id, attribution, license, notes, reuseClass };
}

async function upsertPoet(db, { name, transliteration, periodSlug }) {
  await db.query(
    `INSERT INTO poets (name, normalized_name, transliterated_name, literary_period_id, attribution_status)
     SELECT $1, $2, $3, id, 'verified' FROM literary_periods WHERE slug = $4
     ON CONFLICT (name) DO UPDATE SET
       transliterated_name = COALESCE(poets.transliterated_name, EXCLUDED.transliterated_name),
       updated_at = now()`,
    [name, normalizeText(name), transliteration || null, periodSlug]
  );
  const { rows } = await db.query("SELECT id FROM poets WHERE name = $1", [name]);
  return rows[0].id;
}

const OPENING_PUNCTUATION = ",.;:!?،؛؟«»“”‘’()[]…-–—\"'";

function historicalOpening(text) {
  return normalizeText(String(text).replace(/\b(?:ms\d+|PageV\d+P\d+)\b/g, " ")
    .split("").filter(character => !OPENING_PUNCTUATION.includes(character)).join(""));
}

async function importCorpusDataset(dataset, {
  dryRun = false, skipAdminCheck = false, batchSize = 200, onProgress = null, screenOnImport = false,
  foldHistoricalOpenings = false
} = {}) {
  const startedAt = Date.now();
  const report = validateCorpusDataset(dataset);
  const eraDistribution = {};
  let completeCount = 0;
  let excerptCount = 0;

  for (const p of report.validPoems) {
    eraDistribution[p.literaryPeriod] = (eraDistribution[p.literaryPeriod] || 0) + 1;
    if (p.completenessStatus === "complete") completeCount += 1;
    else excerptCount += 1;
  }

  const summary = {
    dryRun,
    totalInputPoems: dataset.poems.length,
    validPoems: report.validPoems.length,
    completePoemsInInput: completeCount,
    excerptPoemsInInput: excerptCount,
    eraDistribution,
    invalidRecordsCount: report.invalidRecords.length,
    invalidRecordsSample: report.invalidRecords.slice(0, 10),
    duplicatesInFileCount: report.duplicates.length,
    poetsTouched: 0,
    poemsInserted: 0,
    poemsSkippedExisting: 0,
    acceptedPoems: 0,
    pendingReviewPoems: 0,
    excludedPoems: 0,
    acceptanceReasons: {},
    versesInserted: 0,
    durationMs: 0
  };

  if (dryRun) {
    summary.poetsTouched = new Set(report.validPoems.map(p => p.poet)).size;
    summary.durationMs = Date.now() - startedAt;
    return summary;
  }

  const poetIds = new Map();
  let sourceInfo = null;
  let meterMap = null;
  let existingPoetTitleSet = null;
  const existingOpenings = new Set();
  const openingKey = verse => {
    const text = openingVerse(verse);
    return foldHistoricalOpenings ? historicalOpening(text) : text;
  };

  const totalBatches = Math.ceil(report.validPoems.length / batchSize);

  for (let b = 0; b < totalBatches; b++) {
    const batch = report.validPoems.slice(b * batchSize, (b + 1) * batchSize);

    await withTransaction(async db => {
      if (b === 0) {
        if (!skipAdminCheck) await assertAdminTarget(db);
        if (screenOnImport) await db.query("SELECT pg_advisory_xact_lock(185041, 211)");
        sourceInfo = await ensureSourceRecord(db, report.source);

        const { rows: meterRows } = await db.query("SELECT id, arabic_name FROM meters");
        meterMap = new Map(meterRows.map(m => [m.arabic_name, m.id]));

        const { rows: existingPairs } = await db.query(
          "SELECT poet_id, normalized_title FROM poems WHERE poet_id IS NOT NULL AND normalized_title IS NOT NULL"
        );
        existingPoetTitleSet = new Set(existingPairs.map(r => `${r.poet_id}::${r.normalized_title}`));
        if (screenOnImport) {
          const firstVerses = report.validPoems.filter(poem => poem.verses.length >= 2)
            .map(poem => openingKey(poem.verses[0]));
          const firstKeys = [...new Set(firstVerses)];
          const { rows: openings } = foldHistoricalOpenings
            ? await db.query(`
              SELECT first.normalized_text AS first, second.normalized_text AS second
              FROM verses first JOIN verses second
                ON second.poem_id = first.poem_id AND second.verse_order = 2
              WHERE first.verse_order = 1 AND btrim(regexp_replace(translate(
                regexp_replace(first.normalized_text, $2, ' ', 'g'), $3, ''), '[[:space:]]+', ' ', 'g')) = ANY($1::text[])
            `, [firstKeys, "\\m(?:ms[0-9]+|PageV[0-9]+P[0-9]+)\\M", OPENING_PUNCTUATION])
            : await db.query(`
            SELECT first.normalized_text AS first, second.normalized_text AS second
            FROM verses first JOIN verses second
              ON second.poem_id = first.poem_id AND second.verse_order = 2
            WHERE first.verse_order = 1 AND first.normalized_text = ANY($1::text[])
          `, [firstKeys]);
          for (const { first, second } of openings) {
            existingOpenings.add(JSON.stringify(foldHistoricalOpenings
              ? [historicalOpening(first), historicalOpening(second)] : [first, second]));
          }
        }
      }

      for (const poem of batch) {
        const rightsHold = report.source.slug === "fannorflop-emnlp-2025" ||
          poem.corpusSlug.startsWith("fannorflop-");
        const eligibilityCandidate = {
          acceptanceStatus: rightsHold ? "pending_review" : "accepted",
          visibility: rightsHold ? "private" : "public",
          publicationStatus: rightsHold ? "pending_review" : "published",
          moderationApproved: !rightsHold,
          provenanceStatus: poem.provenanceStatus || "dataset_import",
          needsVerification: rightsHold,
          copyrightStatus: rightsHold ? "unknown" : poem.copyrightStatus || "public_domain",
          sourceId: sourceInfo.id,
          sourceUrl: poem.sourceUrl,
          attributionEvidence: sourceInfo.attribution,
          provenanceEvidence: sourceInfo.notes,
          licenseEvidence: poem.reusePermission || sourceInfo.license
        };

        if (!rightsHold && !isPublicationEligible(eligibilityCandidate)) {
          const failures = getPublicationEligibilityFailures(eligibilityCandidate);
          throw new Error(`Poem ${poem.corpusSlug} failed publication eligibility: ${failures.join(", ")}`);
        }
        const decision = screenOnImport && !rightsHold
          ? classifyPoemForAcceptance({ ...poem, ...eligibilityCandidate }, poem.verses)
          : null;
        const decisionStatus = decision?.acceptanceStatus || eligibilityCandidate.acceptanceStatus;
        const pending = decisionStatus !== "accepted";

        if (!poetIds.has(poem.poet)) {
          const poetId = await upsertPoet(db, {
            name: poem.poet,
            transliteration: poem.poetTransliteration,
            periodSlug: poem.literaryPeriod
          });
          poetIds.set(poem.poet, poetId);
        }
        const poetId = poetIds.get(poem.poet);
        const normTitle = normalizeText(poem.title);
        const pairKey = `${poetId}::${normTitle}`;

        const opening = screenOnImport && poem.verses.length >= 2
          ? JSON.stringify(poem.verses.slice(0, 2).map(openingKey)) : null;
        if (existingPoetTitleSet.has(pairKey) || (opening && existingOpenings.has(opening))) {
          summary.poemsSkippedExisting += 1;
          continue;
        }

        const completeness = ["complete", "excerpt", "unknown"].includes(poem.completenessStatus)
          ? poem.completenessStatus
          : "excerpt";
        const hasStanza = poem.verses.some(v => v.unitType === "stanza");
        const poemForm = hasStanza ? "stanza" : "bayt";

        const { rows: insertedPoemRows } = await db.query(
          `INSERT INTO poems (
             corpus_slug, title, normalized_title, poet_id, literary_period_id,
             poem_form, language_variant, provenance_status, visibility, publication_status,
             copyright_status, battle_eligible, battle_categories, ranked_battle_eligible,
             is_standalone_eligible, moderation_approved, source_id, source_url,
             needs_verification, completeness_status, source_edition, reuse_permission,
             notes, acceptance_status, acceptance_reason_codes, acceptance_evidence,
             authenticity_status, literary_significance_status, text_integrity_status,
             content_suitability_status, boundary_status, published_at
           )
           VALUES (
             $1, $2, $3, $4, (SELECT id FROM literary_periods WHERE slug = $5),
             $6, 'classical', $7, $15, $16,
             $8, false, '{}', false,
             false, $17, $9, $10,
             $18, $11, $12, $13,
             $14, $19, $20, $21, $22, $23, $24, $25, $26,
             CASE WHEN $18 THEN NULL ELSE now() END
           )
           ON CONFLICT (corpus_slug) DO NOTHING
           RETURNING id`,
          [
            poem.corpusSlug,
            poem.title.trim(),
            normTitle,
            poetId,
            poem.literaryPeriod,
            poemForm,
            poem.provenanceStatus || "dataset_import",
            eligibilityCandidate.copyrightStatus,
            sourceInfo.id,
            poem.sourceUrl,
            completeness,
            poem.sourceEdition || "Digital poetry edition",
            rightsHold ? null : poem.reusePermission,
            rightsHold ? sourceInfo.notes : [
              poem.attributionNotes || `${poem.sourceName || "Open Corpus"} — ${poem.reusePermission}`,
              `Reuse classification: ${poem.reuseClass || sourceInfo.reuseClass}.`
            ].join(" "),
            pending ? "private" : "public",
            pending ? "pending_review" : "published",
            !pending,
            pending,
            decisionStatus,
            decision?.reasonCodes || (rightsHold ? ["rights_pending_review"] : ["automated_import_pass"]),
            decision?.evidence || (rightsHold ? sourceInfo.notes : "Passed deterministic importer validation; literary significance remains subject to contextual review."),
            decision?.authenticityStatus || (rightsHold ? "pending_review" : "accepted"),
            "pending_review",
            decision?.technicalStatus || (rightsHold ? "pending_review" : "accepted"),
            decision?.contentStatus || (rightsHold ? "pending_review" : "accepted"),
            decision?.boundaryStatus || (rightsHold ? "pending_review" : "accepted")
          ]
        );

        if (insertedPoemRows.length === 0) {
          summary.poemsSkippedExisting += 1;
          existingPoetTitleSet.add(pairKey);
          continue;
        }

        const poemId = insertedPoemRows[0].id;
        existingPoetTitleSet.add(pairKey);
        if (opening) existingOpenings.add(opening);
        summary.poemsInserted += 1;
        if (decisionStatus === "accepted") summary.acceptedPoems += 1;
        if (decisionStatus === "pending_review") summary.pendingReviewPoems += 1;
        if (decisionStatus === "excluded") summary.excludedPoems += 1;
        for (const reason of decision?.reasonCodes || []) {
          summary.acceptanceReasons[reason] = (summary.acceptanceReasons[reason] || 0) + 1;
        }

        const meterId = poem.bahr ? (meterMap.get(poem.bahr) || null) : null;
        const bahrStatus = meterId ? "probable" : "unknown";

        // Bulk insert verses for this poem in a single multi-row statement
        const orders = [];
        const unitTypes = [];
        const sadrs = [];
        const ajuzs = [];
        const texts = [];
        const normTexts = [];

        for (let i = 0; i < poem.verses.length; i++) {
          const v = poem.verses[i];
          const order = v.verseOrder ?? (i + 1);
          const unit = v.unitType || "bayt";
          const sadr = unit === "bayt" ? String(v.sadr).trim() : null;
          const ajuz = unit === "bayt" ? String(v.ajuz).trim() : null;
          const fullText = unit === "bayt" ? `${sadr}\n${ajuz}` : String(v.text).trim();

          orders.push(order);
          unitTypes.push(unit);
          sadrs.push(sadr);
          ajuzs.push(ajuz);
          texts.push(fullText);
          normTexts.push(normalizeText(fullText));
        }

        const { rowCount } = await db.query(
          `INSERT INTO verses (
             poem_id, verse_order, unit_type, sadr, ajuz, text, normalized_text,
             bahr_id, verification_status, rhyme_status, is_standalone_eligible
           )
           SELECT $1, u.ord, u.utype, u.sadr, u.ajuz, u.txt, u.ntxt, $2, $3, 'unknown', false
           FROM UNNEST($4::int[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[])
             AS u(ord, utype, sadr, ajuz, txt, ntxt)
           ON CONFLICT (poem_id, verse_order) DO NOTHING`,
          [poemId, meterId, bahrStatus, orders, unitTypes, sadrs, ajuzs, texts, normTexts]
        );
        summary.versesInserted += rowCount;
      }
    });

    if (typeof onProgress === "function") {
      onProgress({
        batch: b + 1,
        totalBatches,
        poemsInserted: summary.poemsInserted,
        versesInserted: summary.versesInserted
      });
    }
  }

  summary.poetsTouched = poetIds.size;
  summary.durationMs = Date.now() - startedAt;
  return summary;
}

function openingVerse(verse) {
  return normalizeText((verse.unitType || "bayt") === "bayt" ? `${verse.sadr}\n${verse.ajuz}` : verse.text);
}

async function importCorpusFile(filePath = DEFAULT_CORPUS_PATH, { format = "standard", ...options } = {}) {
  const resolved = path.resolve(filePath);
  const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
  let dataset = raw;
  let adapterRejected = [];

  if (format === "fannorflop") {
    const adapted = adaptFannOrFlopDataset(raw);
    dataset = { source: adapted.source, poems: adapted.poems };
    adapterRejected = adapted.adapterRejected;
  }

  const summary = await importCorpusDataset(dataset, {
    ...options,
    onProgress: p => console.log(`[batch ${p.batch}/${p.totalBatches}] poems: ${p.poemsInserted}, verses: ${p.versesInserted}`)
  });
  summary.adapterRejectedCount = adapterRejected.length;
  return summary;
}

module.exports = {
  adaptFannOrFlopDataset,
  validatePoemRecord,
  validateCorpusDataset,
  importCorpusDataset,
  importCorpusFile
};

if (require.main === module) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const fileIdx = args.indexOf("--file");
  const formatIdx = args.indexOf("--format");
  const filePath = fileIdx !== -1 && args[fileIdx + 1] ? args[fileIdx + 1] : DEFAULT_CORPUS_PATH;
  const format = formatIdx !== -1 && args[formatIdx + 1] ? args[formatIdx + 1] : "standard";

  importCorpusFile(filePath, { dryRun, format })
    .then(summary => {
      console.log("Corpus import summary:", JSON.stringify(summary, null, 2));
      if (summary.invalidRecordsCount > 0) {
        process.exitCode = 1;
      }
    })
    .catch(err => {
      console.error("Corpus import failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => (dryRun ? undefined : closePool()));
}

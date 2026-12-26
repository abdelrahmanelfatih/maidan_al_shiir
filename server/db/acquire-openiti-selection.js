require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const { parseNumberedOpenitiDiwan, parseLaqitPreface } = require("./extract-historical-poems");
const { importCorpusDataset, validateCorpusDataset } = require("./import-corpus");
const { getPool, closePool, withTransaction } = require("./pool");
const { assertAdminTarget } = require("./config");

const RELEASE = "2025-1-9";
const PARSER_REVISION = 3;
const ROOT = path.join(__dirname, "../data/corpus");
const RAW = path.join(ROOT, "raw/openiti/batch");
const MANIFEST = path.join(ROOT, "openiti-acquisition-manifest.json");
const MAARRI = "0449AbuCalaMacarri.Diwan.JK007580-ara1";
const IBN_CUNAYN = "0630IbnCunayn.Diwan.JK007597-ara1";
const GHAZZI_CHRONICLE = "1167IbnCabdRahmanGhazzi.DiwanIslam.JK010378-ara1";
const BUSTI_QASIDA = "0400IbnMuhammadBusti.QasidatCunwanHukm.JK000037-ara1";
const ABU_NUWAS = "0198AbuNuwasShacir.Diwan.JK007604-ara1";
const LAQIT = "0001LaqitIbnYacmur.Diwan.JK007528-ara1";
const LAQIT_WITNESS = "0001LaqitIbnYacmur.Diwan.ShamAY0037835-ara1";
const LEGACY = {
  "0198AbuNuwasShacir.Diwan.JK007604-ara1": ["openiti-abu-nuwas-jk007604", 202, 539, 0],
  "0354Mutanabbi.Diwan.JK007610-ara1": ["openiti-mutanabbi-jk007610", 26, 71, 1],
  "0117DhuRumma.Diwan.JK007551-ara1": [null, 19, 80],
  "0211AbuCatahiya.Diwan.JK007579-ara1": [null, 41, 93],
  "0296IbnMuctazz.Diwan.JK007592-ara1": [null, 217, 475],
  "0362SariRaffa.Diwan.JK007606-ara1": [null, 80, 323],
  "0428MihyarDaylami.Diwan.JK007630-ara1": [null, 22, 325],
  "0507AbiwardiShacir.Diwan.JK007598-ara1": [null, 128, 235],
  "0768IbnNubataShacir.Diwan.JK007636-ara1": [null, 572, 856]
};

const slugFor = uri => "openiti-" + uri.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function metadataRows() {
  const [header, ...lines] = fs.readFileSync(path.join(ROOT, "raw/openiti-metadata-" + RELEASE + ".tsv"), "utf8")
    .trimEnd().split(/\r?\n/);
  const columns = header.split("\t");
  return lines.map(line => {
    const fields = line.split("\t");
    return Object.fromEntries(columns.map((name, index) => [name, fields[index] || ""]));
  });
}

function periodFor(year, tags) {
  if (year === 1) return "pre_islamic";
  if (year <= 40) return "islamic";
  if (year <= 132) return "umayyad";
  if (tags.includes("_SHICR_ANDALUSI")) return "andalusian";
  if (year <= 750) return "abbasid";
  if (year <= 920) return "mamluk";
  return "ottoman";
}

function isHistoricalJk(row) {
  return /\.JK\d+-ara\d+$/.test(row.version_uri) && /^\d{4}$/.test(row.date) &&
    Number(row.date) < 1300;
}

function isCleanArabic(row) {
  return row.language === "ara" && row.uncorrected_OCR === "False" && row.tags.includes("CLEANED_VERSION");
}

function selectionStatus(row) {
  if (row.status !== "pri") return "alternate_version";
  if (!isCleanArabic(row)) return "language_or_transcription_hold";
  if (!/\.Diwan[^.]*\./i.test(row.version_uri) && row.version_uri !== BUSTI_QASIDA) {
    return "anthology_or_mixed_genre_review";
  }
  if (row.version_uri !== BUSTI_QASIDA && !row.tags.split(" :: ").includes("JK@دواوين الشعر العربي")) {
    return "genre_review";
  }
  if (!isHistoricalJk(row) || row.ed_info.trim() || row.parts.trim()) return "edition_rights_review";
  return "remaining";
}

function saveManifest(manifest) {
  const temp = MANIFEST + "." + process.pid + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(manifest, null, 2) + "\n");
  fs.renameSync(temp, MANIFEST);
}

async function sourceCounts(db, versionUri, slug) {
  const { rows: [counts] } = await db.query(
    "SELECT count(*)::int AS stored, " +
    "count(*) FILTER (WHERE p.visibility = 'public' AND p.publication_status = 'published' AND p.acceptance_status = 'accepted')::int AS accepted, " +
    "count(*) FILTER (WHERE p.publication_status = 'pending_review' AND p.acceptance_status = 'pending_review')::int AS \"pendingReview\", " +
    "count(*) FILTER (WHERE p.acceptance_status = 'excluded')::int AS excluded, " +
    "count(*) FILTER (WHERE 'source_boundary_revalidation_failed' = ANY(p.acceptance_reason_codes))::int AS \"boundaryWithdrawn\" " +
    "FROM poems p LEFT JOIN sources s ON s.id = p.source_id " +
    "WHERE s.slug = $1 OR p.source_edition = $2 OR p.corpus_slug LIKE $3",
    [slug, "OpenITI version " + versionUri + "; metadata release " + RELEASE, slug + "-%"]);
  return counts;
}

async function restrictSupersededExtractions(sourceSlug, dataset) {
  await withTransaction(async db => {
    await assertAdminTarget(db);
    await db.query(`
      UPDATE poems p SET visibility = 'private', publication_status = 'pending_review',
        moderation_approved = false, needs_verification = true, acceptance_status = 'excluded',
        boundary_status = 'excluded',
        acceptance_reason_codes = array_append(p.acceptance_reason_codes, 'source_boundary_revalidation_failed'),
        updated_at = now()
      FROM sources s WHERE p.source_id = s.id AND s.slug = $1
        AND p.corpus_slug LIKE $2 AND NOT (p.corpus_slug = ANY($3::text[]))
        AND NOT ('source_boundary_revalidation_failed' = ANY(p.acceptance_reason_codes))
    `, [sourceSlug, sourceSlug + "-line-%", dataset.poems.map(poem => poem.corpusSlug)]);
  });
}

async function fetchVersion(row, entry) {
  const file = path.join(RAW, row.version_uri);
  const urlFile = file + ".url";
  const localPath = row.local_path;
  if (!/^data\/[A-Za-z0-9./_-]+$/.test(localPath) || localPath.split("/").includes("..")) {
    throw new Error("Unexpected metadata path");
  }
  const repo = String(Math.ceil(Number(row.date) / 25) * 25).padStart(4, "0") + "AH";
  const urlPath = repo + "/master/" + localPath;
  const githubUrl = owner => "https://github.com/" + urlPath.replace("/master/", "/blob/master/").replace(/^/, owner + "/");
  if (fs.existsSync(file)) {
    return { file, url: entry.sourceUrl || (fs.existsSync(urlFile)
      ? fs.readFileSync(urlFile, "utf8").trim() : githubUrl("OpenITI")), repo };
  }
  for (const owner of ["OpenITI", "OpenArabic"]) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch("https://raw.githubusercontent.com/" + owner + "/" + urlPath,
        { signal: AbortSignal.timeout(20000) });
      if (response.status === 404 || response.status === 410) break;
      if (!response.ok) {
        if (attempt === 0 && response.status >= 500) continue;
        throw new Error("Source server returned HTTP " + response.status);
      }
      const contents = await response.text();
      if (!contents.replace(/^\uFEFF/, "").startsWith("######OpenITI#") ||
          !contents.includes("#META#Header#End#")) throw new Error("Not an OpenITI text");
      const url = githubUrl(owner);
      fs.writeFileSync(file + ".partial", contents, "utf8");
      fs.writeFileSync(urlFile, url + "\n", "utf8");
      fs.renameSync(file + ".partial", file);
      return { file, url, repo };
    }
  }
  return null;
}

function prepare(row, source) {
  const text = fs.readFileSync(source.file, "utf8");
  const legacyJkId = row.version_uri === ABU_NUWAS ? "JK_007604" : null;
  const marker = text.startsWith("#####ARABICA#SUBJECT#") && legacyJkId
    ? "#####FILENAME#" + legacyJkId : "#META#Header#End#";
  const header = text.slice(0, text.indexOf(marker));
  const editionFields = header.split(/\r?\n/).filter(line => /^#(?:META|NewRec)#\s+04\d\.Ed/.test(line));
  if (editionFields.some(line => {
    const value = line.split("::").slice(1).join("::").trim();
    return value && !/^(?:NODATA|NOTGIVEN|-|NONE)$/i.test(value);
  })) return { status: "edition_rights_review" };

  const sourceSlug = slugFor(row.version_uri);
  const attribution = "OpenITI / " + source.repo + "; version " + row.version_uri + "; release " + RELEASE;
  const license = "CC BY-NC-SA 4.0";
  const name = "OpenITI — " + (row.title_ar || row.title_lat || row.version_uri);
  const poet = row.author_ar.split("::")[0].trim();
  if (!/\p{Script=Arabic}/u.test(poet)) return { status: "attribution_review" };
  const witness = row.version_uri === LAQIT && path.join(RAW, LAQIT_WITNESS);
  if (witness && !fs.existsSync(witness)) return { status: "boundary_review" };
  const corroboration = witness ? " Published only the four-verse preface, corroborated by OpenITI " + LAQIT_WITNESS +
    " and the Umm Al-Qura University catalogue (https://uqu.edu.sa/en/App/Poetry/Divans/35). The longer ode remains unresolved." : "";
  const notes = "Noncommercial educational use only; CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/). Separated source-marked hemistichs and removed editorial page/section markers; no reconstructed text. Preserve attribution and share alike." + corroboration;
  const options = {
    poet, poetTransliteration: row.author_lat_shuhra || row.author_lat || null,
    legacyJkId,
    unnumbered: row.version_uri === IBN_CUNAYN,
    requireCollectionHeadings: row.version_uri !== BUSTI_QASIDA,
    literaryPeriod: periodFor(Number(row.date), row.tags), stableSourceLines: true,
    slugPrefix: sourceSlug + "-line", sourceName: name, sourceUrl: source.url,
    sourceEdition: "OpenITI version " + row.version_uri + "; metadata release " + RELEASE,
    reusePermission: license, reuseClass: "noncommercial_only", attributionNotes: attribution + ". " + notes
  };
  const extracted = witness ? parseLaqitPreface(text, fs.readFileSync(witness, "utf8"), options)
    : parseNumberedOpenitiDiwan(text, options);
  const rejectionCounts = {};
  for (const { reason } of extracted.rejected) rejectionCounts[reason] = (rejectionCounts[reason] || 0) + 1;
  const dataset = {
    source: { slug: sourceSlug, name, url: source.url, license, attribution, reuseClass: "noncommercial_only", notes },
    poems: extracted.poems
  };
  const validation = validateCorpusDataset(dataset);
  return {
    dataset,
    extracted: extracted.poems.length, boundaryFailures: extracted.rejected.length,
    extractionRejections: { ...rejectionCounts, tooShort: extracted.tooShort },
    duplicatesInFile: validation.duplicates.length, invalidRecords: validation.invalidRecords.length
  };
}

async function recoverLegacyCollections(manifest, rows, db, importRecords) {
  const results = {};
  for (const row of rows.filter(candidate => LEGACY[candidate.version_uri])) {
    const uri = row.version_uri;
    const entry = manifest.collections[uri];
    if (entry.recovery?.parserRevision === PARSER_REVISION && entry.recovery.status === "processed") continue;
    const file = [
      path.join(RAW, uri),
      path.join(ROOT, "raw/openiti", row.book, path.basename(row.local_path))
    ].find(candidate => fs.existsSync(candidate));
    const { rows: [original] } = await db.query(`
      SELECT s.slug, s.source_name, s.source_url, s.license_information, s.attribution_information,
        s.notes, min(po.name) AS poet, count(DISTINCT p.poet_id)::int AS authors
      FROM sources s LEFT JOIN poems p ON p.source_id = s.id LEFT JOIN poets po ON po.id = p.poet_id
      WHERE s.slug = $1 GROUP BY s.id
    `, [entry.sourceSlug]);
    if (!file || !original || original.authors > 1 || original.license_information !== "CC BY-NC-SA 4.0" ||
        !original.source_url || !original.attribution_information) {
      results[uri] = { status: "cache_or_provenance_hold" };
      continue;
    }
    const repo = String(Math.ceil(Number(row.date) / 25) * 25).padStart(4, "0") + "AH";
    const { dataset, status, ...stats } = prepare({ ...row, author_ar: original.poet || row.author_ar },
      { file, repo, url: entry.sourceUrl || original.source_url });
    if (status || !dataset?.poems.length) {
      results[uri] = { status: status || "boundary_review", ...stats };
      continue;
    }

    const result = { parserRevision: PARSER_REVISION, status: "prepared", ...stats };
    if (importRecords) {
      Object.assign(dataset.source, {
        slug: original.slug, name: original.source_name, url: original.source_url,
        license: original.license_information, attribution: original.attribution_information, notes: original.notes
      });
      await importCorpusDataset(dataset, { batchSize: dataset.poems.length, screenOnImport: true,
        foldHistoricalOpenings: true });
      // Derive the outcome from stable source-line IDs on resume. Do not
      // count the pre-existing sequential IDs as new records or rewrite them.
      const { rows: [counts] } = await db.query(`
        SELECT count(*)::int AS stored,
          count(*) FILTER (WHERE visibility = 'public' AND publication_status = 'published'
            AND acceptance_status = 'accepted')::int AS accepted,
          count(*) FILTER (WHERE acceptance_status = 'pending_review')::int AS "pendingReview",
          count(*) FILTER (WHERE acceptance_status = 'excluded')::int AS excluded
        FROM poems WHERE corpus_slug = ANY($1::text[])
      `, [dataset.poems.map(poem => poem.corpusSlug)]);
      Object.assign(result, counts, { status: "processed", processedAt: new Date().toISOString(),
        duplicates: stats.extracted - stats.invalidRecords - counts.stored });
      entry.recovery = result;
      saveManifest(manifest);
    }
    results[uri] = result;
    console.log(uri + ": legacy recovery " + result.status + " (" + result.extracted + " strict candidates)");
  }
  return results;
}

async function acquire({ importRecords = false, retryUnavailable = false, refreshCounts = false, recoverLegacy = false } = {}) {
  fs.mkdirSync(RAW, { recursive: true });
  const manifest = fs.existsSync(MANIFEST)
    ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : { release: RELEASE, collections: {} };
  if (manifest.release !== RELEASE) throw new Error("Manifest release mismatch");
  const db = importRecords || refreshCounts || recoverLegacy ? getPool() : null;
  if (importRecords) await assertAdminTarget(db);

  const index = metadataRows();
  const additionalWorks = new Set(index.filter(row => row.status === "pri" && isCleanArabic(row)
    && isHistoricalJk(row) && /(?:^| :: )(?:GAL@poetry|JK@دواوين الشعر العربي)(?: :: |$)/.test(row.tags))
    .map(row => row.book));
  const rows = index.filter(row => /\.Diwan[^.]*\./i.test(row.version_uri) || additionalWorks.has(row.book));
  const processedWorks = new Set(rows.filter(row => LEGACY[row.version_uri]).map(row => row.book));
  for (const row of rows) {
    const uri = row.version_uri;
    const entry = manifest.collections[uri] ||= {
      work: row.book, path: row.local_path, edition: row.ed_info || null, status: selectionStatus(row)
    };
    const legacy = LEGACY[uri];
    if (uri === GHAZZI_CHRONICLE) entry.status = "not_a_poetry_collection";
    if (legacy?.[0]) entry.sourceSlug = legacy[0];
    if (legacy && entry.status !== "processed") {
      const [sourceSlug, extracted, boundaryFailures, duplicates] = legacy;
      Object.assign(entry, { status: "processed", legacy: true, sourceSlug: sourceSlug || slugFor(uri),
        extracted, boundaryFailures, duplicates: duplicates ?? null });
      const cachedDataset = path.join(RAW, slugFor(uri) + ".json");
      if (fs.existsSync(cachedDataset)) {
        const { extraction } = JSON.parse(fs.readFileSync(cachedDataset, "utf8"));
        entry.extractionRejections = { tooShort: extraction.parsedPoems - extracted };
      }
    }
    if (!legacy && uri !== MAARRI && processedWorks.has(row.book) && entry.status === "remaining") {
      entry.status = "alternate_of_processed_work";
    }
  }
  saveManifest(manifest);
  if (recoverLegacy) return recoverLegacyCollections(manifest, rows, db, importRecords);

  let fetchFailures = 0;
  for (const row of rows) {
    const uri = row.version_uri;
    const entry = manifest.collections[uri];
    const parserRevision = [IBN_CUNAYN, LAQIT].includes(uri) ? PARSER_REVISION + 1 : PARSER_REVISION;
    const revalidate = entry.status === "processed" && !entry.legacy &&
      (entry.parserRevision || 1) < parserRevision;
    if (entry.status === "processed" && !revalidate) {
      if (db) {
        Object.assign(entry, await sourceCounts(db, uri, entry.sourceSlug || slugFor(uri)));
        if (entry.legacy && entry.duplicates === null) entry.duplicates = Math.max(0, entry.extracted - entry.stored);
      }
      continue;
    }
    if (!["remaining", "prepared", "retry"].includes(entry.status) &&
        !revalidate &&
        !(entry.status === "boundary_review" && (entry.parserRevision || 1) < parserRevision) &&
        !(retryUnavailable && entry.status === "unavailable")) continue;

    let source;
    try {
      source = await fetchVersion(row, entry);
      fetchFailures = 0;
    } catch (error) {
      entry.status = "retry";
      entry.lastError = error.cause?.code || error.message;
      saveManifest(manifest);
      console.error(uri + ": " + entry.lastError);
      if (++fetchFailures >= 5) throw new Error("Five consecutive source requests failed; remaining work is resumable");
      continue;
    }
    if (!source) {
      entry.status = "unavailable";
      saveManifest(manifest);
      continue;
    }

    entry.sourceUrl = source.url;
    const datasetPath = path.join(RAW, slugFor(uri) + ".screened-v" + parserRevision + ".json");
    const prepared = entry.status === "prepared" && fs.existsSync(datasetPath)
      ? JSON.parse(fs.readFileSync(datasetPath, "utf8")) : prepare(row, source);
    const { dataset, status, ...stats } = prepared;
    if (revalidate && !importRecords) continue;
    if (revalidate) {
      if (!dataset) throw new Error("Cannot revalidate the previously imported source " + uri);
      await restrictSupersededExtractions(slugFor(uri), dataset);
    }
    Object.assign(entry, stats);
    entry.parserRevision = parserRevision;
    entry.status = status || (dataset.poems.length ? "prepared" : "boundary_review");
    if (entry.status === "prepared" && !importRecords && !fs.existsSync(datasetPath)) {
      fs.writeFileSync(datasetPath + ".partial", JSON.stringify(prepared) + "\n", "utf8");
      fs.renameSync(datasetPath + ".partial", datasetPath);
    }
    if (dataset && dataset.poems.length && importRecords) {
      // One transaction per collection: no partially public collection on failure.
      const summary = await importCorpusDataset(dataset, { batchSize: dataset.poems.length, screenOnImport: true });
      Object.assign(entry, await sourceCounts(db, uri, dataset.source.slug));
      entry.duplicates = entry.extracted - entry.invalidRecords - (entry.stored - entry.boundaryWithdrawn);
      if (summary.poemsInserted) {
        entry.acceptanceRejections ||= {};
        for (const [reason, count] of Object.entries(summary.acceptanceReasons)) {
          if (reason !== "automated_policy_pass") {
            entry.acceptanceRejections[reason] = (entry.acceptanceRejections[reason] || 0) + count;
          }
        }
      }
      entry.status = "processed";
    }
    entry.processedAt = new Date().toISOString();
    entry.lastError = null;
    saveManifest(manifest);
    console.log(uri + ": " + entry.status + (entry.extracted === undefined ? "" : " (" + entry.extracted + " extracted)"));
  }

  saveManifest(manifest);
  const statuses = {};
  for (const { status } of Object.values(manifest.collections)) statuses[status] = (statuses[status] || 0) + 1;
  return { versions: rows.length, works: new Set(rows.map(row => row.book)).size, statuses };
}

if (require.main === module) {
  acquire({ importRecords: process.argv.includes("--import"), retryUnavailable: process.argv.includes("--retry-unavailable"),
    refreshCounts: process.argv.includes("--refresh-counts"), recoverLegacy: process.argv.includes("--recover-legacy") })
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { acquire, metadataRows };


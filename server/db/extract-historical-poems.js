const fs = require("fs");
const path = require("path");

function cleanArabic(value) {
  return String(value || "")
    .replace(/\uFEFF/g, "")
    .replace(/[\u200e\u200f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function looksCorrupt(value) {
  return !value || /(?:\.\s*){3}|…|\?|[�]/.test(value);
}

function parseOpenitiBayt(line) {
  const content = line
    .replace(/^#\s*%\s*/, "")
    .replace(/~~PageV\d+P\d+/g, " ")
    .replace(/~~/g, " ")
    .trim();
  const parts = content.split("%").map(cleanArabic).filter(Boolean);
  if (parts.length < 2) return null;
  const maybeOrder = parts[parts.length - 1];
  const order = /^\d+$/.test(maybeOrder) ? Number(maybeOrder) : null;
  const verseParts = order ? parts.slice(0, -1) : parts;
  if (verseParts.length !== 2) return null;
  const [sadr, ajuz] = verseParts;
  if (looksCorrupt(sadr) || looksCorrupt(ajuz)) return null;
  return { order, sadr, ajuz };
}

function parseOpenitiDiwan(text, options = {}) {
  const lines = String(text).split(/\r?\n/);
  const poems = [];
  const rejected = [];
  let current = null;
  let sourceLine = 0;

  const startPoem = meter => {
    if (current) {
      if (current.verses.length && !current.invalid) poems.push(current);
      else rejected.push({ reason: current.invalidReason || "empty_or_ambiguous", sourceLine: current.sourceLine });
    }
    current = { meter: cleanArabic(meter), verses: [], invalid: false, sourceLine };
  };

  for (const rawLine of lines) {
    sourceLine += 1;
    const line = rawLine.replace(/\uFEFF/g, "");
    const marker = line.indexOf("البحر :");
    if (marker !== -1) {
      const before = line.slice(0, marker).trim();
      if (before.startsWith("# %")) {
        const verse = parseOpenitiBayt(before);
        if (current && verse) current.verses.push(verse);
        else if (current && before) {
          current.invalid = true;
          current.invalidReason = "ambiguous_line_before_meter_marker";
        }
      }
      const after = line.slice(marker + "البحر :".length).replace(/\s+\d+\s*$/, "");
      startPoem(after);
      continue;
    }
    if (!current || !line.trim()) continue;
    if (/^#\s*%/.test(line)) {
      const verse = parseOpenitiBayt(line);
      if (!verse) {
        current.invalid = true;
        current.invalidReason = "ambiguous_or_corrupt_hemistich";
      } else {
        current.verses.push(verse);
      }
    }
  }
  if (current) {
    if (current.verses.length && !current.invalid) poems.push(current);
    else rejected.push({ reason: current.invalidReason || "empty_or_ambiguous", sourceLine: current.sourceLine });
  }

  return formatPoems(poems, rejected, options);
}

const METER = /^(?:#|~~)\s*البحر\s*:\s*(.+)$/;
const PAGE_MARKER = /\bPageV\d+P\d+\b/g;
const SECTION_MARKER = /\bms\d+\b/g;

// JK layouts: leading bayt numbers with %~%, legacy trailing numbers
// (the meter heading itself is numbered 1), and edition-specific unnumbered
// %~% verses. Never infer the unnumbered layout from a malformed numbered text.
function parseNumberedOpenitiDiwan(text, options = {}) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  const legacyHeader = options.legacyJkId && lines[0] === "#####ARABICA#SUBJECT#";
  const headerMarker = legacyHeader ? "#####FILENAME#" + options.legacyJkId : "#META#Header#End#";
  const headerEnd = lines.findIndex(line => line.trim() === headerMarker);
  const poems = [];
  const rejected = [];
  let current;
  let orphanLine;
  let layout;
  let sections = 0;

  function finish() {
    if (!current) return;
    if (current.failure || !current.verses.length) {
      rejected.push({ reason: current.failure || "empty_meter_section", sourceLine: current.sourceLine });
    } else {
      poems.push(current);
    }
  }

  if ((!legacyHeader && !lines[0].startsWith("######OpenITI#")) || headerEnd === -1) {
    return formatPoems([], [{ reason: "unrecognized_openiti_header", sourceLine: 1 }], options);
  }

  for (let index = headerEnd + 1; index < lines.length; index += 1) {
    const sourceLine = index + 1;
    const raw = lines[index].trim();
    if (!raw) continue;
    let line = stripMarkers(raw);
    if (!line || /^(?:#|~~)$/.test(line)) continue;
    if (/البحر(?:\s*:\s*)?$/.test(line) && /^~~/.test(lines[index + 1] || "")) {
      line += " " + stripMarkers(lines[++index].trim().slice(2));
    }

    // In the trailing-number layout a page marker may interrupt either
    // the last verse's number or the transition to the next meter heading.
    let nextHeading = null;
    const embedded = /^(#\s*%.*?)\s+(البحر\s*:\s*.+)$/.exec(line);
    if (embedded) {
      line = embedded[1].trim();
      nextHeading = "# " + embedded[2];
    }
    const heading = METER.exec(line);
    if (heading) {
      if (!/\s1$/.test(heading[1]) && /^~~\s*1\s*$/.test(lines[index + 1] || "")) {
        heading[1] += " 1";
        index += 1;
      }
      finish();
      sections += 1;
      current = { sourceLine, verses: [], failure: null, meter: cleanArabic(heading[1].replace(/\s1$/, "")) };
      current.firstOrder = /(?:^|\s)1$/.test(heading[1]) ? 2 : 1;
      const headingLayout = current.firstOrder === 2 ? "trailing" : (options.unnumbered ? "unnumbered" : "leading");
      layout ||= headingLayout;
      if (headingLayout !== layout) current.failure = "unrecognized_meter_heading";
      continue;
    }

    if (!current) {
      orphanLine ||= sourceLine;
      continue;
    }

    if (layout === "trailing" && !nextHeading && /^#\s*%/.test(line)) {
      // mARkdown wraps a paragraph onto ~~ lines, including when a page
      // marker splits the last delimiter from its number.
      while (/^~~/.test((lines[index + 1] || "").trim())) {
        const continuation = stripMarkers(lines[index + 1]);
        const continuationText = continuation.slice(2).trim();
        if (/%\s*\d+\s*$/.test(line)) break;
        if (/^البحر(?:\s|$)/.test(continuationText)) break;
        line += " " + continuationText;
        index += 1;
      }
    }

    let verse;
    if (layout === "leading") {
      const match = /^#\s+(\d+)\s+([^%]+)%~%([^%]+)$/.exec(line);
      if (match) verse = { order: Number(match[1]), sadr: cleanArabic(match[2]), ajuz: cleanArabic(match[3]) };
    } else if (layout === "unnumbered") {
      const match = /^#\s+([^%]+)%~%([^%]+)$/.exec(line);
      if (match) verse = {
        order: current.verses.length + 1, sadr: cleanArabic(match[1]), ajuz: cleanArabic(match[2])
      };
    } else if (/^#\s*%/.test(line)) {
      verse = parseOpenitiBayt(line);
      // The legacy exporter sometimes uses the next poem heading in lieu
      // of the terminal verse ordinal. Require its intact closing delimiter,
      // a verified following heading and an already numbered run.
      const following = lines.slice(index + 1, index + 4).map(stripMarkers)
        .find(candidate => candidate && !/^(?:#|~~)$/.test(candidate)) || "";
      const terminalHeading = nextHeading || following;
      if (verse && verse.order === null && /%\s*$/.test(line) && current.verses.length &&
          METER.test(terminalHeading) && /\s1$/.test(terminalHeading)) {
        verse.order = current.firstOrder + current.verses.length;
      }
    }

    if (!verse || [verse.sadr, verse.ajuz].some(part =>
      looksCorrupt(part) || !/\p{Script=Arabic}/u.test(part) || /[A-Za-z0-9#~%]/.test(part))) {
      current.failure ||= "ambiguous_or_corrupt_hemistich";
    } else if (verse.order !== current.firstOrder + current.verses.length) {
      current.failure ||= "missing_or_unexpected_verse_number";
    } else {
      current.verses.push(verse);
    }

    if (nextHeading && layout === "trailing") {
      finish();
      sections += 1;
      current = { sourceLine, firstOrder: 2, verses: [],
        meter: cleanArabic(METER.exec(nextHeading)?.[1]?.replace(/\s1$/, "")),
        failure: /\s1$/.test(nextHeading) ? null : "unrecognized_meter_heading" };
    }
  }
  finish();
  if (orphanLine || !layout) rejected.push({ reason: "unbounded_source_text", sourceLine: orphanLine || headerEnd + 2 });
  if (options.requireCollectionHeadings && sections < 2 && poems.length) {
    rejected.push({ reason: "collection_has_only_one_boundary", sourceLine: poems[0].sourceLine });
    return formatPoems([], rejected, options);
  }
  return formatPoems(poems, rejected, options);
}

// The four-bayt verse preface of the warning letter is independently
// attested as a unit. Both cached witnesses must agree on every half.
// The remainder of the diwan is deliberately not handled by this adapter.
function parseLaqitPreface(primary, secondary, options = {}) {
  const lines = primary.split(/\r?\n/);
  const first = lines.findIndex(line => /^#\s*البحر\s*:\s*وافر تام 1\s*$/.test(line));
  const witness = secondary.split(/\r?\n/);
  const witnessFirst = witness.findIndex(line => /^البحر\s*:\s*وافر تام\s*\(/.test(line));
  const following = lines[first + 5] || "";
  const witnessBoundary = witness.slice(witnessFirst + 4).map(stripMarkers).find(Boolean);
  const rejected = reason => formatPoems([], [{ reason, sourceLine: first + 1 || 1 }], options);
  if (first < 0 || witnessFirst < 0 || !/^~~:\s*بسيط تام 1\s*$/.test(following) ||
      !/^#\s*البحر\s*:\s*بسيط تام\s*$/.test(witnessBoundary || "")) {
    return rejected("laqit_preface_boundaries_not_confirmed");
  }
  const verses = lines.slice(first + 1, first + 5).map((line, index) => {
    const bayt = parseOpenitiBayt(stripMarkers(line).replace(/\s+البحر$/, ""));
    const counterpart = stripMarkers(witness[witnessFirst + index])
      .replace(/^البحر\s*:\s*وافر تام\s*\(/, "").replace(/^#\s*/, "").split("%~%").map(cleanArabic);
    if (!bayt || counterpart.length !== 2 ||
        ![bayt.sadr, bayt.ajuz].every((half, side) => half === counterpart[side])) return null;
    return bayt;
  });
  if (verses.length !== 4 || verses.some(verse => !verse)) return rejected("laqit_preface_witness_disagreement");
  const extracted = formatPoems([{ sourceLine: first + 1, verses }], [
    { reason: "longer_ode_numbering_and_order_unresolved", sourceLine: first + 6 },
    { reason: "terminal_fragment_too_short_or_unbounded", sourceLine: lines.findIndex(line => /البحر\s*:\s*رجز/.test(line)) + 1 }
  ], options);
  for (const poem of extracted.poems) poem.completenessStatus = "excerpt";
  return extracted;
}

function stripMarkers(line) {
  return line.replace(PAGE_MARKER, " ").replace(SECTION_MARKER, " ").trim();
}

function formatPoems(poems, rejected, options) {
  const minimumVerses = options.minimumVerses || 2;
  const valid = poems.filter(p => p.verses.length >= minimumVerses);
  const output = valid.map((poem, index) => {
    const verses = poem.verses.map((v, verseIndex) => ({
      verseOrder: verseIndex + 1,
      unitType: "bayt",
      sadr: v.sadr,
      ajuz: v.ajuz
    }));
    return {
      corpusSlug: `${options.slugPrefix || "openiti"}-${String(options.stableSourceLines ? poem.sourceLine : index + 1).padStart(5, "0")}`,
      title: verses[0].sadr,
      poet: options.poet,
      poetTransliteration: options.poetTransliteration || null,
      literaryPeriod: options.literaryPeriod || "abbasid",
      bahr: null,
      ...(poem.meter ? { sourceMeter: { label: poem.meter, line: poem.sourceLine } } : {}),
      completenessStatus: "complete",
      sourceName: options.sourceName,
      sourceUrl: options.sourceUrl,
      sourceEdition: options.sourceEdition,
      reusePermission: options.reusePermission,
      reuseClass: options.reuseClass,
      attributionNotes: options.attributionNotes,
      provenanceStatus: "verified_historical",
      copyrightStatus: "licensed",
      verses
    };
  });
  return { poems: output, rejected, parsedPoems: poems.length, tooShort: poems.length - valid.length };
}

function extractOpenitiFile(inputPath, outputPath, options) {
  const text = fs.readFileSync(inputPath, "utf8");
  const result = options.strict ? parseNumberedOpenitiDiwan(text, options) : parseOpenitiDiwan(text, options);
  const dataset = {
    source: {
      slug: options.sourceSlug,
      name: options.sourceName,
      url: options.sourceUrl,
      license: options.reusePermission,
      attribution: options.attributionNotes,
      reuseClass: options.reuseClass,
      notes: options.sourceNotes
    },
    poems: result.poems,
    extraction: {
      input: path.resolve(inputPath),
      parsedPoems: result.parsedPoems,
      acceptedPoems: result.poems.length,
      rejectedPoems: result.rejected.length,
      tooShortPoems: result.tooShort,
      rejectionSample: result.rejected.slice(0, 20),
      method: options.strict ? "Explicit meter headings and validated bayt records; no reconstruction"
        : "OpenITI mARkdown meter markers and numbered bayt records; no reconstruction"
    }
  };
  fs.writeFileSync(outputPath, `${JSON.stringify(dataset, null, 2)}\n`, "utf8");
  return dataset.extraction;
}

module.exports = { parseOpenitiDiwan, parseNumberedOpenitiDiwan, parseLaqitPreface, extractOpenitiFile, parseOpenitiBayt };

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = name => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  const input = get("--input");
  const output = get("--output");
  if (!input || !output) throw new Error("Usage: node extract-historical-poems.js --input FILE --output FILE");
  const result = extractOpenitiFile(input, output, {
    sourceSlug: get("--source-slug"),
    sourceName: get("--source-name"),
    sourceUrl: get("--source-url"),
    sourceEdition: get("--source-edition"),
    sourceNotes: get("--source-notes"),
    attributionNotes: get("--attribution"),
    reusePermission: get("--reuse-permission"),
    reuseClass: get("--reuse-class"),
    poet: get("--poet"),
    poetTransliteration: get("--poet-transliteration"),
    literaryPeriod: get("--period") || "abbasid",
    strict: args.includes("--strict"),
    requireCollectionHeadings: args.includes("--strict"),
    slugPrefix: get("--slug-prefix") || "openiti",
    minimumVerses: Number(get("--minimum-verses") || 2)
  });
  console.log(JSON.stringify(result, null, 2));
}

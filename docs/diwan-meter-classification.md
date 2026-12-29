# Diwan meter classification

## Evidence boundary

Diwan exposes a poem on a meter page only when `poem_meter_evidence` contains a
source-backed witness for that poem. The original `source_label`, locator, SHA-256
digest, evidence kind, and source record remain attached. Verse-level `bahr_id`
values are diagnostic metadata and are not promoted to poem-level classification;
the experimental prosody analyzer is not used as evidence.

The sixteen stable slugs are `tawil`, `madid`, `basit`, `wafir`, `kamil`,
`hazaj`, `rajaz`, `ramal`, `sari`, `munsarih`, `khafif`, `mudari`, `muqtadab`,
`mujtath`, `mutaqarib`, and `mutadarik`. Normalization accepts documented source
variants such as مجزوء and مخلع while preserving their source labels.

## Current audit

The generated audit is [diwan-meter-audit.json](../server/data/corpus/reports/diwan-meter-audit.json).
It is publication-aware and was generated from the local PostgreSQL corpus without
acquisition or AI classification. At the current baseline it records 4,396 distinct
eligible poems with source-backed meter evidence and 34,500 eligible poems without
such evidence. The audit separately records explicit nonclassical forms, original
labels, evidence provenance, and conflicting verse diagnostics.

Unknown is a valid state. It is not a rejection and is never converted to a
classical meter from poet identity, isolated words, poem length, or analyzer output.

## Next classification phase

- **الأغراض الشعرية:** classify only from explicit edition headings, catalog records,
  or stable editorial metadata; allow multiple purposes per poem and retain the
  exact source wording. Do not infer a purpose from sentiment or isolated vocabulary.
- **القوافي:** store source-reported rhyme descriptions separately from computed
  observations; editions may describe a qasida-level rhyme while a witness contains
  exceptions or mixed forms.
- **حرف الروي:** treat an explicitly documented raw letter as evidence, normalize
  Arabic presentation only for lookup, and preserve uncertainty when orthography,
  وصل/وقف, or a source disagreement affects the result.
- **Multiple purposes:** use a join table with source, locator, confidence/state,
  and provenance rather than a single-purpose column. A poem can have several
  documented purposes without a forced primary label.

These categories should begin only after their source schemas and conflict states
are defined. No purpose or rhyme classification is implemented by this phase.

# Diwan corpus acceptance policy

This policy applies to imported and existing public poems. It is a publication
gate, not an assertion that an automated process has established literary merit.
The implementation is in [`server/lib/corpusAcceptance.js`](../server/lib/corpusAcceptance.js)
and [`server/db/screen-corpus.js`](../server/db/screen-corpus.js).

## Literary preservation

Preserving and presenting an authentic historical literary work does not
endorse its contents. Diwan is an archive for reading and research.
Classical romance and sensuality, wine and khamriyyāt, tribal rivalry,
invective, warfare, and historical religious beliefs or practices are
not disqualifying in themselves. Review what the passage does in the
work and in its historical setting; do not judge it by keywords,
celebrity, or genre. Where it helps readers, prefer a neutral contextual
note to removal or rewriting.

Independently check attribution, documented reuse rights, textual
integrity, and boundaries. A publishing decision does not override
these gates or admit fabricated attributions, corrupt text, or
nonliterary abusive material. Unknown or disputed attribution requires
resolution or a documented attribution that accurately reflects the
evidence. Do not fabricate missing text or silently correct variants.

Archival publication is separate from standalone recommendations and
casual or ranked battles. Archive approval does not confer those
permissions, eligibility for future educational exercises, or permission
for future user submissions. Education and user-generated publication
are out of scope for this workflow.

## Decision states

- `accepted`: deterministic provenance, rights, text-structure and conservative
  content checks pass. Literary significance remains open to human curation.
- `pending_review`: a contextual content signal, unresolved rights evidence, or
  another non-deterministic question requires review. The record stays stored but
  is private and unavailable through public Diwan queries.
- `excluded`: a deterministic technical failure makes the record unsuitable for
  publication. The original record and reason codes remain stored for correction
  or later review.

## Separate dimensions

Each poem stores `acceptance_status`, `acceptance_reason_codes` and supporting
evidence, plus separate statuses for authenticity, literary significance, text
integrity, content suitability and boundaries. Rights continue to use
`copyright_status`, `reuse_permission` and source-level licence metadata. Battle
eligibility is independent and is never changed by this screen.

## Deterministic checks

The screen checks source/rights evidence, title and poet presence, nonempty verses,
contiguous verse ordering, Arabic text presence, replacement characters, and
UTF-8 mojibake patterns, and complete bayt/stanza structure. It does not infer literary quality from popularity,
poet fame, automated meter recognition, or modern stylistic preference.

## Conservative content screening

The contextual screen operates on titles and verse text, not poet names. It
normalizes Arabic spelling and diacritics for matching only. It checks whole
words and common affixes rather than arbitrary substrings. It recognizes a
small set of clear idioms and metaphors (for example, خمر المحبة), and treats
wine terms as review signals only when supported by nearby context such as
drinking, cups or tavern language. The presence of wine is not a rejection
criterion. Explicit or ambiguous sexual descriptions and narrow group-directed
abuse signals enter review. Satire about a person's conduct and chaste romance
are not flagged simply for their genre.

Calibration inspected a deterministic sample of 32 poems: four per cell across
the old explicit-only, wine-only, overlapping, and accepted strata, split between
OpenITI and other sources. A separate 22 proposed restorations were spot-checked
with a different sampling seed. The first sample found author-name matches,
words such as شعري and زنار, and literal readings of literary figures. The
second sample found additional drinking cues across neighboring verses and
left those readings in review. The samples are diagnostic, not a corpus-wide
precision or recall estimate.

The legacy calibration command `node server/db/recalibrate-corpus.js`
is now report-only. Use `node server/db/audit-archival-backlog.js` to
group current private pending records. An unreproduced signal is a
review candidate, not an approved restoration.

For each candidate with independent gates satisfied, read the matched
passage in its literary context and document the decision, edition,
source locator, and remaining uncertainties. Ordinary historical
literary content alone should be cleared after review; never leave it
held merely because a tool can still reproduce the signal. Prioritize
false positives first, then historically contextual signals. Escalate
ambiguous authenticity, rights, corrupt passages, and genuinely
unsuitable nonliterary material rather than resolving them by keyword.

Approval records the reviewer’s authorization, rationale, source and a
fingerprint of the exact reviewed witness in the archival ledger.
The publisher rechecks the record and updates publication and
recommendation flags in the same transaction. Approval is not copied
to different versions or unreviewed batches. The automated public
screen reports contextual matches but does not withdraw an existing
public poem solely for a lexical hit; objective gates still apply.
The screen does not censor, rewrite or delete verses, and does not reject whole
poets or genres. Warfare, grief, religion, politics and romance without a high-
confidence signal remain eligible for automated publication review.

## Human-review limitation

An automated pass is not expert verification of authenticity, literary significance,
attribution or audience suitability. The review queue must be resolved by a
curator before those dimensions can be treated as fully reviewed.
The rules can miss euphemism, dialect, paraphrase, historical or quoted abuse,
and context spanning distant verses. They can also flag quotation, condemnation,
religious or historical commentary, and metaphor with misleading local context.
These cases require human review; automated restoration is not individual
editorial certification.

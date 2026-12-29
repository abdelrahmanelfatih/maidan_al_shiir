# Diwan rhyme classification foundation

## Audit result

The eligible corpus contains 38,896 poems and 443,843 verses. Existing
`verses.rhyme_letter` and `rhyme_status` fields contain no populated rows for
eligible public poems. The fields remain diagnostic and were not promoted to
scholarly evidence. The owner qafiya reference
[`docs/qafiya-rules.md`](./qafiya-rules.md) is explicitly incomplete, so no rawi
or qafiya assignments were manufactured.

## Computational boundary

`server/lib/diwanRhymeAnalysis.js` preserves source text and creates a derived
analytical copy of verse endings. It normalizes Unicode form, diacritics,
tatweel, common alif/ya/waw variants and whitespace, then records the final
written character separately. It does not claim that this character is the
rawi, and it does not infer qafiya, wasl, khuruj, ridf, ta'sis or dakhil.

Results are `ambiguous` for one-character ending evidence, `multiple` for
multiple ending characters, and `unknown` when no usable ending exists.

## Validation set

Development and held-out fixtures cover plain endings, long vowels, suffixes,
unvocalized endings, multiple patterns and excerpts. Safe final-character
extraction measured 100% on these fixtures; rawi precision and corpus coverage
are **not applicable** because no independently verified rawi labels exist.
Abstention was 100% for rawi inference by design.

## Public pages

- `/diwan/rhymes`
- `/diwan/rhymes/<slug>`

The pages list the 29 rawi-letter browsing keys with zero documented and zero
validated-computational counts. Filters are publication-aware and combine poet,
period, meter, poetic purpose and Arabic search without treating final-character
matches as rawi classifications.

## Next enrichment phase

First complete an owner-approved qafiya reference with cited definitions and
examples. Then assemble a rights-cleared reference set with expert-verified
rawi, qafiya, suffix and rhyme-pattern annotations. Evaluate a deterministic
Arabic ending parser against held-out data; only promote a rule when precision
meets an explicit threshold, otherwise abstain. Add human correction and
versioned evidence records before applying any validated classifier beyond the
reference set. Purpose enrichment should follow the same workflow, prioritizing
edition headings and structured anthology metadata before any local model.

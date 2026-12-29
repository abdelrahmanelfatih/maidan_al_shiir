# Diwan poetic-purpose classification

## Evidence audit

The eligible public corpus contains 38,896 poems. Existing metadata does not
contain a populated poem-level purpose field or usable `poem_themes` records.
The deterministic recovery therefore records only two verified collection
selection signals:

- **الحماسة**: one poem selected under `باب الحماسة`.
- **الرثاء**: one poem selected under `باب المراثي`.

Both rows use `evidence_kind=collection_chapter` and
`evidence_scope=collection_selection`. They are not claims that the entire
underlying poem has one exclusive purpose. The generic `باب الأدب` heading is
left unclassified. Re-running recovery is idempotent.

## Taxonomy

The stable taxonomy currently contains: المدح، الهجاء، الرثاء، الغزل، الفخر،
الحماسة، الحكمة، الوصف، الزهد، العتاب، الحنين، الخمريات. A poem may have
multiple evidence-backed purposes. Unknown means no qualifying source evidence;
it is not rejection. Broader themes, author reputation, period, isolated words,
and anthology context without a specific heading are not sufficient evidence.

The descriptions are aligned with the university literary survey
[أغراض الشعر الجاهلي](https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17),
which also notes that a single Arabic poem can combine several purposes and be
named for its principal aim. This project preserves that distinction through
`evidence_scope` and does not force one label per poem.

## Public surfaces

- `/diwan/purposes` is the directory.
- `/diwan/purposes/<slug>` provides publication-aware counts, pagination and
  combined Arabic, poet, period and meter filters.
- Poem pages link verified purpose evidence and show whether it is a poem-level
  or collection-selection signal.

## Rhyme phase recommendation

Do not classify rhyme corpus-wide from the final written character alone. Store
the rawi separately from orthographic form and track `wasl`, `khuruj`, and any
other suffixes or inflectional extensions. Normalize Arabic spelling only in a
derived comparison key while preserving the original ending and source evidence.
Require repeated consistent endings within the poem or an explicit source
heading, distinguish poems with changing or mixed rhyme, and leave free verse,
prose-like excerpts, and unresolved cases unknown. No rhyme implementation is
included in this phase.

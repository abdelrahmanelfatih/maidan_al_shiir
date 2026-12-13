# Milestone 2 — Dataset Research & Collection Audit

**Project:** ميدان الشعر (`maidan-al-shiir`)  
**Scope:** Research-first audit of the existing 39-entry curated corpus, evaluation of external candidate datasets (`arbml/ashaar` and `drelhaj/Tarab`), rights/attribution classification, unified relational schema design, initial Diwan selection, and Milestone 3 implementation plan.  
**Constraints honoured:** No application code, curated poetry files, personal poetry JSON (`server/data/personal-poems.json`), AI/scoring/prosody logic, or UI styling were modified; no database or bulk dataset import was executed.

---

## 1. Existing Architecture & Collection Inspection

### 1.1 Current Storage & Structure
After Milestone 1, the public poetry collection lives exclusively in [`public/verses.js`](public/verses.js) as a flat JavaScript array (`VERSES`) of **39 curated entries** (`id: 1..39`). All 7 personal poems (`21` stanzas, `id: 100..120`) are stored separately in [`server/data/personal-poems.json`](server/data/personal-poems.json) (`visibility: "private"`).

Each of the 39 curated items is a single verse object (`type: "bayt"`, `standalone: true`, `provenance: "curated"`). There are **no** `Poet` or `Poem` entities—poet names and poem titles are repeated as denormalized strings on every verse, and `0` public entries currently use `type: "stanza"`.

#### Field Completeness Across the 39 Curated Entries
| Field | Present Count | Observed Values / Gaps |
| :--- | :---: | :--- |
| `id`, `type`, `poet`, `poem`, `sadr`, `ajuz`, `standalone`, `provenance` | 39 / 39 | Always populated; `type` is `"bayt"`, `provenance` is `"curated"`. |
| `bahr`, `bahrStatus` | 39 / 39 | `32` have a `bahr` string with `bahrStatus: "probable"`; `7` have `bahr: null` with `bahrStatus: "unknown"`. **0 entries have `bahrStatus: "verified"`**. |
| `rhyme`, `rhymeStatus` | 39 / 39 | `33` have a `rhyme` string with `rhymeStatus: "probable"`; `6` have `rhyme: null` with `rhymeStatus: "unknown"`. |
| `verseType` | 39 / 39 | `33` `"classical"`, `6` `"modern"` (`id: 26–29, 32, 39`; note `id: 30–31` by Ilia Abu Madi are tagged `"classical"`). |
| `languageVariant` | 39 / 39 | `38` `"MSA"`, `1` `"andalusian"` (`id: 25`). |
| `source_url` | 39 / 39 | **`""` (empty string) on all 39 entries.** Zero verifiable source URLs. |
| `needsVerification` | 8 / 39 | `true` on `id: 11, 26, 29, 32, 33, 35, 36, 37`; omitted on the other `31`. |
| `license`, `publicDomainStatus` | 8 / 39 | Present **only** on `id: 26–32, 39` (`license: "copyright-protected-likely"`, `publicDomainStatus: "unknown"`); omitted on all classical entries (`1–25, 33–38`). |

### 1.2 Inconsistencies & Representation Gaps
1. **No Poet or Poem Grouping:** Multiple verses from the same poem (e.g., `id: 7–8`, `10–13`, `14–15`, `17–18`, `27–28`) are stored as disconnected objects with no `verseOrder`, `poetId`, or `poemId`.
2. **Stanza Support Gap in Public Collection:** [`public/app.js`](public/app.js) and [`public/style.css`](public/style.css) now support `type: "stanza"`, while [`server/routes/poetry.js`](server/routes/poetry.js) (`formatPoetryVerse`) still flattens any stanza into `{ type: 'bayt', sadr: lines[0], ajuz: lines[1] }` for Battle challenges. A future Diwan must model full multi-verse poems and stanzas natively without truncation.
3. **Missing Literary Period (`العصر الأدبي`):** Eras appear only as source-code comments in [`public/verses.js`](public/verses.js) (`المعلقات والجاهليون`, `العصر العباسي`, `العصر الأندلسي`, `الشعر الحديث`), not as queryable fields.
4. **Misleading `languageVariant`:** Classical Arabic poetry is tagged `"MSA"` rather than distinguishing Classical Arabic (`فصحى تراثية` / `classical`) from Modern Standard Arabic (`MSA`).
5. **Ranked Mode Blocked:** [`server/routes/poetry.js`](server/routes/poetry.js) requires `bahrStatus === 'verified'` for `mode === 'ranked'`, so Ranked mode returns `404 NO_CHALLENGE_AVAILABLE` for all 39 entries.

### 1.3 How the Current API Consumes the Collection
- [`public/generator.html`](public/generator.html) loads `public/verses.js` directly in the browser for [`public/app.js`](public/app.js).
- [`server/routes/poetry.js`](server/routes/poetry.js) calls `require('../../public/verses.js')` via `getPublicVerses()` and exposes:
  - `GET /api/poetry/random` → calls `selectRandomVerse()` (filtered by `standalone === true`).
  - `GET /api/poetry/challenge` → calls `selectChallenge({ source, mode, difficulty })`.
- [`server/routes/battles.js`](server/routes/battles.js) calls `selectChallenge()` on `POST /api/battles` and embeds a snapshot of `sourceVerse` inside the match record in [`server/data/matches.json`](server/data/matches.json).

---

## 2. Candidate Dataset Investigation & Comparison

### 2.1 Dataset A: `arbml/ashaar`
- **URL:** `https://huggingface.co/datasets/arbml/ashaar` (part of the ARBML Ashaar framework; paper: *Ashaar: Automatic Analysis and Generation of Arabic Poetry Using Deep Learning Approaches*, arXiv:2307.06218; related task subsets include `Ashaar_dataset`, `Ashaar_diacritized`, `Ashaar_ardui`, `Ashaar_tafeelah`).
- **Size:** ~`254,630` poems, ~`3,857,429` verses, ~`7,167` poets (per the Ashaar framework documentation; exact Hugging Face split row counts to be verified against the Parquet files before ETL).
- **Languages & Dialects:** Predominantly Classical Arabic and Modern Standard Arabic (some Andalusian/muwashshah/nabati entries may appear depending on scraped portals).
- **Historical Coverage:** Broad chronological span from Pre-Islamic (`الجاهلي`), Early Islamic, Umayyad, Abbasid, Andalusian, Mamluk, and Ottoman eras through Modern poetry.
- **Metadata & Structure:** Poem-level / grouped structure (`poem title`, `poem verses`, `poem url`, `poem meter`, `poem theme`, `poem language type`, `poet name`, `poet url`, `poet era`, `poet location`, `poet bio`). Verses are grouped under poems rather than detached single lines, and classical meters (`بحور`) are included where scraped.
- **Provenance & Attribution:** Compiled by scraping public Arabic poetry websites (including `aldiwan.net`, `poetsgate.com`, `adab.com`, `aldiwanalarabi.com`, `poetry.dctabudhabi.ae`, `diwany.org`). Retains source URLs (`poem url` / `poet url`), though scraped web portals frequently contain duplicate poems across sites and occasional poet misattributions.
- **Copyright & Licensing:** Code/paper assets are distributed under open research terms (ARBML code uses MIT; the paper is CC BY 4.0; Hugging Face dataset card frames usage around research/fair-use norms). **Crucial limitation:** The underlying texts were scraped from third-party portals and include **both public-domain classical works and copyrighted modern poets**. Public availability on Hugging Face does **not** grant republication rights for protected modern works.

### 2.2 Dataset B: `drelhaj/Tarab`
- **URL:** `https://huggingface.co/datasets/drelhaj/Tarab` (paper: *Tarab: A Multi-Dialect Corpus of Arabic Lyrics and Poetry*, El-Haj, AbjadNLP @ EACL 2026).
- **Size:** `2,557,311` verses (`13,509,336` tokens) across `89,166` works (`54,927` poems and `34,239` songs).
- **Languages & Dialects:** Classical Arabic, MSA, and six regional dialect groups: Egyptian, Gulf, Levantine, Iraqi, **Sudanese** (`89,226` verses), and Maghrebi.
- **Historical Coverage:** Spans ~14 centuries across 28 modern nation-states, combining classical/contemporary poems (`54,927`) with modern song lyrics (`34,239`, expanding the *Habibi* lyrics corpus).
- **Metadata & Structure:** Verse-level rows (`art_id`, `artist_id`, `artist_name`, `art_title`, `writer`, `composer`, `verse_order`, `verse_lyrics`, `origin`, `dialect`, `type`, `corpus_version`, `word_count`) split into `train`, `validation`, and `test` partitions. Verses link to parent works via `art_id` + `verse_order`. **Does not include `bahr` (meter) or `qafiya` annotations**, and does not split verses into `sadr`/`ajuz`.
- **Provenance & Attribution:** Built from the *Habibi* corpus plus `robots.txt`-compliant web crawls of lyric/poetry portals. Tracks `corpus_version` and creator credits (`artist_name`, `writer`, `composer`), though original item URLs are not exposed in the documented schema.
- **Copyright & Licensing:** Dataset card declares **`cc-by-4.0`** (requiring citation to El-Haj, 2026). **Crucial limitation:** A dataset uploader cannot relicense copyrighted third-party modern poems or commercial song lyrics under CC BY 4.0 unless rights were cleared by the original rightsholders. Even after filtering `type === 'poem'`, modern works require era/author rights verification before public display.

### 2.3 Side-by-Side Comparison Table

| Dimension | `arbml/ashaar` | `drelhaj/Tarab` |
| :--- | :--- | :--- |
| **Scale** | ~254,630 poems / ~3.85M verses / ~7,167 poets | 89,166 works (54,927 poems + 34,239 songs) / 2,557,311 verses |
| **Primary Content** | Classical & modern Arabic poetry | Multi-dialect song lyrics + classical/modern poetry |
| **Dialects** | Classical Arabic / MSA (vertical & heritage focus) | Classical, MSA, Egyptian, Gulf, Levantine, Iraqi, **Sudanese**, Maghrebi |
| **Storage Granularity** | Poem-oriented (`poem verses` grouped per poem) | Verse-oriented rows (`art_id` + `verse_order`), split across `train`/`val`/`test` |
| **Meter (`بحر`) & Qafiya** | **Yes** (scraped meter labels + companion Arudi/diacritized subsets) | **No** (`bahr` and `qafiya` absent; no `sadr`/`ajuz` split) |
| **Poet Metadata** | Rich (`poet name`, `poet era`, `poet bio`, `poet location`, `poet url`) | Basic (`artist_id`, `artist_name`, `writer`, `origin`) |
| **Duplicate Risk** | High across scraped portals (AlDiwan, PoetsGate, Adab, etc.) | Cross-split grouping needed (`art_id` split across ML partitions; overlap with Ashaar for classical poems) |
| **Declared License / Terms** | Research / fair-use context (ARBML MIT code / CC BY 4.0 paper) | `cc-by-4.0` on dataset card (attribution to El-Haj, 2026) |
| **Third-Party Copyright Risk** | Mixed: classical works are public domain; modern scraped poems are copyrighted | High on `song` rows and contemporary `poem` rows; `cc-by-4.0` covers compilation, not third-party copyrights |
| **Portfolio Suitability** | **High** for a filtered public-domain classical Diwan (`type` = classical eras) | **Selective**: valuable later for `type === 'poem'` dialectal/Sudanese research once rights are cleared; unsuitable for blind bulk import |

---

## 3. Existing 39-Entry Collection Audit

Classification criteria used below (without inventing legal certainty where dates/attributions are missing):
- **Verified Public Domain (Pending Source Citation):** Classical poets who died centuries ago (pre-1900) **and** whose verse attribution/wording has no active `needsVerification` flag (`id: 1–6, 9–10, 12–25, 34, 38` — `22` entries, plus `id: 7–8` by Abu al-Qasim al-Shabbi, d. 1934, >90 years post-mortem). Note: every entry still needs a `source_url` added before publishing as a verified edition.
- **Modern Copyrighted (Likely Protected):** Poets still living or deceased <70 years ago (`id: 26–29, 39` — `5` entries), plus transitional cases (`id: 30–31` by Ilia Abu Madi, d. 1957: PD under 50y rules, protected until end of 2027 under 70y rules; `id: 32` Gibran Khalil Gibran, d. 1931: English *The Prophet* is PD, but Arabic translations carry potential translator copyright).
- **Unknown / Requires Investigation:** Entries with `needsVerification: true` or visible textual/poetic conflation where wording or poem title needs verification (`id: 11, 22`).
- **Insufficient Attribution / Disputed Authorship:** Entries flagged `needsVerification: true` whose ascribed poet is disputed or misattributed in literary sources (`id: 33, 35, 36, 37`).

### Complete Audit Table (All 39 Entries)

| ID(s) | Poet | Poem Title | Classification | Findings & Notes |
| :---: | :--- | :--- | :--- | :--- |
| `1–5, 38` | المتنبي (d. 965 CE) | الخيل والليل، على قدر أهل العزم، ومن نكد الدنيا، أنا الذي نظر، لكل امرئ، في الحكمة | **Verified Public Domain** *(needs `source_url`)* | Classical Abbasid; public domain globally. `bahrStatus` is `"probable"`. |
| `6` | امرؤ القيس (d. ~544 CE) | معلقة امرئ القيس | **Verified Public Domain** *(needs `source_url`)* | Pre-Islamic Mu'allaqa; public domain globally. |
| `7–8` | أبو القاسم الشابي (d. 1934) | إرادة الحياة | **Verified Public Domain** *(needs `source_url`)* | Died 1934 (>90 years ago; PD under both 50y and 70y terms). Missing `publicDomainStatus`. |
| `9, 10, 12, 13` | أبو ذؤيب الهذلي (d. ~649 CE) | قصيدة في رثاء أبنائه (`9`), عيون المها (`10, 12, 13`) | **Verified Public Domain** *(title cleanup needed)* | Mukhadram/Early Islamic; public domain. Note: `10–13` belong to the same elegy (*Ayniyya*: "أمن المنون") as `9`; `"عيون المها"` is a misapplied title. |
| `11` | أبو ذؤيب الهذلي | عيون المها | **Unknown / Requires Investigation** | Marked `needsVerification: true`. Rhyme `رِ` (`وإن لم تُشعِرِ`) breaks the poem's `عُ` rhyme (`10, 12, 13`). |
| `14–15` | زهير بن أبي سُلمى (d. ~609 CE) | معلقة زهير | **Verified Public Domain** *(needs `source_url`)* | Pre-Islamic Mu'allaqa; public domain. |
| `16` | طرفة بن العبد (d. ~569 CE) | معلقة طرفة | **Verified Public Domain** *(needs `source_url`)* | Pre-Islamic Mu'allaqa; public domain. |
| `17–18` | عنترة بن شداد (d. ~608 CE) | معلقة عنترة | **Verified Public Domain** *(needs `source_url`)* | Pre-Islamic Mu'allaqa; public domain. |
| `19` | لبيد بن ربيعة (d. ~661 CE) | معلقة لبيد | **Verified Public Domain** *(needs `source_url`)* | Pre-Islamic/Early Islamic Mu'allaqa; public domain. |
| `20` | أبو تمام (d. 845 CE) | فتح عمورية | **Verified Public Domain** *(needs `source_url`)* | Classical Abbasid; public domain. |
| `21` | البحتري (d. 897 CE) | وصف الربيع | **Verified Public Domain** *(needs `source_url`)* | Classical Abbasid; public domain. |
| `22` | أبو العلاء المعري (d. 1057 CE) | اللزوميات | **Unknown / Requires Investigation** | Textual/title mismatch: `"فيا موتُ زُرني..."` is from *Saqt al-Zand* (*ألا في سبيل المجد*), usually `"فيا موتُ زُرْ إنّ الحياةَ ذميمةٌ / ويا نفسُ جِدّي إنّ دهركِ هازلُ"`; current ajuz looks conflated. |
| `23` | أبو العلاء المعري (d. 1057 CE) | اللزوميات | **Verified Public Domain** *(needs `source_url`)* | Classical Abbasid (`غير مجدٍ في ملتي واعتقادي`, *Saqt al-Zand* / elegy, though titled `اللزوميات` here). |
| `24` | ابن زيدون (d. 1071 CE) | من أندلسية | **Verified Public Domain** *(needs `source_url`)* | Andalusian *Nuniyya*; public domain. |
| `25` | لسان الدين ابن الخطيب (d. 1374 CE) | جادك الغيث | **Verified Public Domain** *(needs `source_url`)* | Andalusian Muwashshah; `bahrStatus: "unknown"`. |
| `26` | نزار قباني (d. 1998) | الحب لا يعرف الحساب | **Modern Copyrighted** | `license: "copyright-protected-likely"`, `needsVerification: true`. Protected until 2048 (50y) / 2068 (70y). |
| `27–28` | محمود درويش (d. 2008) | على هذه الأرض، بطاقة هوية | **Modern Copyrighted** | `license: "copyright-protected-likely"`. Protected until 2058 (50y) / 2078 (70y). |
| `29` | أحمد مطر (living) | لافتات | **Modern Copyrighted** | `license: "copyright-protected-likely"`, `needsVerification: true`. Living author; copyrighted. |
| `30–31` | إيليا أبو ماضي (d. 1957) | الطلاسم، كن بلسمًا | **Modern Copyrighted / Transitional** | `license: "copyright-protected-likely"`, `publicDomainStatus: "unknown"`. PD under 50y rules (2007), protected until end of 2027 under 70y rules. Quarantine until jurisdiction/70y threshold clears. |
| `32` | جبران خليل جبران (d. 1931) | النبي | **Unknown / Requires Investigation** | Original English *The Prophet* (1923) is PD, **but** Arabic text is a translation that may carry translator copyright; also `needsVerification: true`. |
| `33` | الشافعي (d. 820 CE) | ديوان الشافعي | **Insufficient Attribution** | `needsVerification: true`. Wording `"وما من الموت مهرب لامرئ"` is not verified in authentic Diwan al-Shafi'i editions. |
| `34` | الشافعي (d. 820 CE) | ديوان الشافعي | **Verified Public Domain** *(needs `source_url`)* | Classical (`تغرّب عن الأوطان...`); public domain. |
| `35` | ابن القيم (d. 1350 CE) | الكافية الشافية | **Insufficient Attribution** | `needsVerification: true`. `"وإذا أراد الله نشر فضيلة..."` is widely attributed to **أبو تمام**, not Ibn al-Qayyim. |
| `36` | الحارث بن عبيد | أبيات مشهورة | **Insufficient Attribution** | `needsVerification: true`. Al-Harith ibn Ubayd is a hadith narrator; the opening hemistich resembles **الأحيمر السعدي** while the second hemistich/meaning resembles a prose narration from Zayn al-Abidin. |
| `37` | المتنبي | في الرثاء | **Insufficient Attribution** | `needsVerification: true`. `"لكل داء دواء يُستطب به..."` has famously disputed attribution (often misattributed to al-Mutanabbi). |
| `39` | صلاح عبد الصبور (d. 1981) | أحلام الفارس القديم | **Modern Copyrighted** | `license: "copyright-protected-likely"`. Protected until 2031 (50y) / 2051 (70y). |

**Totals across the 39 entries:**
- **Verified Public Domain (classical, no `needsVerification`):** `25` entries (`1–10, 12–21, 23–25, 34, 38`) — all require `source_url` and `bahrStatus` verification.
- **Modern Copyrighted / Transitional:** `7` entries (`26–31, 39`) — must **not** be republished in the public Diwan without permission.
- **Unknown / Requires Investigation:** `3` entries (`11, 22, 32`).
- **Insufficient Attribution / Misattributed:** `4` entries (`33, 35, 36, 37`).

---

## 4. Recommended Database Schema & Data Architecture

> **Superseded (Milestone 3):** the separate `personal_*` tables below were not adopted. All poetry uses the unified model in `DATABASE_ARCHITECTURE.md`. The Milestone 3 patch keeps all 39 curated entries private and pending individual review; no curated publication or battle approval is configured.

To support the Diwan, Battle mode, and future datasets without locking the application to `arbml/ashaar` or `drelhaj/Tarab`, the system should separate **Public/Imported Corpus** tables from **Personal Poetry** tables and expose everything through a repository layer (`Website → Express API → Repository Interface → DB Adapter`).

### Entity-Relationship Overview
```
literary_periods ──< poets ──< poems ──< verses (bayt & stanza lines)
                        │        │
meters (البحور) ────────┘────────┤──< poem_themes >── themes
                                 │
dataset_sources ──< ingestion_runs
        └────────────────────────┴── (provenance & rights on poets/poems)

personal_collections ──< personal_poems ──< personal_poem_revisions   (isolated)
matches ──< rounds                                                    (battle state)
```

### Core Tables
1. **`dataset_sources`** (`id`, `slug`, `name`, `upstream_url`, `license_name`, `attribution_text`, `terms_notes`, `created_at`) — centralizes dataset attribution and license rules.
2. **`ingestion_runs`** (`id`, `source_id`, `started_at`, `finished_at`, `status`, `records_read`, `records_inserted`, `records_skipped_duplicate`, `records_rejected`, `error_log_path`) — tracks batch imports and rollbacks.
3. **`literary_periods`** (`id`, `slug`, `name_ar`, `name_en`, `start_year_ce`, `end_year_ce`, `display_order`, `is_public_domain_default`) — e.g. الجاهلي، صدر الإسلام، الأموي، العباسي، الأندلسي، المملوكي/العثماني، الحديث.
4. **`meters`** (`id`, `slug`, `name_ar`, `name_en`, `tafael_pattern`, `is_classical_sixteen`) — canonical lookup for the 16 Arabic بحور plus free/muwashshah forms.
5. **`poets`** (`id`, `canonical_name`, `normalized_name`, `alternative_names` JSON, `bio`, `period_id`, `origin_country`, `death_year_ce`, `source_id`, `upstream_poet_id`, `upstream_url`, `created_at`, `updated_at`).
6. **`poems`** (`id`, `poet_id`, `title`, `normalized_title`, `period_id`, `meter_id`, `bahr_status` [`verified`|`probable`|`unknown`], `qafiya`, `qafiya_status`, `poem_form` [`qasida`|`qita`|`muwashshah`|`stanza_free`|`prose_poem`], `language_or_dialect`, `verse_count`, `source_id`, `ingestion_run_id`, `upstream_poem_id`, `upstream_url`, `license_label`, `rights_status` [`public_domain`|`open_licensed`|`restricted_unverified`], `is_public` BOOLEAN DEFAULT `false`, `manually_reviewed` BOOLEAN DEFAULT `false`, `content_hash` CHAR(64), `created_at`, `updated_at`).
7. **`verses`** (`id`, `poem_id`, `stanza_group` INT DEFAULT 1, `verse_order` INT, `unit_type` [`bayt`|`stanza_line`], `sadr`, `ajuz`, `full_text`, `normalized_text`, `upstream_verse_ref`, `is_standalone_eligible` BOOLEAN DEFAULT `false`).
   - Supports **both** classical two-hemistich `bayt`s (`sadr` + `ajuz`) and multi-line `stanza`s (`stanza_group` + `verse_order` + `full_text`), preserving diacritics in `full_text` and stripped/normalized Arabic in `normalized_text` for search.
8. **`themes` & `poem_themes`** — normalized many-to-many thematic tagging (`حكمة`, `فخر`, `رثاء`, `غزل`, `وصف`).
9. **`personal_collections`, `personal_poems`, `personal_poem_revisions`** — physically separate tables so private drafts can never leak into public queries.
10. **`matches`, `battle_rounds`** — relational replacement for [`server/data/matches.json`](server/data/matches.json) in later milestones.

### Recommended Database Engine for Milestone 3
- **Primary recommendation:** **SQLite (`better-sqlite3` + FTS5)** for Milestone 3 local/MVP foundation OR **PostgreSQL (`pg` + `pg_trgm`)** if targeting immediate multi-user cloud hosting.
  - Because Milestone 3 seeds only the small verified initial collection (before Milestone 4 bulk ETL), keeping the SQL schema portable behind a **Repository Layer** (`server/repositories/`) lets Milestone 3 deliver working persistence cleanly without premature cloud-hosting cost, while remaining directly migratable to PostgreSQL for large-scale search.

---

## 5. Proposed Initial Poetry Collection (Diwan Seed)

Rather than importing 3.85M+ raw unverified verses, Milestone 3 should seed a **small, high-trust initial public-domain collection (25–40 verified classical poems / ~100–250 verses)** built from:
1. **Verified Public-Domain Core from Existing Collection (up to `24` verses, after verification):**
   - **Pre-Islamic Mu'allaqat & Early Islamic:** Imru' al-Qais (`id: 6`), Zuhayr (`14–15`), Tarafa (`16`), Antara (`17–18`), Labid (`19`), Abu Dhu'ayb al-Hudhali (`9, 10, 12, 13` consolidated under his *Ayniyya* elegy).
   - **Abbasid & Andalusian Masters:** Abu Tammam (`20` — *Fath Ammuriyya*, matching [`tests/fixtures/scansion.json`](tests/fixtures/scansion.json)!), al-Buhturi (`21`), al-Mutanabbi (`1–5, 38`), al-Ma'arri (`23`), al-Shafi'i (`34`), Ibn Zaydun (`24`), Ibn al-Khatib (`25`).
   - **Modern Public Domain (>90 years post-mortem):** Abu al-Qasim al-Shabbi (`7–8`, d. 1934).
2. **Exclude / Quarantine from Public Seed:**
   - **Exclude** all `7` modern copyrighted/transitional entries (`26–31, 39`) and `32` (unverified translation copyright).
   - **Quarantine (`is_public = false`)** the `6` unverified/disputed entries (`11, 22, 33, 35, 36, 37`) until text and poet attribution are confirmed against authoritative editions (e.g., *Diwan al-Mutanabbi*, *al-Mu'allaqat*, *Saqt al-Zand*, Abu Dhabi Poetry Encyclopedia).
3. **Recommended Seed Expansion (during Milestone 3/4 prep):**
   - Expand each selected classical poem (e.g., opening 5–10 verses of the Mu'allaqat, Abu Tammam's *Fath Ammuriyya*, al-Mutanabbi's *Sayfiyyat*, Ibn Zaydun's *Nuniyya*, al-Shabbi's *Iradat al-Hayat*) using **verified classical digital editions** (e.g., Shamela / Wikisource Arabic / Abu Dhabi Poetry Encyclopedia with explicit `source_url` per poem), and mark `bahrStatus = 'verified'` on entries whose meter matches verified scansion fixtures so **Ranked battle mode** becomes playable.

---

## 6. Identified Risks & Unresolved Questions

1. **Public-Domain Cutoff Jurisdiction:** Does the project target a **50-year** post-mortem threshold (many Arab copyright laws) or **70-year** threshold (EU/US/international hosting)? *Recommendation:* adopt **70 years post-mortem** (`death_year_ce <= current_year - 71`) as the conservative default for any public web deployment, which cleanly protects against hosting takedowns.
2. **Dataset Inspection Gap (Schema Verification):** Neither `arbml/ashaar` nor `drelhaj/Tarab` Parquet files have been downloaded/sampled locally yet. Exact null rates, duplicate ratios, and Ashaar's exact verse-splitting delimiter must be checked with a small read-only inspection script before writing Milestone 4 ETL parsers.
3. **Misattributed & Conflated Classical Verses:** Even among 39 hand-picked entries, `4` have disputed/incorrect poet attributions (`33, 35, 36, 37`) and `2` have title/text conflation (`10–13`, `22`). Large scraped corpora (`ashaar`) will have higher noise rates and require automated + manual QA gates.
4. **Arabic Search & Diacritics:** Users search without tashkeel (`الخيل والليل`), while poetry displays full diacritics (`الخَيْلُ وَاللَّيْلُ`). Every searchable column (`normalized_name`, `normalized_title`, `normalized_text`) must strip tashkeel and normalize hamza/alef variants consistently with [`server/lib/normalizer.js`](server/lib/normalizer.js).
5. **Prosody Engine Mismatch:** [`tests/analyzer.test.js`](tests/analyzer.test.js) currently fails on `abu-tammam-basit-sayf-001` (`syllabify.js`), and [`docs/qafiya-rules.md`](docs/qafiya-rules.md) is incomplete. Until fixed in Milestone 7, `bahrStatus: "verified"` must come from owner-verified metadata rather than automatic scansion.
6. **Personal Poetry Git Policy:** [`server/data/personal-poems.json`](server/data/personal-poems.json) is currently untracked in Git; decide whether to keep it gitignored (local-only backup) or in a private repository.

---

## 7. Implementation Plan for Milestone 3 (Database & API Foundation)

Milestone 3 will establish the database, repository layer, and Diwan API using only the verified public-domain seed (no bulk Ashaar/Tarab import yet):

1. **Step 3.1 — Choose & Configure DB Adapter:** Decide between SQLite (`better-sqlite3` + FTS5) for zero-setup portability or PostgreSQL (`pg`) for direct cloud parity; implement `server/db/` connection and numbered SQL migration files.
2. **Step 3.2 — Create Normalized Schema:** Implement migrations for `dataset_sources`, `literary_periods`, `meters`, `poets`, `poems`, `verses`, `themes`, `poem_themes`, plus isolated `personal_collections` / `personal_poems` and `matches` / `battle_rounds`.
3. **Step 3.3 — Build Repository / Data-Access Layer (`server/repositories/`):**
   - `PoetryRepository`: `findPublicPoems(filters, pagination)`, `getPoemById(id)`, `findPoets(filters, pagination)`, `getPoetWithPoems(id)`, `getRandomEligibleVerse(excludeId)`, `selectBattleChallenge({ source, mode, difficulty })`.
   - `PersonalRepository`: reads/writes `personal_poems` only (never exposed on public routes).
   - `BattleRepository`: migrates [`server/lib/store.js`](server/lib/store.js) from `matches.json` to DB tables while preserving existing `/api/battles` contracts.
4. **Step 3.4 — Curated Seed Script (`scripts/seed-initial-diwan.js`):**
   - Seed `literary_periods`, `meters`, `dataset_sources`, the verified public-domain classical poems (`source_url` populated), and import `server/data/personal-poems.json` into `personal_poems` (if migrating storage) while keeping `is_public` strictly gated.
   - Quarantine unverified/copyrighted entries (`is_public = false`) rather than deleting them.
5. **Step 3.5 — Expose Versioned Read API Endpoints (`server/routes/poetry.js` & new `diwan` routes):**
   - `GET /api/poets`, `GET /api/poets/:id`
   - `GET /api/poems` (search by text/title/poet + filters for `period`, `meter`, `qafiya`, `theme`, `dialect`), `GET /api/poems/:id`
   - Update `GET /api/poetry/random` and `GET /api/poetry/challenge` to query `PoetryRepository` (`is_public = true` enforced in every query).
6. **Step 3.6 — Verification & Regression Suite:**
   - Assert all existing Battle, Scorer, Contract, and Personal Isolation tests continue to pass, plus new Repository/API tests verifying normalized Arabic search, pagination, and zero leakage of `is_public = false` or `personal_poems`.

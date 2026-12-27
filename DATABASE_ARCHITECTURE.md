# Unified Arabic Poetry Platform — PostgreSQL Database & Repository Architecture

**Project:** ميدان الشعر (`maidan-al-shiir`)  
**Milestone:** Milestone 3 — Unified Arabic Poetry Platform Architecture  
**Database Engine:** PostgreSQL 18 (`pg` / `node-postgres`, native SQL + numbered `.sql` migrations)

---

## 1. Architectural Principles

### Product vision (internal)

Maidan al-Shi'r is one Arabic-first, noncommercial educational gathering place
for poetry, inspired by Arabic literary marketplaces and the traditions of
recitation, exchange, competition and learning. Its four literary spaces are
complementary entry points, not separate applications:

| Space | Role |
| --- | --- |
| Diwan | Reading, listening, literary discovery and research |
| Minbar | Writing, publishing, recitation, discussion and community participation |
| Maidan | Poetic challenges, musajala and competition |
| Mishkah | Open, interactive poetry education |

A reader should eventually be able to move from a Diwan verse to an explanation
in Mishkah, an eligible Maidan challenge, or a related discussion in Minbar,
without duplicating the text. This is product direction, not a commitment to
build those integrations in the current Diwan metadata phase.

### Module boundaries and shared literary identity

Keep a modular monolith on Node.js, Express and PostgreSQL. Each space owns its
routes and feature behavior; shared repository and service interfaces own
literary identity, normalization, provenance and publication rules. Do not
add microservices, a second database, an external search engine or paid
infrastructure without a measured need. Prefer incremental changes over rewrites.

- Use existing poem, verse and poet UUIDs for references. Treat public poem
  slugs as stable addresses, not identity; preserve old links when correcting
  labels or merging aliases. Verse order is presentation, not identity.
- Use stable lookup IDs and controlled slugs for periods and meters, and apply
  the same principle to future genres and collections. Use relationships for
  multiple labels and collection memberships; retain evidence, distinguish
  literary genre from theme, and leave unknowns unknown. Do not merge poets
  solely on normalized names or overwrite source spelling or wording.
- User-authored poetry uses the same literary entities with separate ownership,
  draft, moderation and publication states. References do not transfer access,
  republication rights or battle eligibility. Public links, search, counts and
  caches must apply the same eligibility rules as their underlying records.
- Future recitations should have their own IDs and link to the canonical poem
  or verse. Keep performer, recording rights, permitted uses, attribution and
  availability separate from the text. Load audio on demand and use efficient
  media delivery without exposing private or withdrawn recordings. Do not add
  audio storage, playback, or future modules during this phase.

### Performance and publication

Design for growth beyond 38,150 publicly eligible poems and 426,965 verses, and
for concurrent readers. Paginate large lists on the server and retrieve only the
needed fields. Never send a full corpus to the browser. Use pooled connections,
indexed Arabic search over derived normalized text, and query-shaped indexes
verified with real plans. Avoid N+1 access, repeated correlated work and
unnecessary full-table scans on common interactive paths.

Cache measured hot public reads or precompute expensive public aggregates where
useful. Invalidate affected keys when publication, rights, moderation, sources
or metadata change; isolate private and preview data and fail closed when public
eligibility can no longer be established. Keep imports, metadata processing and
sitemap generation outside interactive request paths. Keep published poem pages
independently indexable with stable addresses. Lazy-load nonessential content,
cancel obsolete searches and keep response payloads small.

Use the [Diwan performance baseline](docs/diwan-performance.md) to compare
changes. Initial targets are typical poem API p95 ≤150 ms, typical search API
p95 ≤300 ms, LCP ≤2.5 s and INP ≤200 ms. These are targets, not measured
guarantees; functional test results are not evidence of scalability.

All poetry belongs to **one unified poetry system** (`poems` + `verses`) rather than separate databases or isolated schemas for classical, modern, contemporary, anonymous, and user-submitted works.

Five properties of every poem remain **strictly independent**:
1. **Literary period** (`literary_period_id` → `literary_periods`) — *when* the poem belongs historically/stylistically (never confused with unknown authorship).
2. **Authorship** (`poet_id` → `poets`, nullable; `submitted_by_user_id` → `users`, nullable) — allows anonymous/unknown poets without inventing identities, and distinguishes pen-name poets from user accounts.
3. **Provenance** (`provenance_status`) — `verified_historical`, `attributed`, `anonymous`, `unknown`, `disputed`, `user_submitted`, `dataset_import`.
4. **Visibility & publication status** (`visibility` ∈ `{private, public}` × `publication_status` ∈ `{draft, pending_review, published, rejected, archived}`).
5. **Copyright & battle eligibility** (`copyright_status`, `source_id`, `battle_eligible`, plus `battle_categories` / moderation approval) — public visibility **never** grants automatic battle eligibility.

---

## 2. Technology Stack

- **Runtime & HTTP:** Node.js + Express.js
- **Database:** PostgreSQL 18 (`127.0.0.1:5432`, database `maidan_al_shiir`)
- **Driver:** `pg` (`Pool` with parameterized SQL queries and explicit transaction helpers)
- **Migrations:** Numbered SQL files in `server/db/migrations/` tracked in `schema_migrations`
- **Configuration:** Environment variables (`DATABASE_URL` or `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`) via `dotenv` (`.env` gitignored; `.env.example` committed with placeholders only)
- **No unnecessary layers:** No ORM (Prisma/Sequelize), Redis, Elasticsearch, or microservices.

---

## 3. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o| poets : "optionally linked pen-name profile"
    users ||--o{ poems : "submits / owns"

    literary_periods ||--o{ poets : "classifies"
    literary_periods ||--o{ poems : "classifies"
    sources ||--o{ poems : "attributes"
    poets ||--o{ poems : "authored"

    poems ||--o{ verses : "contains ordered verses/stanzas"
    meters ||--o{ verses : "assigns bahr"

    poems ||--o{ poem_themes : "tagged with"
    themes ||--o{ poem_themes : "categorizes"

    poems ||--o{ poem_moderation_events : "tracks review decisions"
    users ||--o{ poem_moderation_events : "reviews"

    poems ||--o{ matches : "optionally prompts"
    matches ||--o{ battle_rounds : "contains ordered rounds"
```

---

## 4. PostgreSQL Schema Overview

### A. `users`
Prepared for future accounts and authentication without forcing full auth UI yet:
- `id` `UUID PRIMARY KEY`
- `username` `TEXT UNIQUE NOT NULL`
- `display_name` `TEXT NOT NULL`
- `email` `TEXT UNIQUE`
- `password_hash` `TEXT` (nullable until auth is enabled)
- `role` `TEXT NOT NULL DEFAULT 'member'` (`owner | admin | moderator | member`)
- `account_status` `TEXT NOT NULL DEFAULT 'active'` (`active | suspended | pending`)
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### B. `literary_periods`
Manageable lookup records (not hardcoded app logic):
- `id` `SERIAL PRIMARY KEY`
- `slug` `TEXT UNIQUE NOT NULL` (`pre_islamic`, `islamic`, `umayyad`, `abbasid`, `andalusian`, `mamluk`, `ottoman`, `nahda`, `modern`, `contemporary`, `unknown`)
- `broad_category` `TEXT NOT NULL` (`classical | post_classical | modern | contemporary | unknown`)
- `name_ar` `TEXT NOT NULL`, `name_en` `TEXT NOT NULL`, `display_order` `INT NOT NULL`

### C. `poets`
Separate from `users` so historical, modern, anonymous, unknown, and pen-name community poets coexist cleanly:
- `id` `UUID PRIMARY KEY`
- `user_id` `UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL` (only set for community writers)
- `name` `TEXT NOT NULL`, `normalized_name` `TEXT NOT NULL`
- `alternative_names` `TEXT[] NOT NULL DEFAULT '{}'`
- `biography` `TEXT`
- `birth_year` `INT`, `death_year` `INT`
- `literary_period_id` `INT NOT NULL REFERENCES literary_periods(id)`
- `attribution_status` `TEXT NOT NULL` (`verified | attributed | anonymous | unknown | disputed | community`)
- `is_anonymous` `BOOLEAN NOT NULL DEFAULT FALSE`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### D. `meters` (بحور الشعر)
- `id` `SERIAL PRIMARY KEY`
- `slug` `TEXT UNIQUE NOT NULL`
- `arabic_name` `TEXT NOT NULL`
- `transliterated_name` `TEXT NOT NULL`
- `description` `TEXT`

### E. `sources`
Source registry that never implies automatic reuse rights:
- `id` `SERIAL PRIMARY KEY`
- `slug` `TEXT UNIQUE NOT NULL`
- `source_name` `TEXT NOT NULL`
- `source_url` `TEXT`
- `dataset_name` `TEXT`
- `license_information` `TEXT`
- `attribution_information` `TEXT`
- `access_date` `DATE`
- `notes` `TEXT`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### F. `poems`
Central unified entity:
- `id` `UUID PRIMARY KEY`
- `legacy_source` `TEXT` + `legacy_id` `INT`, unique together (`curated` entry id or `personal` poem id; makes import idempotent)
- `title` `TEXT`
- `normalized_title` `TEXT`
- `poet_id` `UUID REFERENCES poets(id) ON DELETE SET NULL` (nullable for unknown/anonymous)
- `submitted_by_user_id` `UUID REFERENCES users(id) ON DELETE SET NULL` (owner for user-submitted/personal poems)
- `literary_period_id` `INT NOT NULL REFERENCES literary_periods(id)`
- `poem_form` `TEXT NOT NULL DEFAULT 'bayt'` (`bayt | qasida | stanza | free_verse`)
- `language_variant` `TEXT NOT NULL DEFAULT 'classical'` (`classical | MSA | andalusian | sudanese_arabic | ...`)
- `provenance_status` `TEXT NOT NULL` (`verified_historical | attributed | anonymous | unknown | disputed | user_submitted | dataset_import`)
- `visibility` `TEXT NOT NULL DEFAULT 'private'` (`private | public`)
- `publication_status` `TEXT NOT NULL DEFAULT 'draft'` (`draft | pending_review | published | rejected | archived`)
- `copyright_status` `TEXT NOT NULL DEFAULT 'unknown'` (`public_domain | permission_required | licensed | unknown | restricted`)
- `battle_eligible` `BOOLEAN NOT NULL DEFAULT FALSE`
- `battle_categories` `TEXT[] NOT NULL DEFAULT '{}'` (`classical`, `modern`, `mixed`, `community`)
- `ranked_battle_eligible` `BOOLEAN NOT NULL DEFAULT FALSE`
- `author_battle_opt_in` `BOOLEAN NOT NULL DEFAULT FALSE`
- `moderation_approved` `BOOLEAN NOT NULL DEFAULT FALSE`
- `is_standalone_eligible` `BOOLEAN NOT NULL DEFAULT FALSE` (random generator eligibility)
- `source_id` `INT REFERENCES sources(id) ON DELETE SET NULL`
- `source_url` `TEXT`
- `needs_verification` `BOOLEAN NOT NULL DEFAULT FALSE`
- `notes` `TEXT`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `published_at` `TIMESTAMPTZ`

### G. `verses`
Stores ordered classical two-hemistich `bayt`s and multi-line `stanza`s while preserving **exact original Arabic text, diacritics, and punctuation**:
- `id` `UUID PRIMARY KEY`
- `poem_id` `UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE`
- `legacy_verse_id` `INT UNIQUE` (preserves `1..39` and `100..120`)
- `legacy_data` `JSONB` (complete original source record)
- `verse_order` `INT NOT NULL`
- `unit_type` `TEXT NOT NULL DEFAULT 'bayt'` (`bayt | stanza`)
- `sadr` `TEXT` (nullable for stanzas)
- `ajuz` `TEXT` (nullable for stanzas)
- `text` `TEXT NOT NULL` (exact Arabic text with diacritics & line breaks)
- `normalized_text` `TEXT NOT NULL` (stripped copy ONLY for search indexing, never overwriting `text`)
- `bahr_id` `INT REFERENCES meters(id) ON DELETE SET NULL`
- `rhyme_letter` `TEXT`
- `verification_status` `TEXT NOT NULL DEFAULT 'unknown'` (`verified | probable | unverified | unknown`)
- `rhyme_status` `TEXT NOT NULL DEFAULT 'unknown'` (`verified | probable | unknown`)
- `is_standalone_eligible` `BOOLEAN NOT NULL DEFAULT FALSE`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `UNIQUE (poem_id, verse_order)`

### H. `themes` & `poem_themes`
Many-to-many thematic tagging (`Love`, `Wisdom`, `Grief`, `Courage`, `Nature`, `Religion`, `Society`, `Identity`).

### I. `poem_moderation_events`
Auditable moderation trail (`poem_id`, `reviewer_user_id`, `action`, `previous_status`, `new_status`, `notes`, `created_at`).

### J. `matches` & `battle_rounds`
Battle history. `id` is `TEXT`. `data JSONB` holds the complete original record (contract, source verse snapshot, verses, analyses, judging, timestamps); the other columns are query projections. `legacy_source='matches.json'` marks imported records so repeat imports can verify only their own rows without mistaking later application-created matches for extras. `UNIQUE (match_id, round_number)`.

---

## 5. Repository Architecture

- `server/db/` — `config.js`, `pool.js` (`getPool`, `withTransaction`), `migrate.js`, `import.js`, `migrations/*.sql`.
- `server/repositories/poetryRepository.js` — public reads, battle-eligible reads, private-text check, `publishPoem` (no route).
- `server/repositories/battleRepository.js` — selects `pgBattleRepository.js` or the file store by `DATA_BACKEND`.
- `server/repositories/userRepository.js`, `poetRepository.js` — what the import needs; extend with auth.
- `server/lib/publicationPolicy.js` — closed-by-default publication policy with explicit per-entry review overrides.

`DATA_BACKEND=postgres` is the default and the source of truth. `DATA_BACKEND=file`
is an explicit compatibility mode; Diwan requires PostgreSQL. There is no
automatic fallback.

---

## 6. Privacy & Authorization

1. Public, random, battle and `/verses.js` reads require `visibility = 'public' AND publication_status = 'published'` (file mode applies the same policy to the seed).
2. Personal poems are private drafts owned by the local `owner` user, not battle- or standalone-eligible.
3. No authentication exists, so no private poem endpoint exists. `publishPoem` must only be wired to a route once the actor comes from an authenticated session.
4. Old matches whose source verse is private are answered with 404. The rows are kept.

---

## 7. Publication and Battle Eligibility (current data)

| Entries | Visibility / status | Battle |
| :--- | :--- | :--- |
| All 39 curated entries | private / pending_review | no |
| Personal poems | private / draft | no |

No curated ID is currently approved for public use or battle. Add a per-ID override to `POLICY_OVERRIDES` only after a documented source, attribution and rights review; publication and battle eligibility remain independent decisions. Source metadata that is absent remains unknown. Personal poems remain private drafts. Ranked eligibility is disabled; community eligibility requires explicit opt-in and moderation approval.

Public/random reads and battle prompts return no curated entries until an explicit approval is added. Battle prompts currently draw from the `mixed` category; `classical`, `modern` and `community` have no route parameter yet.

---

## 8. Migration

`npm run db:migrate`, then `npm run db:import`. The import runs in one transaction, inserts only missing records, and compares every record with its source before committing. Source files are never modified. Entries already imported are not updated by a re-run.

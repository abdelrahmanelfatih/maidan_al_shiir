# Unified Arabic Poetry Platform — PostgreSQL Database & Repository Architecture

**Project:** ميدان الشعر (`maidan-al-shiir`)  
**Milestone:** Milestone 3 — Unified Arabic Poetry Platform Architecture  
**Database Engine:** PostgreSQL 18 (`pg` / `node-postgres`, native SQL + numbered `.sql` migrations)

---

## 1. Architectural Principles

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
- `legacy_id` `INT` (nullable; traces migrated `verses.js` or poem group IDs)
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
- `legacy_verse_id` `INT UNIQUE` (preserves `1..39` and `100..120` cleanly!)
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
Normalized PostgreSQL tables for battle history (`server/data/matches.json`), preserving exact match IDs, round IDs, round ordering, `battle_contract` JSONB, `source_verse` snapshot JSONB, player/AI verses, analyses, judging breakdowns, scores, winners, and timestamps.

---

## 5. Repository Architecture

All SQL lives inside `server/repositories/`, separated from Express routes and business logic:

- `server/db/pool.js` — `pg.Pool` singleton configured strictly from env (`DATABASE_URL` or `PGHOST`/`PGPORT`/`PGDATABASE`/`PGUSER`/`PGPASSWORD`), plus `withTransaction(fn)` helper.
- `server/db/migrate.js` — Idempotent migration runner executing `server/db/migrations/*.sql`.
- `server/repositories/userRepository.js` — `UserRepository`: account lookup/creation for owners, moderators, and community members.
- `server/repositories/poetRepository.js` — `PoetRepository`: poet lookup/creation, anonymous/unknown handling, public poet queries.
- `server/repositories/poetryRepository.js` — `PoetryRepository`:
  - Public queries (`getRandomPublicVerse`, `findPublicPoems`, `getPublicPoemById`, `selectBattleChallenge`) **always** enforce `visibility = 'public' AND publication_status = 'published'`.
  - Owner/private queries (`getPoemForActor`, `listPoemsForOwner`, `publishPoem`) enforce `submitted_by_user_id = actor.id` (or moderator/owner role for review).
  - Battle queries (`selectBattleChallenge({ category, mode })`) enforce `battle_eligible = TRUE` and category-specific rules (`classical`, `modern`, `mixed`, `community`).
- `server/repositories/battleRepository.js` — `BattleRepository`: replaces `server/lib/store.js` flat JSON persistence when DB is enabled (with graceful compatibility for unit tests using temp JSON stores if `DB_BACKEND=file` or no DB is targeted in isolated mock tests).

---

## 6. Privacy & Authorization Guarantees

1. Backend-enforced predicate on every public/search/random/battle query:
   `visibility = 'public' AND publication_status = 'published'`.
2. Personal poems (`7` poems / `21` stanzas) migrate with `visibility = 'private'`, `publication_status = 'draft'`, `battle_eligible = FALSE`, `is_standalone_eligible = FALSE`, owned by the local `owner` user.
3. Publishing requires an explicit backend operation (`publishPoem(poemId, actor)` or moderator approval flow `draft → pending_review → published`) and **never** flips `battle_eligible` to `TRUE` automatically.

---

## 7. Battle Eligibility Rules

| Category | Required Period | Required Provenance / Rights | Required Flags |
| :--- | :--- | :--- | :--- |
| `classical` | `classical` / `post_classical` | `verified_historical` or `attributed`, `public_domain`, `needs_verification = FALSE` | `visibility = 'public'`, `publication_status = 'published'`, `battle_eligible = TRUE`, `'classical' = ANY(battle_categories)` |
| `modern` | `modern` / `contemporary` | Non-disputed attribution; `copyright_status IN ('public_domain', 'licensed')` | `visibility = 'public'`, `publication_status = 'published'`, `battle_eligible = TRUE`, `'modern' = ANY(battle_categories)` |
| `mixed` | Classical or Modern | Satisfies either `classical` or `modern` rules | `battle_eligible = TRUE`, `battle_categories && ARRAY['classical','modern','mixed']` |
| `community` | Any | `user_submitted`, moderated | `visibility = 'public'`, `publication_status = 'published'`, `author_battle_opt_in = TRUE`, `moderation_approved = TRUE`, `battle_eligible = TRUE`, `'community' = ANY(battle_categories)` |

In `ranked` mode, `ranked_battle_eligible = TRUE` and `verification_status = 'verified'` are additionally required.

---

## 8. Migration Strategy

1. Keep `public/verses.js`, `server/data/personal-poems.json`, and `server/data/matches.json` intact as backups until full verification completes.
2. Run SQL schema migration (`001_initial_schema.sql`) inside a transaction.
3. Run idempotent seed/migration scripts (`server/db/scripts/migrate-all.js`):
   - **Curated (`39` entries):** Migrate all 39 verses grouped sensibly into poems/poets, preserving original Arabic text, diacritics, `bahr`, `rhyme`, `needsVerification`, copyright status, and empty `source_url` without fabricating data. Only verified public-domain non-disputed classical (plus PD modern `أبو القاسم الشابي`) entries with clear attribution receive `battle_eligible = TRUE`.
   - **Personal (`7` poems, `21` stanzas):** Migrate into unified `poems` + `verses` owned by `owner`, preserving all diacritics, punctuation, `\n` line breaks, `visibility = 'private'`, `publication_status = 'draft'`, `battle_eligible = FALSE`.
   - **Matches (`24` matches, `42` rounds):** Migrate into `matches` + `battle_rounds` preserving exact UUIDs, `round_number`, `battle_contract`, `source_verse` snapshots, scores, and timestamps.
4. Verify migrated row counts and exact text equality against the original source files.

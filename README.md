# ميدان الشعر

## Run with PostgreSQL (default)

    npm install
    npm start

Normal startup uses PostgreSQL and checks the connection before listening. Copy `.env.example` to
`.env` and configure `DATABASE_URL` or `PGHOST`, `PGDATABASE`, and `PGUSER` before starting. The generator loads each random verse from
`/api/poetry/random`; it does not use a bundled static verse array. If the database is unavailable,
the server does not start rather than silently showing an empty file-backed corpus.

PostgreSQL requires an explicit `DATABASE_URL` or `PGHOST`, `PGDATABASE`, and `PGUSER` (`PGPORT`
defaults to 5432). Loopback connections use SSL off. Remote application connections require
`PGSSLMODE=require` or `PGSSLMODE=verify-full` (or the matching `sslmode` URL parameter);
administrative migration/import commands require a loopback server, an exact
`DB_EXPECTED_DATABASE` match, and a non-superuser login. The backend never silently falls back to files.
Set `DATA_BACKEND=file` explicitly only for offline development; all seed poems remain private until
approved, so this mode may correctly return no public poems.

Back up `server/data/matches.json` and `server/data/personal-poems.json` before migration or import. `STORE_PATH` selects only the match-history JSON file (default `./server/data/matches.json`). The personal-poem source is fixed at `server/data/personal-poems.json`. The importer reads both and never modifies or deletes either.

## Disposable PostgreSQL test database

As the local PostgreSQL administrator `postgres`, connect to the maintenance database and create a restricted test login and dedicated database. `\password` prompts for the role password without putting it in the command history:

```sql
CREATE ROLE maidan_test
  LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
\password maidan_test
CREATE DATABASE maidan_al_shiir_test
  OWNER postgres TEMPLATE template0 ENCODING 'UTF8';
GRANT CONNECT, CREATE ON DATABASE maidan_al_shiir_test TO maidan_test;
```

The test login can create its temporary test schema in this database; it is not the database owner and is not granted `CREATE` on `public`.

The test login must not be a superuser. Do not point the test URL at the development database. Configure these values in `.env` (URL credentials are placeholders here):

    TEST_DATABASE_URL=postgresql://TEST_USER:URL_ENCODED_PASSWORD@127.0.0.1:5432/maidan_al_shiir_test
    TEST_DATABASE_NAME=maidan_al_shiir_test
    TEST_DATABASE_DISPOSABLE=I_UNDERSTAND_THIS_IS_DISPOSABLE

The integration test verifies the exact database name, loopback server address, PostgreSQL 18, and non-superuser role before creating a unique test-owned schema. It runs migrations only in that schema and drops only that schema during cleanup; it never resets `public` or drops the database.

Run `npm run test:db` only after confirming the dedicated local test database and its non-superuser credentials. The normal `npm test` suite does not require PostgreSQL.

## Migration and import

1. Back up the two JSON source files.
2. Configure PostgreSQL and set `DB_EXPECTED_DATABASE` to the exact intended database name.
3. Run `npm run db:migrate`, then `npm run db:import`.
4. Review the importer counts and record-by-record verification before setting `DATA_BACKEND=postgres`.

The importer is transactional and insert-only. It compares source counts, IDs, raw records, curated projections, normalized text, and verse order; mismatches or unexpected imported records roll back. Existing records are not updated on re-import. All curated poems remain private/pending review until individually approved. Public display requires public/published status, moderation approval, completed verification, verified provenance, a source URL, attribution and provenance evidence, and cleared copyright status with evidence. `is_standalone_eligible` and `battle_eligible` remain independent gates. In file mode, reviewed per-ID policy belongs in `POLICY_OVERRIDES`; after import, PostgreSQL approvals require a controlled update to the corresponding poem metadata because re-import does not update rows. Authentication, private-poem endpoints, ranked battles, and community battle routes remain unimplemented or disabled.

Run `npm run db:publication-preflight` to report existing public/published records that fail these requirements. It uses a read-only transaction, requires the configured exact database target and local non-superuser connection, and reports identifiers/reason codes without poem text. The eligibility policy uses existing schema fields; no migration is required.

## Current milestone scope

The application defaults to PostgreSQL for public-only poetry reads and battle persistence. All 39
curated entries are private; public/random/challenge endpoints have no curated content until reviewed
metadata is explicitly approved.

Authentication, owner-facing private-poem management, moderation routes/UI, ranked battles, and community battle routes are not implemented. The Milestone 3 implementation is applied. The M1 read-only preflight and random/challenge API checks found no public/published candidates in the configured application database. The disposable PostgreSQL integration test was skipped because its dedicated test settings were not configured; `npm test` had one known unrelated analyzer fixture mismatch.

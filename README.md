# ميدان الشعر

## Run with the file backend (default)

    npm install
    npm start

## PostgreSQL configuration

Set `DATA_BACKEND=postgres` only after a successful, verified import. PostgreSQL mode requires an explicit `DATABASE_URL` or `PGHOST`, `PGDATABASE`, and `PGUSER` (`PGPORT` defaults to 5432). Loopback connections use SSL off. Remote application connections require `PGSSLMODE=require` or `PGSSLMODE=verify-full` (or the matching `sslmode` URL parameter); administrative migration/import commands require a loopback server, an exact `DB_EXPECTED_DATABASE` match, and a non-superuser login. The backend never silently falls back to files.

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

The importer is transactional and insert-only. It compares source counts, IDs, raw records, curated projections, normalized text, and verse order; mismatches or unexpected imported records roll back. Existing records are not updated on re-import. All curated poems remain private/pending review until individually approved; public display, copyright status, and battle eligibility require separate explicit metadata changes. In file mode, reviewed per-ID policy belongs in `POLICY_OVERRIDES`; after import, PostgreSQL approvals require a controlled update to the corresponding poem metadata because re-import does not update rows. Authentication, private-poem endpoints, ranked battles, and community battle routes remain unimplemented or disabled.

## Current milestone scope

The patch adds PostgreSQL schema/migration/import support, a file/PostgreSQL backend switch, public-only poetry reads, a dynamic `/verses.js` endpoint, and PostgreSQL battle persistence. The file backend remains the default. All 39 curated entries are private; public/random/challenge endpoints have no curated content until reviewed metadata is explicitly approved.

Authentication, owner-facing private-poem management, moderation routes/UI, ranked battles, and community battle routes are not implemented. The Milestone 3 implementation is applied. The database integration tests passed 10/10; the main test suite passed 26/27, with the remaining known pre-existing analyzer fixture mismatch. Production database migration/import and live PostgreSQL application-mode behavior have not been verified.

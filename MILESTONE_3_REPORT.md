# Milestone 3 Report

## Status

The Milestone 3 implementation has been applied. The database integration tests passed 10/10, and the main test suite passed 26/27; the remaining analyzer fixture mismatch is pre-existing. The integration tests exercise migrations and imports only in their dedicated disposable database and temporary schema.

## Source files inspected

- Curated seed: 39 entries.
- Personal source: 7 private poems and 21 stanzas.
- Local match source: 24 matches and 42 rounds. These are expected historical source counts, not hardcoded importer requirements; the importer compares against the files it reads.

The importer reads curated records from `server/data/seed/curated-verses.js`, personal poems from the fixed `server/data/personal-poems.json` path, and match history from `STORE_PATH` (default `./server/data/matches.json`). `STORE_PATH` does not select the personal-poem file. Source JSON files are read-only.

All 39 curated entries are private and pending review; none are currently eligible for public display or battle. Later approvals must be explicit per-entry metadata decisions and must not infer rights, authorship, attribution, provenance, or source URLs. File mode uses `POLICY_OVERRIDES`; after PostgreSQL import, approvals require a controlled update to the exact poem row because re-import remains insert-only.

## Safety decisions

- Database tests require an explicitly configured local database named exactly `maidan_al_shiir_test` and a non-superuser login. Tests operate in a unique schema they create and clean up; they do not reset `public` or drop the database.
- Migration/import commands require explicit connection configuration and `DB_EXPECTED_DATABASE`; target name, loopback server address, and non-superuser role are checked before writes.
- Local loopback connections use SSL off. Remote application connections require explicit `PGSSLMODE=require`/`verify-full` or a matching `sslmode` URL parameter; administrative migration/import commands reject remote servers.
- File mode remains the default. Selecting an invalid backend or selecting PostgreSQL without configuration raises an error rather than falling back.
- Personal drafts remain private on import. Public visibility and battle eligibility are separate. Ranked battle eligibility remains false; community battle eligibility requires opt-in and moderation approval.

## Not verified

- Migration/import against the application database or live application operation in PostgreSQL mode.
- Any legal/copyright status or provenance not present in the source files.

The test results above do not establish that the application database has been migrated or imported.

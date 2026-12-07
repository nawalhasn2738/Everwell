# Phase 2 completion report

## Implemented

- Bounded CSV uploads with extension/content, UTF-8/BOM, structure, header, row, column and cell validation; private original file storage and SHA-256.
- Admin/Analyst column mapping, missing/malformed field reports, exact deduplication and conflicting-respondent rejection.
- Atomic persistence of cleaned responses and raw provenance. Invalid datasets persist reports and **zero responses**, with no sample statistics.
- Configurable generation bands, age/birth-year/range handling, Unknown segmentation and reproducible age reference years.
- Deterministic respondent counts/shares/sample sizes by generation and region, rating completeness, and configurable low-sample flags (default n < 10).
- Plain upload/mapping/report pages, tenant isolation, RBAC, multipart CSRF protection and bounded upload throttling.
- Service and PostgreSQL queue-entry gates for invalid surveys. Re-mapping job-linked surveys is blocked. No analysis pipeline/type/endpoint was added.
- Deterministic 300-respondent synthetic CSV, separate planted-theme truth, documented approved decisions, and provider selection for later work.

## File inventory

Created:

```text
migrations/002_ingestion.sql
src/ingestion/config.js
src/ingestion/csv.js
src/ingestion/validate.js
src/ingestion/segmentation.js
src/ingestion/statistics.js
src/middleware/upload.js
src/repositories/surveys.js
src/services/ingestion.js
src/routes/surveys.js
src/views/surveys.ejs
src/views/mapping.ejs
src/views/validation.ejs
scripts/generate-demo.js
examples/synthetic-survey.csv
examples/synthetic-truth.json
tests/ingestion.test.js
tests/ingestion-http.test.js
docs/DECISIONS.md
docs/PHASE2_REPORT.md
```

Modified:

```text
src/app.js                       Mount upload parser, CSRF-safe ingestion routes
src/config.js                    Validated ingestion limits and storage configuration
src/views/partials/header.ejs     Role-aware survey navigation
src/views/home.ejs               Current feature description
scripts/roles.js                 Tenant-scoped survey/response database grants
tests/database.test.js           Expect two migrations; existing assertions retained
package.json, package-lock.json  csv-parse/multer, demo and Phase 2 test commands
.env.example                    Documented ingestion configuration defaults
.gitignore, .dockerignore        Exclude private uploads and temporary files
Dockerfile                      Writable private upload directory for non-root user
compose.yaml                    Persistent uploads and ingestion environment
README.md                       Setup, verification, scope and endpoint documentation
```

Phase 1 migration, authentication, session handling, authorization middleware, repositories, document routes and worker behavior were preserved. The existing 18 tests continue to pass.

## Database changes

Migration `002_ingestion.sql` adds:

- `surveys`: tenant/creator, private file metadata, headers, configuration snapshot, mapping version, validation report, deterministic statistics, status and timestamps.
- `responses`: tenant/survey, unique respondent ID per survey, source record, demographics, generation, region, rating, likes/dislikes/text, raw cells, instruction-like-text flag and reserved vector column (no embedding calls).
- Forced RLS policies, tenant-safe composite foreign keys, per-survey respondent uniqueness and lookup/segmentation indexes.
- Optional `jobs.survey_id` with composite tenant foreign key, plus a trigger rejecting survey-linked jobs unless the dataset is validated, nonempty and persisted counts match.

The additive migration retains all Phase 1 data. `db:setup` also grants the existing restricted application role access to these tables; do not substitute a superuser connection for the runtime app.

## Verification results

`npm test`: **64 passed, 0 failed, 0 skipped** (18 existing + 46 Phase 2 tests, including parent integration tests and subtests as counted by Node). All 32 JavaScript files also passed syntax checks.

Coverage exercised malformed CSV structure, missing required and optional values, invalid encodings, UTF-8 BOM/Unicode/quoted multiline values, duplicate and conflicting respondents, generation edge years/ranges, manual statistics, upload limits, prompt-injection cells, tenant ID tampering, multipart CSRF, role restrictions, 10,000-row persistence, transactional rollback, repeatable remapping, analysis readiness guards, and expected synthetic-data counts.

The integration suites ran actual migrations/SQL using embedded PostgreSQL (PGlite) with pgvector and restricted runtime roles. The Compose YAML and upload-volume configuration were parsed and checked. Dependencies were installed successfully; npm reported zero vulnerabilities at installation.

## Remaining limits

- Docker is not installed in this environment. Native PostgreSQL/Compose startup and native multi-connection contention were not executed. Use the commands below on a Docker host.
- English is the supported analysis language; ingestion preserves valid Unicode but does not attempt language detection or translation.
- Instruction detection is a warning heuristic. All CSV cells remain untrusted regardless of whether they match it; no model or executable interpreter receives them in Phase 2. Future model integration and export need their own defenses.
- Provider selection is documented, not integrated or benchmarked. Selected: OpenAI `gpt-5.4-mini` and `text-embedding-3-small` (1,536 dimensions); official pricing/data handling and alternatives are in `DECISIONS.md`.
- Questionnaire, theme/sentiment analysis, playbook execution, recommendations and evidence verification remain later work. Phase 3 has not started.

## Exact run/verification commands

For the existing configured workspace (retain `.env` secrets and database volume):

```sh
npm ci
npm test
npm run demo:generate
docker compose up --build -d
docker compose --profile tools run --rm seed
docker compose logs app worker migrate
```

Phase 2 tests alone:

```sh
npm run test:phase2
```

First-time `.env` creation and generated-secret commands are in `README.md`. For a local Node installation, run `npm run db:setup` with the owner `DATABASE_URL`, then run the app and worker using their respective restricted role URLs as documented there.

Open `http://localhost:3000/surveys`, log in as Admin/Analyst, upload `examples/synthetic-survey.csv`, select reference year **2026**, confirm the matching columns, and validate. Expect **ready**, 300 respondents, zero errors, generation samples **120 / 100 / 75 / 3 / 2**, and low-sample flags for Boomers and Unknown under the default threshold. Invalid source data must produce an error or an invalid report with analysis blocked.

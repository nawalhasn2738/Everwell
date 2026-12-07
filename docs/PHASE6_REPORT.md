# Phase 6 — frontend integration

Implemented 8 December 2026 against the existing Phase 1–5 architecture and the MVP Plan's six-screen/export requirements. No Phase 7 work, commit or push. No provider calls or API credits required for verification.

## Implemented screens

| Screen | Persisted integration |
| --- | --- |
| Login | Existing company-slug authentication, seeded-role flow, CSRF, session rotation/logout and role restoration preserved. Shared accessible navigation added. |
| Questionnaire | Admin create/edit, Analyst read-only, Viewer denied. Required company profile/goals, optional competitors/pain points and typed playbook declarations. Immutable version history, identical-save reuse, retained stale drafts with conflict response. Analyses keep their starting version. |
| Upload & Mapping | Existing actual multipart CSV ingestion/mapping/validation retained. Clear empty state, errors, duplicates, accepted counts, generation samples/low-sample warnings and ready-only analysis start. No invalid-dataset bypass. |
| Analyses List | Own-company persisted survey/run IDs, status, stage, progress, UTC creation time and sanitized failures. Linked status pages poll queued/running runs, reload terminal state, support manual Refresh and existing authorized retries. Duplicate starts reuse the backend run. |
| Results | Combined verified themes, overall/theme sentiment, counts/shares, generation samples/flags, original-source links, gaps, hypothesis-labelled recommendations, evidence, priority rationale and full blocked/triggered rule audit. Separate recommendation job progress/history; no partial results. |
| Verbatims | Original mapped text/likes/dislikes cells, source UUID, generation/region, sentiment/mixed flag, theme associations and evidence. Combined theme/generation/sentiment filters, unassigned option, exact-source links, 50-row pagination and low-sample cautions. Escaped source content remains data. |

Simple black-and-white CSS, focus styles, labelled controls, semantic navigation, skip link, live progress text and scrollable wide response tables. No hardcoded demo result pages, charts, frontend framework or backend replacement. Existing document/job/user-directory pages remain available.

## Exports and verification

`GET /analyses/:id/export?format=json` and `format=csv` require a session and derive company scope from the restored user. Admin, Analyst and Viewer may read/export their own completed verified analyses. Other-company IDs return 404; unauthenticated requests redirect to login. Invalid format returns 400; incomplete or tampered results return 409 before any attachment is sent.

Both formats reuse Phase 5 source/numeric/reference verification and canonical recommendation verification. Exports include model/prompt/context-version references, allowlisted parameters, sample sizes, themes/sentiment, source IDs and original mapped responses, recommendation evidence/hypothesis status, rule audit and limitations. They exclude private file paths, unmapped fields, secrets, job/cache internals and full questionnaire text. A noncompleted latest recommendation run exports its status with empty claim arrays; prior run links remain accessible in the UI.

CSV has typed method/sentiment/theme/segment/gap/rule/recommendation/verbatim rows. Nested evidence retains its schema and references. RFC-style quoting handles commas, quotes and newlines; dangerous flat text receives an apostrophe to prevent spreadsheet formula execution. Nested originalFields/quotes JSON and the JSON export preserve source strings. Verification establishes provenance and deterministic statistics, not semantic model accuracy.

## Files and database changes

Created:

- `migrations/006_questionnaire_versions.sql` — rejects UPDATE/DELETE of saved questionnaire versions; additive, no data reset.
- `src/repositories/questionnaire.js`, `src/services/questionnaire.js`, `src/routes/questionnaire.js` — tenant-scoped versioned context workflow.
- `src/repositories/results.js`, `src/services/results.js`, `src/routes/results.js` — verified result assembly, filters, safe downloads.
- `src/views/questionnaire.ejs`, `src/views/results.ejs`, `src/views/verbatims.ejs`.
- `src/views/partials/analysis-results.ejs`, `src/views/partials/recommendation-results.ejs` — shared existing completed-result content with source links.
- `public/app.css`, `public/progress.js`.
- `tests/frontend.test.js`, `tests/frontend-http.test.js`, `tests/frontend-progress.test.js`.
- `docs/PHASE6_REPORT.md`.

Modified:

- `src/app.js` — route wiring, restricted public asset directory, navigation context.
- `src/routes/analyses.js`, `src/routes/recommendations.js` — authorized tenant-scoped status JSON.
- `src/repositories/analyses.js` — survey name, creation time and sanitized failure list data.
- `src/views/partials/header.ejs`, `src/views/home.ejs`, `src/views/surveys.ejs`, `src/views/analyses.ejs`, `src/views/analysis.ejs`, `src/views/validation.ejs`, `src/views/recommendations.ejs` — navigation/workflow/status integration.
- `scripts/roles.js` — app INSERT grant for new questionnaire versions; no UPDATE/DELETE or RLS bypass.
- `tests/database.test.js` — expect six migrations.
- `package.json` — focused `test:phase6` command; no new dependencies.
- `README.md`, `docs/DECISIONS.md` — setup, workflow, authorization/export contracts and limitations.

Phases 1–5 migrations, source guards, RLS, analysis/recommendation algorithms and queue publication safeguards are preserved. No new result tables or provider settings.

## Tests and outcomes

- Baseline Phase 1–5: **187 passed, 0 failed, 0 skipped**.
- Focused Phase 6: **28 passed, 0 failed, 0 skipped** (13 service/filter/export cases; full-stack parent plus 10 sequential workflow cases; four browser-script cases).
- Complete Phase 1–6 regression: **215 passed, 0 failed, 0 skipped**.

The full-stack suite uses real migrations/pgvector, restricted app/worker database roles, actual upload files, persisted responses, the actual worker queue and injected deterministic providers. It checks all six screens, context versioning/idempotence/stale edits, invalid CSV and conflicting duplicates, generation previews, queued/running/completed/failed states, duplicate analysis/recommendation starts, subsequent context edits, results/evidence links, pagination/filter refresh, JSON/CSV parsing, allowed Viewer reads, prohibited writes, logout/CSRF, cross-tenant/unauthenticated reads and tampered-count refusal on every new output route. Original unmapped-field canaries never appear in pages/downloads.

Browser-script VM tests exercise safe progress text, same-origin credentials, terminal reload, offline/invalid-data fallback, nonpolling terminal pages and submit disabling. These are deterministic script tests, not visual-browser tests. Existing regression suites retain malformed/empty/large ingestion, injection defence, fabricated evidence, retries, fencing, atomic publication and cross-tenant SQL coverage.

## Run and verify

From the project root with Node 22+ (tested on Node 24):

```sh
npm ci
npm run test:phase6
npm test
```

For an existing configured Docker installation, preserve secrets and volumes:

```sh
docker compose up --build -d
docker compose logs app worker migrate
```

First-time seed: `docker compose --profile tools run --rm seed`, following README environment setup. Open http://localhost:3000/login; Admin saves context, Admin/Analyst uploads/maps a valid survey and starts analysis, then opens Results, generates recommendations, follows Verbatims evidence and downloads both exports. Viewer can read/export the same-company output. Local Node equivalent: `npm run db:setup`, `npm run db:seed`, `npm start`, and `npm run worker` in a second terminal with existing configured owner/app/worker URLs.

Optional unchanged deterministic benchmark: `npm run evaluate:phase5`. No live evaluation is required or claimed. Normal app workers still need valid OpenAI credits for a new real analysis; tests do not.

## Remaining limitations and unverified work

- No in-app browser was available (browser list empty), so visual layout, keyboard/screen-reader behavior and real-browser polling are unverified. EJS rendering and script branches are covered programmatically. There is no claim of an accessibility audit.
- Docker deployment and native PostgreSQL multi-connection concurrency remain unverified in this environment. PGlite verifies SQL/RLS/transactions but is not a native concurrent-load test. The UI list shows the latest 100 analyses and questionnaire history 50 versions; verbatims have pagination, not search/sort or a virtualized table.
- API credits remain unavailable. No Phase 6 live calls or live quality claims. Existing deterministic benchmark scores are unchanged, not rebranded as live results: theme precision 68.93%, recall 68.13%, sentiment accuracy 64.67%; three recommendations, five triggered scopes against nine expected, four misses. Missing Personalisation/Trust, merged clusters and Support evidence losses still constrain results. UI warnings and the full rule audit expose limits; frontend work cannot recover missed themes.
- Failed/queued recommendation runs require following their status link; combined Results does not itself poll the recommendation panel. Manual refresh/navigation always reads persisted state. Network errors during polling stop automatic refresh and explain the manual option.
- Exports and filters reverify bounded MVP source data on each request; large-scale streaming/export performance is not benchmarked. CSV evidence is nested JSON, rather than a separate spreadsheet tab per entity. Exact original quotes remain subject to Phase 5 fail-closed safeguards.
- No new account management, Phase 7 functionality, deployment or commit/push performed.

# Everwell — survey insights MVP

Node.js 24 + Express modular monolith, EJS pages, PostgreSQL + pgvector, PostgreSQL-backed sessions and a separate queue worker. The configured Neon database is PostgreSQL 18.7; historical PostgreSQL 17 validation is separate. Analysis uses free local Ollama through the existing provider interface.

## Current status (20 December 2026)

Latest closeout (21 December 2026): [final MVP acceptance matrix, verified results and remaining blockers](docs/completion/final-mvp-acceptance.md); [proposed GitHub checkpoint inventory](docs/completion/final-mvp-checkpoint.md). Product acceptance remains blocked by analytical-quality evidence. No deployment, commit or push has been performed in this closeout.

Local Qwen/Nomic activation passed real upload-to-analysis-to-verified-export on disposable QA. The worker uses `qwen2.5:7b-instruct` and `nomic-embed-text:latest` with 768-dimensional vectors. No paid API or Docker is needed for this configured Windows host. Start with [the active Ollama setup](docs/OLLAMA_SETUP.md) and [Neon connection architecture](docs/NEON_SETUP.md); do not rerun migrations or seeds on an existing configured database.

**MVP acceptance is incomplete.** The historical reviewed 300-row Ollama evaluation re-scores to 72.67% sentiment accuracy, below the approved 85% target. Theme precision is 100%, recall 98.25% on repetitive in-sample synthetic text; this is not held-out certification. A later full 1,000-row warm-cache analysis completed in 53m 46.5s with all source respondents retained; JSON/CSV checks passed separately after fresh-login recovery from the long-running harness failure. A positive live recommendation and low-sample control passed on synthetic QA. A frozen thirty-example classifier probe scored 30/30, but ten samples per category, unreviewed synthetic labels and the unresolved historical personalisation failure leave sentiment acceptance open. Permanent repository Playwright/Chromium QA now covers the six screens independently of the host in-app browser: 30 passed, zero failed and two intentional duplicate-write skips across desktop/narrow projects. Vercel deployment has not started.

Targeted fixes provide latest completed results per survey, separate Coverage and uncertainty, saved-context/evidence navigation, reserved scope protection and the approved Viewer boundary. See [the non-browser continuation report](docs/completion/mvp-acceptance-continuation.md) for exact tests, measurements, remaining gates and evidence limits; [earlier phased results](docs/completion/mvp-free-ollama-progress.md) remain available. Historical reports remain available and are not silently upgraded to current passes.

Browser testing: [setup, explicit QA safety configuration and commands](docs/BROWSER_QA.md); [actual screenshots, downloads and execution results](docs/completion/playwright-browser-qa-report.md). Run `npm run test:e2e` only after its read-only QA identity/role/queue checks succeed. The framework reuses completed model results and does not run hosted migrations or expensive inference for page rendering.

For regression tests, prevent dotenv from selecting the hosted QA URL: use the explicit empty-dotenv lane in [setup](docs/NEON_SETUP.md). Plain `npm test` with a configured `TEST_DATABASE_URL` can write to that target and reprovision test-role passwords. Use only a positively identified disposable environment for native suites.

## Free local analysis — Ollama (step 1)

New `.env.example` and Compose defaults select `LLM_PROVIDER=ollama`, `qwen2.5:7b-instruct` and `nomic-embed-text` (768 dimensions). Install [Ollama](https://ollama.com/download), disable its cloud features, and pull the models as described in [the local setup guide](docs/LOCAL_PROVIDER.md). There is no API fee, credential requirement or automatic paid/mock fallback. Model downloads need internet access and local disk space; inference uses your hardware.

For native Node, use `OLLAMA_BASE_URL=http://localhost:11434`. Compose uses the separate `OLLAMA_DOCKER_BASE_URL=http://ollama:11434` with its optional `ollama` profile, or `http://host.docker.internal:11434` for Ollama on the host. Start Ollama and pull both models before starting a new analysis. The configured database already has migration 007 and accepts 768-dimensional vectors. Do not rerun setup/migrations for provider activation. Fresh provisioning requires a separately approved target.

The application worker and live evaluation CLI support Ollama. The published baseline has user-confirmed mappings and saved live scores. C01 is a separate, unmeasured cluster-merge preview with confirmed mapping; it is not active in normal runtime. See [local evaluation](docs/LOCAL_EVALUATION.md), [current progress](docs/PROGRESS.md) and [the experiment ledger](docs/DISCOVERY_EXPERIMENTS.md).

## Evaluate the saved baseline safely

The committed scored baseline uses classification prompt `everwell-analysis-v3-classification`, label prompt `everwell-analysis-v2-labels`, policy `id-complete-v2-split` and algorithm `sentence-centroid-cosine-v1`. Local defaults are batch 5, temperature 0, seed 42, context 8192, output cap 4096 and a 240-second timeout. C01's v2 merge algorithm/v4 classification contract is opt-in only; its mapping was confirmed, but its partial live classification was stopped unscored.

From a fresh clone, these commands use committed artifacts and make no model calls:

~~~powershell
npm ci
$env:LLM_PROVIDER='ollama'
npm run evaluate -- --score
node scripts/generate-results.js
node --test --test-concurrency=1 tests/*.test.js
~~~

Scoring the existing baseline is permitted by its saved user-confirmed alignment. New analyses need their own review. To generate a **new** 300-row live run:

~~~powershell
$env:LLM_PROVIDER='ollama'
$env:CLASSIFICATION_BATCH_SIZE='5'
$env:OLLAMA_TIMEOUT_MS='240000'
npm run evaluate -- --live --max-seconds=14400
~~~

This changes the latest-run manifest and creates a new unreviewed alignment template. Keep the existing baseline if you only want to inspect its results. CPU execution may take hours; the saved 117.34-minute run reused validated cache and is not a fresh performance benchmark. No mock or paid-provider fallback occurs.

A clean-checkout integration test verifies baseline scoring/report generation with no private cache, credentials or reachable model server. Private `tmp/` caches and `evaluation/diagnostics/` raw captures are intentionally excluded from Git. Cache-dependent commands such as `analyse-scored-errors.js` and `prepare-merge-experiment.js` require the original local cache; a fresh clone should read their committed reports/previews, or create a separate new live run first. Do not rerun previews expecting private cache files to have been published.

## Scope and assumptions

Phase 1 began from an empty repository. Phase 2 uses the supplied **Everwell MVP Plan (2-Week Technical-Depth Build)** PDF as its source of truth, with the user's approved decisions. The current entities are companies, users, documents/chunks, jobs, audit events, sessions, surveys and responses. See [decisions and validation policies](docs/DECISIONS.md) for the PDF reference, approved choices, field contracts, generation definitions and provider selection.

Working MVP screens: login, versioned company questionnaire, CSV upload/mapping/validation, analyses list/status, combined verified Results, and filtered original-source Verbatims. Results include gaps, recommendation hypotheses, the full rule audit and authorized JSON/CSV exports. Existing document drafts, jobs and Admin-only user directory remain under Foundation tools. Account administration and password recovery remain outside this work. Phase 7 has not started.

## Phase 6: frontend workflow and verified exports

For an existing configured installation, preserve `.env` and all volumes:

```sh
npm ci
npm test
npm run test:phase6
docker compose up --build -d
docker compose logs app worker migrate
```

The migration service applies all pending migrations, including `006_questionnaire_versions.sql`, `007_embedding_dimensions.sql` and restricted-role grants. These additive migrations preserve saved questionnaire versions and existing vector-cache rows without resetting data. First-time users should follow the Docker setup below and run the existing seed profile. Local Node setup uses `npm run db:setup`, `npm run db:seed`, `npm start` and `npm run worker` with the configured owner/app/worker URLs.

1. Log in at http://localhost:3000/login using the company slug and seeded account below. Admin can save company context under **Questionnaire**; Analyst can read it; Viewer reads results. Company profile and goals are required. Optional playbook-area declarations support evidence comparisons without becoming verified company facts.
2. Changes append a questionnaire version. Unchanged/double submissions reuse the version. A stale edit shows a conflict and retains the draft; reload and merge before saving. Existing analyses retain their starting version.
3. Open **Upload & mapping**, upload `examples/synthetic-survey.csv` with reference year 2026, confirm mapped fields, and inspect errors, duplicate counts, generation segmentation and low-sample warnings. Invalid datasets cannot start analysis. Correct a job-linked survey by uploading a new file.
4. Start analysis from the ready validation report. **Analyses & results** lists persisted runs, creation times, progress and failures. Status pages poll while queued/running and offer manual Refresh. Identical data/context/configuration submissions reuse the run. Admin/Analyst can retry failed jobs after correcting their cause.
5. Open **Results** after completion. Generate the separate gaps/recommendation run and follow its status link. Only verified completed findings appear; no partial recommendations are displayed. The full rule audit includes blocked triggers and reasons. Missing themes can still limit recommendations.
6. Follow theme, generation or source-quote links to **Verbatims**. Filters combine theme, generation and sentiment; pages contain 50 responses. Selected-theme sentiment uses that association; otherwise it uses overall sentiment. Original mapped text/likes/dislikes cells are escaped and shown alongside evidence; unmapped columns and private upload paths are excluded.
7. Download **Export verified JSON** or **Export verified CSV** from Results. All roles can read/export only their company's completed verified results. Endpoints: `GET /analyses/:id/export?format=json` or `format=csv`. JSON includes method/configuration, theme statistics, source IDs, original mapped response fields, verified quotes and completed recommendation evidence/hypothesis labels. CSV uses typed rows (`method`, `sentiment_total`, `theme`, `segment`, `gap`, `rule_audit`, `recommendation`, `verbatim`) with nested evidence in JSON cells. Spreadsheet-dangerous flat text cells receive an apostrophe; nested JSON and JSON downloads preserve original strings.

No API credits are needed for tests. The normal application worker uses the provider saved with the analysis, including configured Ollama for new local runs. It never silently substitutes fixture results or another provider after failure. Deterministic providers are injected only in tests/evaluation. [Phase 6 report](docs/PHASE6_REPORT.md) lists its original coverage and limitations.

## Phase 5: verification, security and repeatable evaluation

```sh
npm ci
npm test
npm run test:phase5
npm run evaluate:phase5
```

These checks require no API credits. The evaluation reruns the existing 300-response synthetic dataset using the explicit deterministic fixture and the unchanged playbook/truth labels. It writes `evaluation/phase5-deterministic-metrics.json` and a separate `evaluation/phase5-live-status.json`. The first contains theme precision/recall, sentiment accuracy, rule-trigger coverage/misses, source/numeric verification results, complete error respondent IDs and adversarial protocol checks. The second keeps live quality/injection resistance explicitly null/unverified. No Phase 5 live requests are made.

For the configured Docker environment, retain existing volumes and apply the additive migration/role grants:

```sh
docker compose up --build -d
docker compose logs app worker migrate
```

`005_verification.sql` adds source-survey and original-quote guards on normalized analysis rows. Existing rows are preserved. The application additionally recomputes counts, sentiment totals, shares, generation samples/flags and evidence references at the publication boundary. Completed analysis/recommendation reads validate stored JSON against source data and normalized rows. Survey validation-report reads reparse the private original CSV, verify SHA-256 and compare persisted reports/responses/statistics. Invalid or altered claims return a safe verification error instead of a partial page.

Quotes must be exact substrings of both cleaned responses and an original CSV cell. Joined-field or Unicode-normalized excerpts that are not literally present in a source cell fail closed. Invalid model output is not published; eligible failures retry, and invalid cached outputs regenerate and replace their cache entry. The new analysis `verificationVersion`/`securityVersion` parameters give current runs a distinct identity without deleting older history. If a legacy completed result fails verification, start a new run from its ready survey; no automatic paid regeneration occurs on a page read.

Source text and questionnaire/context remain untrusted. Provider requests use one user-data JSON block with fixed boundaries/escaping; application instructions, model/schema choices and credentials are separate. No tools are supplied; unexpected tool-operation outputs are rejected. Strict schemas reject extra numerical fields, invented IDs/quotes and unsupported claim patterns. Credentials never enter model prompts or result parameters. Theme labels/descriptions remain model **interpretations**, not independently verified business facts.

Logs retain structured method/status/error-code diagnostics but drop raw error messages, stacks, database details/queries, bodies, cookies and Authorization headers. Request URLs/query strings are not logged. Only branded, sanitized domain errors reach users; arbitrary SDK/database error messages cannot become frontend/worker failure text merely by carrying a `status` field. Native PostgreSQL multi-session concurrency and Docker runtime still require verification on a host with those services.

The adversarial harness measures **deterministic protocol/schema/source checks**, not semantic robustness of GPT-5.4 mini. Passing mocks cannot prove that a live model will ignore every instruction-like payload. [Phase 5 report](docs/PHASE5_REPORT.md) details fixed vulnerabilities, exact test coverage, metrics and limitations. Do not interpret verified quote/count provenance as proof that a model assigned the correct topic or sentiment.

## Phase 4: gaps and recommendation hypotheses

```sh
npm ci
npm test
npm run test:phase4
npm run evaluate:phase4
docker compose up --build -d
```

The new additive migration and role grants run through the existing `db:setup` service. Retain your database/upload volumes. From an existing **completed** analysis, Admin/Analyst can choose **Generate gaps and recommendation hypotheses**; follow the new run's status page. Viewer can read own-company recommendations. No Phase 3 rerun or API call is needed. Failed runs support explicit retry; transient failures have the same three-attempt worker policy. Identical source/playbook submissions reuse the run.

Endpoints: `POST /analyses/:id/recommendations`, `GET /recommendations/:id`, `POST /recommendations/:id/retry`, using existing sessions, roles, CSRF and tenant isolation. Recommendation output is shown only after atomic publication. Completed source analysis, model/prompt/configuration, original questionnaire version and full rule snapshot remain referenced.

Edit `config/playbook.v1.json` and bump its `version` to change conditions/wording for new runs. Local `PLAYBOOK_PATH` can select another validated six-rule JSON; Compose uses `/app/config/playbook.v1.json` from the built image. Existing runs retain their policy snapshot. Defaults are minimum sample 10 (or the survey's higher low-sample threshold), three eligible respondents, 10% within-scope share, two distinct source quotes and 50% topic purity. Pricing must uniquely exceed every other discovered negative topic. Unknown is included overall but never receives a generation conclusion.

Rules require a matching **discovered theme**, a matching original source quote and eligible sentiment. They never treat a broad merged cluster count as a narrower complaint count. Complaint rules require negative sentiment; personalisation needs accept negative/neutral; valued trust/service accepts positive/neutral. Literal matching is conservative and may miss paraphrases or mixed/incorrectly classified sentiment. Shared UI/usability actions are deduplicated; declared conflicts use a deterministic, explained priority. Wording is a separate template provider, with no model-generated facts or statistics.

Questionnaire comparisons accept optional structured context:

```json
{
  "areas": {
    "ui_clutter": {
      "expectation": "strong",
      "statement": "The UI is a declared strength.",
      "targetComplaintShare": 0.1
    }
  }
}
```

Area keys are the six rule IDs from the playbook. Expectations are `strong`, `improve` or `not_offered`; targets are fractions in [0,1]. Existing arbitrary text context can be cited by JSON pointer when it mentions a topic, but the engine does not infer company strengths/availability from free text. No context -> uncertainty; no supported theme -> coverage hypothesis, never proof of a missing capability. Every recommendation remains a hypothesis even if the supporting survey gap is evidence-backed.

`npm run evaluate:phase4` runs the existing 300-row CSV through the deterministic Phase 3 fixture and the real Phase 4 engine, using an explicitly synthetic versioned questionnaire. It reads ground truth only afterward, requires no credits, and saves separate `evaluation/phase4-deterministic-*.json` artifacts. [Phase 4 report](docs/PHASE4_REPORT.md) records actual trigger counts, missed triggers, evidence coverage, false-positive examples and limits. Live end-to-end recommendation quality remains unverified; the scored Ollama baseline above covers core themes/sentiment. Phase 4 does not mask the Phase 3 fixture's missing Personalisation/Trust themes.

## Phase 3 run and evaluate

Keep existing database/upload volumes and `.env` secrets. Add the analysis variables from `.env.example`. Ollama requires no API key. If explicitly selecting OpenAI, put `OPENAI_API_KEY` only in the private `.env`/worker environment. Compose passes it only to the worker. No key enters frontend templates, prompts, result metadata or source control.

```sh
npm ci
npm test
npm run evaluate -- --deterministic --fresh
docker compose up --build -d
```

Open a **ready** survey's validation report, choose **Start background analysis**, and refresh the linked analysis page. Admin and Analyst may start/retry; Viewer may read their own company's results. The worker records status/progress, model IDs, prompt version, configuration and optional questionnaire snapshot. Identical submissions reuse the existing run. Failed runs have an explicit retry button after configuration/credit issues are resolved.

The deterministic benchmark uses only the canned provider in `tests/fixtures/analysis-provider.js` and makes no API calls. Its scores test pipeline/evaluator mechanics and are **not live AI quality**. Saved output and measured precision/recall are in `evaluation/phase3-deterministic-analysis.json` and `evaluation/phase3-deterministic-metrics.json`. See [Phase 3 completion report](docs/PHASE3_REPORT.md) for results, limits and exact file inventory.

**Optional OpenAI evaluation (separate from the completed local baseline):** this account's recorded OpenAI run was blocked by exhausted credits and remains unverified. Only use this route when you deliberately select OpenAI and configure credentials privately. The local workflow above needs no credits.

~~~powershell
$env:LLM_PROVIDER='openai'
npm run evaluate -- --live
~~~

The OpenAI route uses `evaluation/theme-alignment.template.json` and a user-confirmed `evaluation/theme-alignment.json`; Ollama uses its separate model/date-specific files. Review the correct run's clusters against the planted categories, using null for unmatched themes. Set reviewed=true only after actual confirmation, then score using the same explicit provider:

~~~powershell
$env:LLM_PROVIDER='openai'
npm run evaluate -- --score
~~~

The alignment is bound to the exact result hash; several clusters may map to one truth category, with respondents deduplicated when scoring. Missing categories count as false negatives. `--fresh` bypasses evaluation caches; use it only when you intend to regenerate results. Synthetic fixture evaluation is never automatically substituted for a failed live run.

Phase 3-only tests: `npm run test:phase3`. API integration tests use mocked HTTP responses; database/worker tests use PGlite with actual SQL, tenant policies and injected deterministic providers. Native PostgreSQL multi-session advisory-lock contention and Docker execution remain unverified here.

Analysis configuration (snapshotted at enqueue):

| Variable | Default |
| --- | --- |
| `OPENAI_LLM_MODEL` | `gpt-5.4-mini` |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` |
| `EMBEDDING_BATCH_SIZE` | `32` unique sentence/chunk texts |
| `CLASSIFICATION_BATCH_SIZE` | `10` responses |
| `CLUSTER_SIMILARITY_THRESHOLD` | `0.78` cosine |
| `MIN_CLUSTER_RESPONDENTS` | `2` distinct respondents |
| `MAX_THEMES` | `20` |
| `OPENAI_TIMEOUT_MS` | `60000` |

The table records OpenAI defaults. The local configuration instead selects the models/settings above. `EMBEDDING_DIMENSIONS` defaults to 768 for Ollama and 1,536 for OpenAI; the configured model must return exactly that size. The additive cache migration supports dimensions 1–4,096 without changing document-chunk vectors. Cache keys include provider/model/dimensions/content, and LLM keys additionally include protocol/options/prompt/schema/context/input. Caches are tenant-specific. Sentence units remain capped at 1,500 characters, eight per response, and response text at 6,000 characters; omissions/truncation are reported. Empty/short responses receive neutral/unassigned results by policy. No generation labels/ages are sent for classification.

## Phase 2 quick start and verification

For an existing configured installation, keep your `.env` secrets and database volume. Add the Phase 2 variables from `.env.example` if you want to override their defaults. Then:

```sh
npm ci
npm test
npm run demo:generate
docker compose up --build -d
docker compose --profile tools run --rm seed
docker compose logs app worker migrate
```

For first-time setup, follow the Docker section below to create `.env` before the Compose commands. `migrate` applies the new migration and grants without resetting Phase 1 data. `seed` leaves existing accounts unchanged. Both database and private uploads have persistent named volumes.

1. Open http://localhost:3000/login and log in as Admin or Analyst (`everwell-demo` and the seeded email/password below).
2. Open **Survey uploads**, upload `examples/synthetic-survey.csv`, and use age reference year **2026**.
3. Default matching column names are selected. Confirm respondent ID, birth year, region, rating, likes, dislikes and text, then choose **Validate and save responses**.
4. The report should show **ready**, 300 accepted respondents, zero errors, and warnings for intentionally missing optional values and instruction-like source text. Generation sample sizes: Gen Z 120, Millennials 100, Gen X 75, Boomers 3, Unknown 2. Boomers and Unknown are low sample under the default threshold of 10.
5. Try a conflicting duplicate ID or blank response in a copy of the CSV. The report must show **invalid**, zero accepted responses, no statistics and **Analysis blocked**. Broken CSV structure/encoding fails at upload with an immediate error. A different company's account cannot open the first company's mapping or report URLs. Viewers cannot upload, map or access ingestion reports.

Phase 2-only checks:

```sh
npm run test:phase2
```

Survey HTTP endpoints (server-rendered forms): `GET /surveys`, `POST /surveys` (multipart field `file`, `_csrf`, optional `reference_year`), `GET /surveys/:id/mapping`, `POST /surveys/:id/mapping` (fields `map_respondent_id`, `map_age`, `map_birth_year`, `map_region`, `map_rating`, `map_likes`, `map_dislikes`, `map_text`, plus `_csrf`), and `GET /surveys/:id/validation`. Analysis endpoints: `GET/POST /analyses`, `GET /analyses/:id`, `POST /analyses/:id/retry`. All mutations require CSRF; analysis start takes `survey_id` and checks persisted readiness and tenant scope.

| Environment variable | Default | Meaning |
| --- | --- | --- |
| `LOW_SAMPLE_THRESHOLD` | `10` | Flag each segment/overall sample when n is strictly below this value |
| `CSV_MAX_FILE_BYTES` | `10485760` | Maximum file size (10 MiB) |
| `CSV_MAX_ROWS` | `10000` | Maximum data records, excluding header |
| `CSV_MAX_COLUMNS` | `100` | Maximum columns |
| `CSV_MAX_CELL_CHARS` | `10000` | Maximum characters per cell |
| `UPLOAD_DIR` | `./uploads` | Private local directory; Compose fixes this to its upload volume |
| `GENERATION_BANDS_JSON` | approved bands | Optional JSON array of `{name,minYear,maxYear}`; null maxYear means open-ended |

Settings and age reference year are snapshotted per survey, so later environment changes affect new uploads only. UTF-8 with optional BOM is supported; Excel workbooks, UTF-16, semicolon delimiters and automatic language detection are not. English survey content is assumed; Unicode accents and emoji remain valid UTF-8. Shares are respondent fractions; the page formats them as percentages. No significance claims are inferred from the low-sample flag.

## Docker setup (recommended)

Install Docker with Compose, then from this directory:

```powershell
Copy-Item .env.example .env
node -e "const c=require('node:crypto'); for(const k of ['POSTGRES_PASSWORD','APP_DATABASE_PASSWORD','WORKER_DATABASE_PASSWORD','SESSION_SECRET','SEED_PASSWORD']) console.log(k+'='+c.randomBytes(32).toString('hex'))"
```

Put the generated values into `.env`. Use hex passwords for the three database roles so they are safe in connection URLs. `DATABASE_URL` is ignored by Compose; for local CLI access set it to `postgres://everwell:<POSTGRES_PASSWORD>@localhost:5432/everwell`.

Choose **one** Ollama connection mode before starting the application.

**Existing Ollama on this Windows host:** set these values in your private `.env`, keeping database/session secrets:

~~~dotenv
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_DOCKER_BASE_URL=http://host.docker.internal:11434
~~~

Verify the host service over HTTP (the Ollama CLI need not be on PATH):

~~~powershell
Invoke-RestMethod http://localhost:11434/api/version
Invoke-RestMethod http://localhost:11434/api/tags
~~~

Both configured models must already be installed. Containers use the Docker origin, not their own localhost. Host Ollama must accept connections from Docker; if host networking/firewall prevents that, use the container mode below.

**Ollama in Docker instead:** set `OLLAMA_DOCKER_BASE_URL=http://ollama:11434`. Stop a host service using port 11434 before starting this alternative. The optional service is not started by plain `docker compose up`:

~~~sh
docker compose --profile ollama up -d ollama
docker compose exec ollama ollama pull qwen2.5:7b-instruct
docker compose exec ollama ollama pull nomic-embed-text
~~~

Models installed on the host are not automatically installed in the container's separate persistent model volume. No GPU is requested by this basic profile. See [LOCAL_PROVIDER.md](docs/LOCAL_PROVIDER.md) for cloud-disable/service settings.

After either model connection is ready, start and seed the application:

~~~sh
docker compose up --build -d
docker compose --profile tools run --rm seed
docker compose logs app worker migrate
~~~

The shorter Compose commands in the phase-specific sections assume you have already selected and prepared one of these modes.

Open http://localhost:3000. Migrations and restricted database role provisioning run before the app and worker start. `/health` checks database connectivity.

Seeded companies: `everwell-demo` and `second-demo`. Each has:

| Email | Role |
| --- | --- |
| admin@everwell.local | Admin |
| analyst@everwell.local | Analyst |
| viewer@everwell.local | Viewer |

All six accounts use your `SEED_PASSWORD`. Seed is repeatable: it does not reset existing passwords or roles. Demo accounts are for local evaluation only.

```sh
docker compose down
```

This keeps the PostgreSQL volume. Do not delete that volume unless you intend to erase the database.

## Local Node development

Requires Node.js 24 and a running PostgreSQL 17 server with pgvector. Docker can supply just the database:

```sh
npm ci
docker compose up -d db
```

Set `.env` `DATABASE_URL` to the owner connection URL described above, then:

```sh
npm run db:setup
npm run db:seed
```

Change `.env` `DATABASE_URL` to `postgres://everwell_app:<APP_DATABASE_PASSWORD>@localhost:5432/everwell` and run `npm run dev`. In a second terminal set `DATABASE_URL` to `postgres://everwell_worker:<WORKER_DATABASE_PASSWORD>@localhost:5432/everwell` and run `npm run worker`. Environment variables override `.env`. Use the owner URL only for migration, role provisioning and seed commands.

## Tests

```sh
npm ci
npm test
```

Tests need no Docker: Supertest checks authentication, CSRF, session fixation/expiry/logout, roles, escaped content and cross-tenant requests. Integration suites use embedded PostgreSQL (PGlite) with pgvector, actual migrations, restricted roles, repositories, PostgreSQL sessions and the worker. They verify database RLS, tenant-safe foreign keys, transaction context cleanup, queue completion and end-to-end survey ingestion. Phase 2 covers malformed CSVs, encoding, required/optional values, exact/conflicting duplicates, all generation boundaries, deterministic hand-counted stats, 10,000-row parsing/persistence, upload limits, instruction-like source data, repeatable remapping, and both analysis readiness gates. PGlite is a test-only dependency; production always uses PostgreSQL over `pg`.

To repeat the same integration suite against native PostgreSQL, set `TEST_DATABASE_URL` to a **dedicated disposable pgvector database with a superuser owner** and run `npm test`. It creates test data and provisions cluster roles; never point it at a shared or production database. Embedded tests do not verify native multi-connection queue contention or the Docker image itself.

## Structure

```text
src/
  app.js, server.js, config.js, db.js, logger.js
  routes/          HTTP handlers and navigation
  services/        Authentication and document validation
  repositories/    Parameterized tenant-scoped SQL
  ingestion/       Bounded CSV parsing, validation, segmentation and statistics
  analysis/        Units, provider, schemas, clustering, engine, stats, evaluation
  middleware/      Authentication, role checks, CSRF, ID validation
  views/           EJS pages and shared navigation
  worker/          Queue claim and job execution loop
migrations/        Ordered transactional SQL migrations
scripts/           Migration runner, database roles, seed
tests/             HTTP security and database integration tests
examples/          Deterministic synthetic CSV and separate planted-theme truth
docs/              Approved decisions, provider reasoning and validation policies
evaluation/        Explicitly separated deterministic scores and live status
```

## Authorization and isolation

| Capability | Admin | Analyst | Viewer |
| --- | --- | --- | --- |
| Read own-company documents/jobs | Yes | Yes | Yes |
| Create text drafts / enqueue check | Yes | Yes | No |
| Read own-company user directory | Yes | No | No |
| Access another company | No | No | No |
| Upload/map surveys and inspect validation | Yes | Yes | No |
| Start/retry analysis | Yes | Yes | No |
| Read own-company analysis results | Yes | Yes | Yes |
| Edit questionnaire / read questionnaire | Yes / Yes | No / Yes | No / No |
| Read original mapped verbatims and export verified results | Yes | Yes | Yes |

Company scope comes from the authenticated user, never request input. Each tenant repository operation begins a transaction and sets a transaction-local tenant context. Queries also contain explicit company predicates. PostgreSQL forces row-level security on tenant tables. Composite foreign keys stop cross-company author/document references. There is no global application Admin.

The owner connection creates extensions/schema and seeds accounts. Runtime app and worker roles are not superusers and cannot bypass RLS. Both processes refuse to start with a superuser or RLS-bypass connection. Only the worker can execute the security-definer queue claim function. Its cross-company access is limited to claiming jobs; subsequent processing uses the claimed job's tenant context. Do not run the app with the owner URL.

Passwords are bcrypt hashes (cost 12). Login uses a company slug plus email, generic failures, equal-cost unknown-account checks and IP rate limiting. Sessions are server-side in PostgreSQL, rotate on login, expire after 30 minutes idle / 12 hours absolute, and are destroyed on logout. User activity and role are reloaded per request. Forms have session-bound CSRF tokens; EJS escapes output; Helmet sets security headers. The initial in-process login limiter is suitable for one app instance; multiple replicas require shared rate limiting.

Structured JSON logs go to stdout, without request bodies or session cookies. `LOG_LEVEL` controls verbosity. For HTTPS deployment set `COOKIE_SECURE=true`; behind one trusted reverse proxy set `TRUST_PROXY=true`. Compose binds ports to localhost and defaults to HTTP cookies for local use. Termination signals close the server/pool and stop worker polling.

## Queue and remaining pipeline

Claims use `FOR UPDATE SKIP LOCKED`. A five-minute lease allows abandoned jobs to be reclaimed. Analysis checkpoints renew the lease, with a bounded timeout on each API call. A session advisory lock prevents simultaneous execution of the same analysis job; ownership tokens fence every worker mutation. Database transactions stay short and close before API requests. Publication is atomic. Transient failures retry up to three executions with backoff; exhausted credits/authentication/refusals are terminal and can be retried explicitly after correction. Delivery/provider calls are not claimed to be exactly-once across crashes.

Only valid surveys pass the readiness guard and database gate for survey-linked jobs. Remapping a job-linked survey is blocked. CSV processing is bounded synchronous validation for this 10,000-row MVP; **analysis** runs only in the background worker. Normalized analysis/theme/response tables retain source memberships and exact verified evidence; counts, shares, sentiment totals and generation sample sizes come from backend code. Low-sample segments display flags without segment-level interpretations.

OpenAI integration uses server-side `fetch`, strict JSON schemas, `store:false`, no tools, and untrusted source/context supplied as data. Labels cannot contain numeric claims; classifications must cover exactly the submitted IDs and reference only candidate themes. Evidence must be an exact substring of the stored cleaned response. This enforces provenance, not semantic correctness. Versioned questionnaire rows are snapshotted in LLM requests; the Phase 6 Admin editor appends versions without changing past analyses. Original-CSV-cell checks and deterministic publication safeguards remain enforced. See [analysis contracts](docs/ANALYSIS_CONTRACTS.md) and [Phase 4 contracts](docs/PHASE4_CONTRACTS.md).

Public-review conversion (no model/API calls): [dataset options, mappings and commands](docs/PUBLIC_DATA.md). Public-data analysis remains waiting for a supplied dataset. Generate the current saved-artifact write-up with `node scripts/generate-results.js`; it never fills alignment mappings or fabricates missing metrics.

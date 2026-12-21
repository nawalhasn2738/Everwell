# QA credential separation and revised checkpoint

21 December 2026, Asia/Karachi. Branch `main`. Implements the explicitly approved credential-workflow separation. No staging, commit, push, deployment, hosted connection, hosted write, credential rotation or persistent database setup occurred.

## Findings and correction

The former reusable role passwords were not PGlite-only: both database and ingestion integration tests selected native PostgreSQL when `TEST_DATABASE_URL` was present and passed the literals to role provisioning. The QA helper parsed those literals from test source; four maintained verification scripts and Playwright used that helper, while the local-QA script duplicated the extraction. Browser-report privacy processing also parsed test source. Historical successful QA connections establish prior hosted use; current validity was not checked. Other embedded-only integration files also used fixed role passwords, so all seven provisioning test files now use the same process-local generation policy.

Embedded test credentials are independent random 32-byte values, generated inside the test process, never borrowed from environment credentials, logged or written to a credential file. PostgreSQL role storage exists only inside the ephemeral PGlite instance. All role privilege, RLS, queue, source, publication and HTTP assertions remain intact.

Native setup-capable tests retain their existing migration/provisioning behavior only when deliberately run against an explicitly disposable target. They now require independent private `TEST_APP_DATABASE_PASSWORD` and `TEST_WORKER_DATABASE_PASSWORD`, validated before opening the pool, with no production/QA/default fallback. This refactor did not execute that path or authorize future hosted provisioning.

QA scripts use only explicitly supplied existing-role `OLLAMA_QA_APP_PASSWORD` and `OLLAMA_QA_WORKER_PASSWORD`. The helper neither invents branch identity nor extracts, generates or provisions native credentials. The obsolete CLI reuse flag is rejected. Playwright fails closed if a private configuration still enables the obsolete reuse setting. No private file was edited: an operator must provide the existing private credentials and disable that setting before future separately authorized QA execution. This may intentionally block the old local setup until its owner updates it.

Report redaction now reads configured private values only. An optional private `E2E_REPORT_REDACTION_VALUES` JSON array supports reviewing historical artifacts without embedding old secrets in source. Existing report outcomes/artifacts were not rewritten. Ignored historical runner wrappers beneath `tmp/` are preserved, excluded from the checkpoint and are not supported execution entrypoints; old source-extraction wrappers cannot recover credentials from the corrected tests. Use the maintained scripts with explicit credentials.

## Files affected in this refactor

| Files | Reason |
| --- | --- |
| `scripts/lib/existing-qa.js` | Require independent explicit QA credentials; remove test-source parsing and implicit branch default; reject legacy reuse |
| `scripts/verify-qa-target.js`, `scripts/verify-ollama.js`, `scripts/inspect-qa-acceptance.js`, `scripts/verify-completed-qa-export.js` | Use explicit-credential helper and reject obsolete CLI flag before connections |
| `scripts/mvp-local-qa.js` | Replace independent test-source extraction with the same explicit-credential helper |
| `scripts/lib/e2e-report-privacy.mjs` | Remove source parsing; support explicit private historical redaction values and injectable local test inputs |
| `tests/e2e/lib/environment.mjs`, `tests/e2e/qa.example.json` | Remove reuse from public config; reject enabled obsolete private setting before any pool creation |
| `tests/fixtures/database-credentials.js` (new) | Generate embedded passwords; require separate explicit native setup passwords |
| `tests/database.test.js`, `tests/ingestion-http.test.js` | Select explicit native credentials or random embedded credentials before opening pools; preserve existing assertions |
| `tests/analysis-http.test.js`, `tests/frontend-http.test.js`, `tests/ollama-database.test.js`, `tests/recommendations-http.test.js`, `tests/security-http.test.js` | Replace other embedded fixed role passwords with process-local generation |
| `tests/qa-credentials.test.js` (new), `tests/e2e-report-privacy.test.js` | Regression coverage for separation, missing/partial/shared credentials, no production fallback, no mutation, legacy rejection and private-only redaction |
| `docs/BROWSER_QA.md`, `docs/NEON_SETUP.md`, `docs/OLLAMA_SETUP.md` | Update maintained setup instructions; distinguish native setup from existing-role QA; document obsolete config and redaction |
| This report (new) | Record actual verification, limits and complete revised checkpoint inventory |

## Verification actually executed

All test processes selected a deliberately nonexistent dotenv path and removed inherited `TEST_DATABASE_URL`, `DATABASE_URL`, `APP_DATABASE_URL` and `WORKER_DATABASE_URL`. Test migration/seed/provisioning functions operated only inside disposable in-memory PGlite fixtures. No persistent PostgreSQL, Neon or old target was contacted.

| Check | Actual result |
| --- | --- |
| Database + ingestion integration, credential helper and privacy regressions | 30 passed, zero failed/skipped; 12.746 seconds |
| Analysis, frontend, Ollama database, recommendation and security HTTP embedded regressions | 51 passed, zero failed/skipped; 29.404 seconds |
| Syntax checks | 18 affected JavaScript/module files passed |
| `git diff --check` | Passed; Git reported only LF/CRLF normalization warnings |
| Targeted credential scan | All 388 tracked/proposed working files scanned; no former role-password literal, configured environment-secret value, credential-token/private-key pattern, or literal role-password provisioning call found |
| Preservation | All 38 baseline evaluation/benchmark/frozen-fixture and completion-report files retain their saved hashes |

Logs remain ignored locally: `tmp/credential-refactor-focused.log` and `tmp/credential-refactor-embedded-regressions.log`. No full `npm test`, build, browser suite or native suite was rerun. The older 435-pass/one-native-skip and 30-browser-pass/two-skip records are historical evidence, not fresh outcomes for this refactor. Hosted login with the new explicit-credential workflow is unverified by design. MVP certification and deployment-readiness blockers remain as documented previously.

Removing literals does not rotate hosted passwords, erase earlier commits or invalidate existing access. Treat prior hosted credentials as potentially active until a separately approved rotation. No claim is made that historical Git objects or every ignored artifact are free of them. Application login/session test constants are separate from database-role credentials.

## Revised checkpoint inventory

The original 123-file inventory remains preserved. Five previously unchanged tracked integration test files now join the proposed checkpoint: analysis HTTP, ingestion HTTP, Ollama database, recommendation HTTP and security HTTP. Two new helper/test files and this report add three new files. Revised total: **131 files — 44 modified tracked files and 87 new files**. Nothing is staged. The old checkpoint/acceptance reports remain unchanged as historical records; the exact revised list follows.

### Modified tracked files

- `.gitignore`
- `docs/TESTING.md`
- `package.json`
- `package-lock.json`
- `README.md`
- `scripts/lib/classification-resume.js`
- `scripts/roles.js`
- `src/analysis/classification.js`
- `src/analysis/classify-responses.js`
- `src/analysis/config.js`
- `src/analysis/engine.js`
- `src/analysis/ollama.js`
- `src/analysis/provider.js`
- `src/app.js`
- `src/config.js`
- `src/ingestion/config.js`
- `src/repositories/analyses.js`
- `src/routes/analyses.js`
- `src/routes/application.js`
- `src/routes/auth.js`
- `src/services/auth.js`
- `src/services/ingestion.js`
- `src/services/results.js`
- `src/views/analyses.ejs`
- `src/views/analysis.ejs`
- `src/views/login.ejs`
- `src/views/partials/header.ejs`
- `src/views/partials/recommendation-results.ejs`
- `src/worker/analysis.js`
- `src/worker/index.js`
- `tests/analysis-http.test.js`
- `tests/classification-split.test.js`
- `tests/database.test.js`
- `tests/frontend.test.js`
- `tests/frontend-http.test.js`
- `tests/ingestion.test.js`
- `tests/ingestion-http.test.js`
- `tests/local-evaluation.test.js`
- `tests/ollama.test.js`
- `tests/ollama-database.test.js`
- `tests/permissions.test.js`
- `tests/published-evaluation.test.js`
- `tests/recommendations-http.test.js`
- `tests/security-http.test.js`

### New files

- `docs/BROWSER_QA.md`
- `docs/completion/assessment-summary.md`
- `docs/completion/browser-qa-closeout-report.md`
- `docs/completion/browser-qa-evidence/runtime-discovery.json`
- `docs/completion/browser-qa-evidence/runtime-startup.json`
- `docs/completion/completion-roadmap.md`
- `docs/completion/final-mvp-acceptance.md`
- `docs/completion/final-mvp-browser-evidence.json`
- `docs/completion/final-mvp-checkpoint.md`
- `docs/completion/implementation-assessment.md`
- `docs/completion/mvp-acceptance-continuation.md`
- `docs/completion/mvp-acceptance-evidence/benchmark.json`
- `docs/completion/mvp-acceptance-evidence/heldout-sentiment.json`
- `docs/completion/mvp-acceptance-evidence/positive-live.json`
- `docs/completion/mvp-acceptance-evidence/sentiment-development-diagnostic.json`
- `docs/completion/mvp-acceptance-evidence/verification.json`
- `docs/completion/mvp-free-ollama-progress.md`
- `docs/completion/neon-integration-next-steps.md`
- `docs/completion/neon-integration-results.md`
- `docs/completion/ollama-1000-benchmark-plan.md`
- `docs/completion/ollama-activation-results.md`
- `docs/completion/phase-a-baseline-report.md`
- `docs/completion/phase-a-closeout-report.md`
- `docs/completion/phase-a-prompt-3-report.md`
- `docs/completion/phase-a-prompt-4-report.md`
- `docs/completion/playwright-browser-qa-report.md`
- `docs/completion/playwright-qa-evidence.json`
- `docs/completion/qa-credential-separation.md`
- `docs/completion/qa-criteria-matrix.md`
- `docs/NEON_SETUP.md`
- `docs/OLLAMA_SETUP.md`
- `evaluation/historical-sentiment-breakdown.json`
- `examples/benchmarks/ollama-1000/manifest.json`
- `examples/benchmarks/ollama-1000/planted-truth.json`
- `examples/benchmarks/ollama-1000/survey.csv`
- `examples/evaluation/heldout-sentiment-v1/manifest.json`
- `examples/evaluation/heldout-sentiment-v1/responses.json`
- `examples/evaluation/heldout-sentiment-v1/truth.json`
- `examples/evaluation/heldout-sentiment-v2/manifest.json`
- `examples/evaluation/heldout-sentiment-v2/protocol.json`
- `examples/evaluation/heldout-sentiment-v2/responses.json`
- `examples/evaluation/heldout-sentiment-v2/truth.json`
- `hello.ts`
- `neon.ts`
- `playwright.config.mjs`
- `scripts/build.js`
- `scripts/e2e-install.mjs`
- `scripts/e2e-privacy-reporter.mjs`
- `scripts/e2e-report.mjs`
- `scripts/e2e-run.mjs`
- `scripts/e2e-server.mjs`
- `scripts/evaluate-heldout-sentiment.js`
- `scripts/inspect-qa-acceptance.js`
- `scripts/lib/e2e-report-privacy.mjs`
- `scripts/lib/existing-qa.js`
- `scripts/lib/sentiment-evaluation.js`
- `scripts/mvp-local-qa.js`
- `scripts/score-saved-sentiment.js`
- `scripts/verify-completed-qa-export.js`
- `scripts/verify-mvp-http.js`
- `scripts/verify-neon.js`
- `scripts/verify-ollama.js`
- `scripts/verify-qa-target.js`
- `src/analysis/provenance.js`
- `src/neon/auth.js`
- `src/neon/routes.js`
- `src/neon/storage.js`
- `tests/acceptance-improvements.test.js`
- `tests/e2e/analyses.spec.mjs`
- `tests/e2e/lib/auth.mjs`
- `tests/e2e/lib/canary.mjs`
- `tests/e2e/lib/environment.mjs`
- `tests/e2e/lib/fixtures.mjs`
- `tests/e2e/lib/screens.mjs`
- `tests/e2e/login.spec.mjs`
- `tests/e2e/qa.example.json`
- `tests/e2e/questionnaire.spec.mjs`
- `tests/e2e/results.spec.mjs`
- `tests/e2e/smoke.spec.mjs`
- `tests/e2e/startup.spec.mjs`
- `tests/e2e/upload.spec.mjs`
- `tests/e2e/verbatims.spec.mjs`
- `tests/e2e-report-privacy.test.js`
- `tests/fixtures/database-credentials.js`
- `tests/neon-integration.test.js`
- `tests/qa-credentials.test.js`
- `tsconfig.json`

Approval remains required before any staging, commit or push. Deployment and hosted credential rotation are separate.

## Current completion verification ? 22 December 2026

Run `final-completion-topic-final` passed 32 browser tests, with two unchanged intentional narrow-project duplicate-write skips (34 configured; zero failures/flaky tests; 160.992 seconds). It used disposable local PGlite, a software inference fixture and a loopback private-storage emulator. The two added desktop/narrow tests each upload, verify and map a full 10 MiB source without sending file bytes through the application's multipart route. No hosted database, deployed application or live AI was exercised by this browser run. Sanitized results: `docs/completion/final-completion-evidence/browser-local.json`. Earlier results below are preserved historical evidence.

# Permanent browser QA

Everwell uses Playwright Test with Chromium. These are repository E2E tests of the existing Express/EJS app, independent of the host application's in-app browser. Do not change or repair that runtime for this workflow.

## Installation

Use the existing Node.js installation and lockfile:

```powershell
npm ci
npm run test:e2e:install
npx playwright --version
```

`test:e2e:install` installs Chromium only, including Playwright's full/headless Chromium distributions, and disables browser-cache garbage collection. No Firefox/WebKit, Docker or WSL is needed. Browser binaries use Playwright's normal OS cache (`%LOCALAPPDATA%/ms-playwright` on this host). Setup follows the [official installation](https://playwright.dev/docs/intro) and [browser installation documentation](https://playwright.dev/docs/browsers).

## Disposable local browser lane (no hosted database)

For regression without hosted writes, use the existing in-memory PGlite adapter:

```powershell
$env:DOTENV_CONFIG_PATH = Join-Path $PWD 'tmp/browser-no-dotenv.env' # absent/empty file
Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
$env:E2E_LOCAL_QA = '1'
npm run test:e2e
Remove-Item Env:E2E_LOCAL_QA
```

The runner generates independent process-local SQL-role, browser-login and bridge credentials. The server migrates/seeds only a fresh in-memory embedded database, uses real restricted SQL roles and PostgreSQL-backed sessions, and seeds synthetic results through the actual HTTP/worker/publication path with the existing software test provider. The original browser assertions and both viewports are unchanged. This lane does not read hosted QA credentials or connect to Neon. Generated uploads, browser reports and canary state use isolated ignored run directories; private hosted fixtures are retained.

PGlite serializes a single backend. SQL checkouts reset roles and transaction state; the authenticated loopback-only bridge is test infrastructure, never a production route. Its owner inspection capability must never be exposed outside this disposable test wrapper. This is real browser/embedded SQL evidence, **not native PostgreSQL concurrency or live model quality evidence**. Run live Ollama diagnostics separately. The native/hosted lane below remains explicitly gated; local mode never falls back to it after a failure.

## Explicit disposable QA configuration

Do not point these tests at the main app on port 3000, an arbitrary running app, or an old database URL. The isolated QA server binds only `http://127.0.0.1:3107`; it refuses an existing server and verifies the actual database identity before starting.

Fetch current metadata for the already approved QA branch without changing `.neon` or pulling/replacing environment files:

```powershell
New-Item -ItemType Directory -Path tmp/e2e/identity -Force | Out-Null
neon branches get br-quiet-lab-bifm2056 --project-id wandering-sky-60616421 -o json |
  Out-File tmp/e2e/identity/branch.json -Encoding utf8
neon postgres computes list --branch br-quiet-lab-bifm2056 --project-id wandering-sky-60616421 -o json |
  Out-File tmp/e2e/identity/compute.json -Encoding utf8
if (!(Test-Path tmp/e2e/qa.local.json)) {
  Copy-Item tests/e2e/qa.example.json tmp/e2e/qa.local.json
}
```

Edit the ignored local configuration, or select another private file using `E2E_QA_CONFIG`. The example is deliberately disabled (`allowQaWrites=false`) and contains no credentials. Historical IDs alone never authorize writes.

- Positively confirm the disposable target, then explicitly enable `allowQaWrites` for browser form/session writes.
- Set the three existing completed analysis IDs for positive recommendations, the four-row low-sample result and the 1,000-row pagination/export result. Startup verifies completed results against stored sources in the configured company.
- Reuse the existing local QA accounts specified by company/email. `SEED_PASSWORD` remains private. Do not create users or change hosted memberships.
- Supply independent existing restricted-role passwords privately through `OLLAMA_QA_APP_PASSWORD` / `OLLAMA_QA_WORKER_PASSWORD` (at least sixteen characters each). Test-source credential extraction and the reuse option have been removed. A private config still setting `reuseExistingTestCredentials=true` fails closed; its owner must disable/remove that obsolete setting. No tool rewrites private configuration or changes a hosted password.
- Existing private `TEST_DATABASE_URL` supplies only the confirmed QA target/inspection connection. The server constructs restricted app/worker connections in memory; the inspector performs queue SELECTs only. Connection strings are not logged.

Before any browser writes, startup requires metadata younger than thirty minutes, matching project/branch/compute and database, a non-default/non-primary QA branch, an endpoint different from production, the expected non-superuser/non-BYPASSRLS application and worker roles, verified completed fixtures, and no pending/running jobs. Stop and investigate failed preflight; do not migrate, seed, alter roles, clean data or bypass the checks.

The QA-only `/__e2e/identity` endpoint exposes non-secret branch/role/endpoint-hash evidence so tests also verify the application endpoint. It exists only in the test-server wrapper, not in production application routes.

For a CLI runner that requires branch identity, also explicitly supply `OLLAMA_QA_BRANCH_ID`; the credential helper no longer inserts a default. Keep the existing target/role/queue checks. Report redaction reads configured private secrets only. To inspect old artifacts after a credential change, optionally supply `E2E_REPORT_REDACTION_VALUES` as a private JSON array of strings (minimum eight characters each); never put those values in tracked files or command-line arguments. Old evidence is not rewritten by this refactor.

## Commands

```powershell
# Independent Chromium startup check, no application/database needed:
$env:E2E_BOOTSTRAP_ONLY = '1'
npm run test:e2e -- startup.spec.mjs --project=chromium-desktop
Remove-Item Env:E2E_BOOTSTRAP_ONLY

# Genuine application login smoke after QA configuration/preflight:
npm run test:e2e -- smoke.spec.mjs --project=chromium-desktop

# All screen-level checks at desktop 1440x1000 and narrow 390x844:
npm run test:e2e

# Focus a screen or show the installed full Chromium UI:
npm run test:e2e -- results.spec.mjs --project=chromium-narrow
npm run test:e2e:headed
npm run test:e2e:report
```

Tests use one worker and no automatic retries. Each normal invocation chooses a unique artifact directory; if setting `E2E_RUN_ID` explicitly, always choose a fresh filename-safe name to retain earlier evidence. No arbitrary sleeps, response mocking or disabled application security is used.

Authentication uses actual browser form interactions and existing accounts. Worker-scoped authenticated contexts stay in memory; separate pages and explicit roles limit repeated logins without writing cookie/storage-state files or bypassing the normal login rate limit. Login tests use fresh contexts to verify session navigation, reload and logout.

## Coverage and fixture writes

`tests/e2e/` has separate login, questionnaire, upload/mapping, analyses/progress, results/recommendations and verbatim specs, shared authentication/environment/page fixtures, and startup/smoke specs.

- Existing completed real-model analyses supply all normal results, recommendation, low-sample, pagination and export checks. Page-rendering tests never enqueue model work.
- Upload tests create small synthetic surveys and exercise actual browser mapping/validation. They do not start analysis.
- The escaped-source fixture is created once and reused via `tmp/e2e/html-canary.json`. Four HTML-like strings follow the application's real short-response policy; provider inference methods are explicitly forbidden, not replaced with fabricated outputs. Normal worker statistics, publication and source verification still run. Local model identity observation may occur, but there are no embedding/chat calls.
- The desktop progress scenario appends an explicit synthetic questionnaire version, queues one owned run of that canary, observes real persisted progress/polling and latest-completed navigation, then exercises a controlled terminal worker failure. No unrelated job may be present or claimed; no partial result is published.
- Questionnaire tests append versions and prove earlier questionnaire and analysis snapshots remain unchanged. They do not restore/delete versions afterward.
- The narrow project intentionally skips the second persistent questionnaire edit and controlled progress-job mutation. The same forms, completed progress and screen layouts execute at narrow width; the mutation scenarios execute once on desktop.

All new surveys, versions and terminal fixtures are retained. There is no destructive database cleanup. A pending/interrupted fixture is a blocker to investigate, not permission to reset the branch or claim other jobs.

## Evidence and accessibility limits

Artifacts live under ignored `tmp/e2e-artifacts/<run>/`:

- `report/index.html`: Playwright HTML report; `results.json`: exact machine-readable outcomes.
- `results/<case>/01-login.png` through `06-verbatims.png`, plus upload/mapping, saved-version, queued/failed and escaped-source screenshots.
- Actual downloaded JSON/CSV files, parsed and compared with expected source data/IDs.
- Visual/accessibility attachments: viewport/body width, genuine Tab/Shift+Tab navigation, visible focus outline, Enter activation of the skip link, and automated axe findings.
- Browser observations: console/page errors, failed requests and HTTP errors, with explicit expected negative-test responses and verified download cancellation handling.
- Failure PNGs and trace ZIPs. Earlier failed runs remain in their own directories.

Password inputs are privacy-masked in explicit screenshots. Traces start after real credentials have been entered and exclude DOM/network snapshots and source files; no session headers, hidden CSRF values or password-fill actions are recorded. These action/screenshot traces intentionally provide less information than default full traces. Assertions and sanitized console/request observations remain in the test report. See the [trace API's snapshot options](https://playwright.dev/docs/api/class-tracing).

Playwright's HTML report also stores action titles inside an embedded ZIP, including values entered by `fill`. A custom final reporter and the npm runner redact configured private values from generated text, embedded ZIPs and encoded attachments; the report viewer repeats this check before opening. `fflate` handles the archive contents without changing test outcomes, screenshots or downloads. Privacy-processing failures make the npm command fail. Use the supplied npm commands and wait for completion before viewing or sharing artifacts; an interrupted run needs sanitization through `npm run test:e2e:report` first. Reports still contain QA survey content and should remain private.

Automated axe checks and sampled keyboard/layout interactions do **not** establish complete accessibility compliance. Screen-reader use, exhaustive keyboard paths, real mobile devices, other browser engines and production HTTPS/cookie behavior remain separate checks. Read the [dated execution report](completion/playwright-browser-qa-report.md) for what actually ran; installation, implemented coverage and a smoke pass are never six-screen acceptance by themselves.

Existing software tests remain separate. For the full `npm test` lane, select an explicitly empty dotenv file and remove inherited `TEST_DATABASE_URL` as documented in [Neon setup](NEON_SETUP.md), so hosted setup/seed operations cannot be selected accidentally.

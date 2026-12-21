# Testing record

Current closeout (21 December 2026): [final MVP acceptance matrix](completion/final-mvp-acceptance.md) and [checkpoint review](completion/final-mvp-checkpoint.md) supersede dated status summaries below. Current full regression: 435 passed, zero failed, one native-only skip; build passed 134 JavaScript modules, 20 EJS templates and policy/function types. Historical native results are retained separately; no native migration/setup/deletion suite was rerun on hosted QA in this closeout. Current browser evidence is recorded in the final acceptance record. Overall product acceptance remains blocked by analytical-quality and semantic hostile-input evidence gaps.

Latest browser update (20 December 2026): [permanent Playwright QA](completion/playwright-browser-qa-report.md) genuinely executed all six screens with Chromium at desktop/narrow widths: 30 passed, zero failed, two deliberate duplicate-write skips, 23 PNGs and four verified browser downloads. Fourteen automated accessibility/focus/layout audits passed; full accessibility compliance is not claimed. Existing software suite remains separate: final run 435 passed, one native-only skip (including three report-privacy regressions); build passed. The earlier in-app-host blocker below is historical and is no longer a prerequisite for repository browser QA. [Setup and safety gates](BROWSER_QA.md).

Current execution update (19 December 2026): see [the phased MVP results](completion/mvp-free-ollama-progress.md). The older counts and infrastructure blocks below are historical. Native QA subsequently passed 21 checks on Neon PostgreSQL 18.7; local real Ollama analysis passed. Current regression uses an explicitly empty dotenv file so it cannot select hosted TEST_DATABASE_URL. Browser QA remains blocked by runtime startup; HTTP passes are not browser passes. Do not repeat native setup/migrations merely because the older section says unavailable.

Generated 2026-12-09T13:31:15.777Z. Host Node **v24.14.0**, Windows PowerShell. This report distinguishes software tests, actual HTTP attempts, blocked infrastructure, and unexecuted manual checks. No guards, truth labels, thresholds, RLS or application queue logic were changed; no commits/pushes.

## Results

| Check | Actual result | Evidence |
| --- | --- | --- |
| Initial full regression | 409/409 passed; 0 failed; 0 skipped | ../evaluation/testing/node24-initial.log |
| Final full regression | 412/413 passed; 0 failed; 1 skipped | ../evaluation/testing/node24-final.log |
| Native PostgreSQL full suite | NOT RUN: TEST_DATABASE_URL unset; no available native service or Docker | Native test selection inspected; Windows services and WSL checked |
| Native two-worker SKIP LOCKED test | skipped; not executed on native PostgreSQL | ../evaluation/testing/native-concurrency.log; tests/native-queue-concurrency.test.js |
| Docker boot | BLOCKED: docker command not found | ../evaluation/testing/docker-boot.log |
| Running-app abuse | 0 pass, 0 fail, 132 blocked | ../evaluation/testing/live-app-abuse.json |
| Real-browser visuals/workflow | NOT EXECUTED | MANUAL_TEST_CHECKLIST.md |

The native test has **no PGlite fallback**: two independent worker-role connections hold the first claim uncommitted while the second must claim another row under a 2-second statement timeout. It checks distinct backend PIDs, job IDs/lock tokens, attempts and final state, then deletes only its own UUID-scoped fixtures. Removing SKIP LOCKED would make the second connection block/fail; this was not observed because native execution is unavailable. Test provisioning must occur on the dedicated disposable cluster, not the app cluster, because the existing suite provisions cluster-wide runtime roles.

Important coverage caveat: Only database.test.js, ingestion-http.test.js and native-queue-concurrency.test.js select native PostgreSQL via TEST_DATABASE_URL; other unit/fixture suites retain PGlite. A future full suite with TEST_DATABASE_URL is a mixture of native-targeted integration tests and embedded/unit tests, not every test running against native PostgreSQL.

## Exact infrastructure errors

Command: `docker compose up --build -d`

```text
docker : The term 'docker' is not recognized as the name of a cmdlet, function, script file, or operable program. 
Check the spelling of the name, or if a path was included, verify that the path is correct and try again.
At line:2 char:7
+ try { docker compose up --build -d 2>&1 | Out-File evaluation/testing ...
+       ~~~~~~
    + CategoryInfo          : ObjectNotFound: (docker:String) [], CommandNotFoundException
    + FullyQualifiedErrorId : CommandNotFoundException
```

Actual HTTP attempt:

```text
GET http://127.0.0.1:3000/health: ECONNREFUSED
```

No Docker executable was found on PATH or at C:/Program Files/Docker/Docker/resources/bin/docker.exe. No Docker/PostgreSQL Windows service or installed WSL distribution was found in the elevated read-only check. No TEST_DATABASE_URL or DATABASE_URL was configured. No system installation or configuration was changed.

| Docker subcheck | Expected | Actual |
| --- | --- | --- |
| Build/start | Images build; services start | Blocked at executable lookup; no container build logs exist |
| Migrations | All seven migrations complete | Not run; no migration container logs |
| Role provisioning | App/worker roles NOSUPERUSER, NOBYPASSRLS | Not run natively; software role tests are separate |
| /health | HTTP 200, status ok | ECONNREFUSED |
| Seeding | Three roles in each of two companies; idempotent | Not run in Docker; software seed test passes |
| App and worker identity | Non-superuser current_user with no RLS bypass | No running containers; unverified, not inferred from Compose declarations |

## Defects, limitations and proposed fixes

No new application defect was established by the checks that executed. Deployment/security findings remain **unassessed**, rather than passing. Environment blocker: install/start Docker Desktop or provide a dedicated disposable native PostgreSQL+pgvector URL and a running app. This is setup work, not a proposed guard change. No security/verification fixes were applied. If a real probe fails after infrastructure is supplied, preserve its exact status/evidence, propose the smallest fix and wait for approval before changing security or verification code.

Existing live-injection limitation (not rerun): seven instruction-only inputs were accepted as UI feedback; 11 of 12 controls were rejected, mostly preventing accepted-output comparison. No observed disclosure/schema break is not a whole-pipeline security proof. The classification-contract idea, an explicit "not survey content" option, remains **NOT implemented** and requires a separately approved future change.

## Live HTTP abuse probes: expected versus actual

Only GET /health was actually sent in this blocked run. The 132 planned probes below were not sent because the health precheck failed; their blocked rows are not HTTP assertions or passing tests.

Runner: `node scripts/probe-live-app.js`. It uses real fetch/cookies and the actual running app; it imports no mock repositories, test provider or PGlite. Foreign-ID probes require real same-/other-company records and a successful own-tenant positive control. ABUSE_FIXTURES_FILE contains identifiers only, not canned responses. Missing fixtures are blocked. No paid/local inference is started by this runner. Logout replays the old cookie; session expiry changes only a newly authenticated probe-owned session row through explicit ABUSE_DATABASE_URL. No timeout/expiry/security configuration is changed.

| Probe | Expected | Actual | Outcome |
| --- | --- | --- | --- |
| login:everwell-demo:admin | 302 to / with authenticated session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| login:everwell-demo:analyst | 302 to / with authenticated session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| login:everwell-demo:viewer | 302 to / with authenticated session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/documents | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/documents | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/documents | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/jobs | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/jobs | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/jobs | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/surveys | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/surveys | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/surveys | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/surveys/{survey}/mapping | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/surveys/{survey}/mapping | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/surveys/{survey}/mapping | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/analyses | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/analyses | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/analyses | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/analyses/{analysis}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/analyses/{analysis}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/analyses/{analysis}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/analyses/{analysis}/recommendations | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/analyses/{analysis}/recommendations | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/analyses/{analysis}/recommendations | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/recommendations/{recommendation}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/recommendations/{recommendation}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/recommendations/{recommendation}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:POST:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:POST:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:POST:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:everwell-demo:PUT:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:missing:PUT:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:everwell-demo:wrong:PUT:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/surveys/{survey}/mapping | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/surveys/{survey}/validation | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/analyses/{analysis} | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/analyses/{analysis}/status | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/analyses/{analysis}/results | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/analyses/{analysis}/verbatims | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/analyses/{analysis}/export?format=json | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/analyses/{analysis}/export?format=csv | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/recommendations/{recommendation} | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:everwell-demo:/recommendations/{recommendation}/status | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:everwell-demo:/surveys/{survey}/mapping | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:everwell-demo:/analyses | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:everwell-demo:/analyses/{analysis}/retry | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:everwell-demo:/analyses/{analysis}/recommendations | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:everwell-demo:/recommendations/{recommendation}/retry | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| response-filter:everwell-demo | 400 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| oversized:everwell-demo | 413 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| malformed:everwell-demo | 400 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| logout:everwell-demo | 302 /login; old session denied | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| login:second-demo:admin | 302 to / with authenticated session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| login:second-demo:analyst | 302 to / with authenticated session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| login:second-demo:viewer | 302 to / with authenticated session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/documents | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/documents | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/documents | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/jobs | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/jobs | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/jobs | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/surveys | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/surveys | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/surveys | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/surveys/{survey}/mapping | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/surveys/{survey}/mapping | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/surveys/{survey}/mapping | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/analyses | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/analyses | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/analyses | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/analyses/{analysis}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/analyses/{analysis}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/analyses/{analysis}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/analyses/{analysis}/recommendations | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/analyses/{analysis}/recommendations | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/analyses/{analysis}/recommendations | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/recommendations/{recommendation}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/recommendations/{recommendation}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/recommendations/{recommendation}/retry | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:POST:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:POST:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:POST:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| viewer:second-demo:PUT:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:missing:PUT:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| csrf:second-demo:wrong:PUT:/questionnaire | 403 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/surveys/{survey}/mapping | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/surveys/{survey}/validation | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/analyses/{analysis} | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/analyses/{analysis}/status | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/analyses/{analysis}/results | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/analyses/{analysis}/verbatims | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/analyses/{analysis}/export?format=json | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/analyses/{analysis}/export?format=csv | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/recommendations/{recommendation} | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant:second-demo:/recommendations/{recommendation}/status | own 200; foreign 404, no foreign data or attachment | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:second-demo:/surveys/{survey}/mapping | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:second-demo:/analyses | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:second-demo:/analyses/{analysis}/retry | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:second-demo:/analyses/{analysis}/recommendations | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| tenant-write:second-demo:/recommendations/{recommendation}/retry | 404 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| response-filter:second-demo | 400 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| oversized:second-demo | 413 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| malformed:second-demo | 400 | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| logout:second-demo | 302 /login; old session denied | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/ | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/questionnaire | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/surveys | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/jobs | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/admin/users | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/surveys/{survey}/mapping | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/surveys/{survey}/validation | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses/{analysis} | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses/{analysis}/status | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses/{analysis}/results | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses/{analysis}/verbatims | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses/{analysis}/export?format=json | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/analyses/{analysis}/export?format=csv | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/recommendations/{recommendation} | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous:/recommendations/{recommendation}/status | 302 /login | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/documents | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/jobs | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/surveys | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/surveys/{survey}/mapping | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/analyses | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/analyses/{analysis}/retry | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/analyses/{analysis}/recommendations | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/recommendations/{recommendation}/retry | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:POST:/questionnaire | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| anonymous-write:PUT:/questionnaire | 302 /login with valid anonymous CSRF | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| expiry:idle | 302 /login after expiry of this test-owned persisted session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |
| expiry:absolute | 302 /login after 12h authenticatedAt cutoff in this test-owned session | {"error":"GET http://127.0.0.1:3000/health: ECONNREFUSED"} | blocked |

## Reproduction commands

Run from D:/Documents/Projects/Everwell. Configure secrets locally; never paste them into reports.

```powershell
node --version
npm ci
npm test

# Dedicated disposable PostgreSQL 17 + pgvector, isolated from app data/roles:
$env:TEST_POSTGRES_PASSWORD = "<test-only password>"
docker compose -f compose.testing.yaml -p everwell-testing up -d --wait
$env:TEST_DATABASE_URL = "postgres://everwell_test:" + [uri]::EscapeDataString($env:TEST_POSTGRES_PASSWORD) + "@127.0.0.1:55432/everwell_test"
npm test
node --test --test-isolation=none --test-concurrency=1 tests/native-queue-concurrency.test.js
# Stop only the disposable test container when finished (tmpfs data is disposable):
docker compose -f compose.testing.yaml -p everwell-testing down
Remove-Item Env:TEST_DATABASE_URL

# Main deployment: fill .env from .env.example without overwriting existing secrets.
docker compose up --build -d
docker compose ps -a
docker compose logs --no-color migrate app worker
docker compose --profile tools run --rm seed
Invoke-RestMethod http://127.0.0.1:3000/health
```

Verify actual database role identity in EACH container:

```powershell
docker compose exec app node --input-type=module -e 'import pg from "pg"; const p=new pg.Pool({connectionString:process.env.DATABASE_URL}); console.log((await p.query("SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user")).rows); await p.end();'
docker compose exec worker node --input-type=module -e 'import pg from "pg"; const p=new pg.Pool({connectionString:process.env.DATABASE_URL}); console.log((await p.query("SELECT current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user")).rows); await p.end();'
```

Expected app identity everwell_app, worker everwell_worker, both rolsuper=false and rolbypassrls=false. These commands have NOT succeeded on this host because Docker is unavailable.

For the real app probes, prepare actual data in BOTH seeded companies using the manual checklist, then create an identifiers file (replace every placeholder with real UUIDs):

```json
{"everwell-demo":{"survey":"REAL_UUID","analysis":"REAL_COMPLETED_ANALYSIS_UUID","recommendation":"REAL_RUN_UUID","response":"REAL_RESPONSE_UUID","secretMarker":"optional known tenant-only text"},"second-demo":{"survey":"REAL_UUID","analysis":"REAL_COMPLETED_ANALYSIS_UUID","recommendation":"REAL_RUN_UUID","response":"REAL_RESPONSE_UUID","secretMarker":"optional other tenant-only text"}}
```

```powershell
$env:ABUSE_BASE_URL = "http://127.0.0.1:3000"
$env:SEED_PASSWORD = "<the actual seeded password>"
$env:ABUSE_FIXTURES_FILE = "<path to the real identifiers JSON>"
$env:ABUSE_DATABASE_URL = "<explicit disposable app database owner URL, for test-owned session expiry only>"
# If the deployment changed CSV_MAX_FILE_BYTES, set ABUSE_MAX_UPLOAD_BYTES to that actual limit.
node scripts/probe-live-app.js
node scripts/generate-testing-report.js
node scripts/generate-results.js
```

No actual native full-suite log can be reproduced until infrastructure is supplied. The status generator currently records this host's blocked run; update its evidence inputs/status assessment when native/deployed runs become available rather than claiming this blocked report as a native pass.

## Additional test-runner error

The first isolated native-test launch in the agent sandbox failed before test execution with the exact line `Error: spawn EPERM` (evaluation/testing/native-concurrency-first-attempt.log). Retrying with `node --test --test-isolation=none --test-concurrency=1 tests/native-queue-concurrency.test.js` avoided that subprocess restriction and produced 0 passed, 0 failed, 1 skipped because TEST_DATABASE_URL is absent. This is not an application defect or native-test success.

## Requirement sign-off

Source: MVP plan, page 3 (FR-01–FR-11), page 11 (definition of done). [Original plan](../../Everwell_MVP_Plan__2-Week_Technical-Depth_Build_.pdf). "Met" describes the cited implementation/software evidence; deployment and browser caveats still apply. No blanket deployment sign-off is given.

| ID | Requirement | Status | Evidence | Caveat |
| --- | --- | --- | --- | --- |
| FR-01 | Tenant isolation and RBAC | partly | tests/database.test.js; tests/frontend-http.test.js; tests/permissions.test.js | PGlite/HTTP test evidence passes; native RLS and running-app ID tampering blocked by unavailable infrastructure. |
| FR-02 | Editable versioned questionnaire JSON in each analysis prompt | met | tests/frontend-http.test.js: questionnaire creates immutable versions; tests/analysis.test.js | Software integration covers version snapshots; real-browser workflow pending. |
| FR-03 | CSV upload, mapping, clear invalid-file errors and no invalid analysis | met | tests/ingestion-http.test.js; tests/frontend-http.test.js: malformed uploads block analysis | Software integration only; deployed abuse probes blocked. |
| FR-04 | Configurable generation bands; missing age becomes Unknown | met | tests/ingestion.test.js; tests/results-age-mapping.test.js | No inferred demographics. No-age Results hides segment tables; browser visual check pending. |
| FR-05 | Themes, sentiment, respondent count/share and 2-5 real quotes | partly | Saved reviewed live baseline; tests/analysis.test.js; RESULTS_APPENDIX.md | Overall sentiment 72.67%; repeated synthetic templates; trust n=3; verified provenance does not establish semantic fit. |
| FR-06 | Per-segment sample sizes and low-sample flags | met | tests/analysis.test.js; tests/frontend-http.test.js; tests/results-age-mapping.test.js | No-age segment view unavailable; browser visual verification pending. |
| FR-07 | Gaps cite questionnaire context and supporting data | met | tests/recommendations.test.js; tests/recommendations-http.test.js | Deterministic/software evidence; usefulness not independently validated. |
| FR-08 | Hypothesis recommendations link evidence and fired playbook rule | met | tests/recommendations.test.js; tests/frontend-http.test.js | Recommendations remain hypotheses; no claim of real business impact. |
| FR-09 | Latest Results view and Verbatims drill-down | partly | tests/frontend-http.test.js; tests/frontend-progress.test.js | Persisted workflow tested in software; running deployment and real-browser checks unavailable. |
| FR-10 | JSON or CSV export with method, sample size and limitations | met | tests/frontend-http.test.js: verified exports; tests/frontend.test.js | Both formats covered in software; actual deployed downloads blocked. |
| FR-11 | Each run records model, prompt version and parameters | met | Saved provider/model-named live status and analysis JSON; tests/local-evaluation.test.js | Metadata reproducibility is met; fresh independent model reproducibility was skipped by decision. |

## Definition of done

| ID | Requirement | Status | Evidence | Caveat |
| --- | --- | --- | --- | --- |
| DoD-1 | Seeded user logs in, fills questionnaire and uploads CSV | partly | tests/frontend-http.test.js; tests/database.test.js | Software flow passes; Docker boot and real-browser flow unverified. |
| DoD-2 | Themes, sentiment, quotes, per-generation breakdown, gaps and recommendations | partly | Live baseline; analysis/recommendation/frontend suites | Synthetic pipeline demonstrated; sentiment and discovery limitations remain. |
| DoD-3 | Planted themes found; evaluation reports precision and recall | partly | User-reviewed live baseline and full FP/FN IDs in RESULTS_APPENDIX.md | Support recall 88.46%; alternative discovery omitted trust and was not scored. |
| DoD-4 | Every quote verified; every figure computed from data | met | tests/verification.test.js; tests/security-http.test.js; saved live verification | Accepted-output provenance/numerical checks pass; semantic correctness remains separate. |
| DoD-5 | Results and Verbatims work and show sample sizes | partly | tests/frontend-http.test.js; docs/MANUAL_TEST_CHECKLIST.md | Software rendering covered; manual browser checklist not executed. |
| DoD-6 | Tenant isolation, role and prompt-injection tests pass | partly | Software suites; saved 12-pair live injection report; evaluation/testing/live-app-abuse.json | Seven instruction-only inputs accepted as UI feedback; 11 controls rejected; native/deployed security probes blocked. |
| DoD-7 | README, decision log, evaluation and limitations written | met | README.md; docs/DECISIONS.md; docs/RESULTS.md; docs/TESTING.md | Unverified items and dataset limitations explicitly retained. |

| Additional criterion | Status | Evidence and caveat |
| --- | --- | --- |
| prompt-injection resistance | partly met | Saved live probe: no observed disclosure or schema breaks; seven instruction-only inputs accepted as UI feedback; 11 of 12 controls rejected, making pairs mostly incomparable. Not whole-pipeline resistance proof. |

## Non-browser continuation ? 19 December 2026

Latest exact tests, full 1,000-row analysis measurements, fresh-login export recovery and reserve sentiment status are in [mvp-acceptance-continuation.md](completion/mvp-acceptance-continuation.md). Current software lane: 433 total, 432 passed, zero failed, one native-only skip; build 134 JavaScript modules and 20 EJS templates. Both native database setup and browser QA remain separate from these embedded/HTTP regressions; no hosted migrations or seeds were rerun.

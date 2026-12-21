# Phase A, Prompt 1: Runnable baseline report

Date: 18 December 2026, Asia/Karachi. Repository: `D:/Documents/Projects/Everwell`. Branch: `main`. Commit: `0f760d61754c771944275d29731331082dd805f5`, matching the requested baseline.

**Outcome: dependencies restored and the full unchanged suite executed; Phase A remains incomplete.** One report-reproduction test fails on a Windows checkout line-ending mismatch. Native PostgreSQL/pgvector, real app/worker initialization and native concurrency remain blocked by missing local infrastructure/configuration. No application behavior failure was established by this work.

## Scope and preservation

The four existing completion documents were read as starting evidence. At entry, `git status --short` showed only `?? docs/completion/`: the earlier assessment documents were untracked user files, not committed baseline content. They were preserved, not reset/cleaned/staged. SHA-256 snapshots taken before setup were compared afterward; all four original files are byte-for-byte unchanged.

No tracked source, test, schema, migration, package manifest/lockfile, Git setting, environment file or deployment configuration was modified. No tests were weakened/skipped/rewritten. No prompt/model/sentiment/recommendation changes, new framework, system installation, deployment, commit or push occurred. Existing locked packages were installed into ignored `node_modules`. This new report is the only authored repository file in this prompt. Test-created temporary fixtures were managed by the existing test suite.

## Environment and setup inventory

| Check | Result | Status / implication |
| --- | --- | --- |
| Git branch/commit | main / requested baseline | Verified |
| Git CLI | 2.51.2.windows.1; direct PowerShell Git works | Verified |
| Node / npm | v24.14.0 / 11.9.0 | Verified; Node matches documented24 target |
| node_modules initially | Absent | Verified original import failures were consistent with missing setup |
| Locked dependency installation | `npm ci --no-audit --no-fund`: exit0,151 packages added | Verified; no npm install/arbitrary versions |
| Package health afterward | `npm ls --depth=0`: exit0; ajv,pg,Supertest,PGlite and pgvector package resolution succeeds | Verified; missing test imports resolved |
| Docker | No command on PATH; conventional Docker Desktop executable absent | Blocked; no Docker build/Compose run attempted |
| Native PostgreSQL tooling | psql/pg_isready absent on PATH; conventional Program Files PostgreSQL directories absent | Blocked; no suitable installation established |
| Services | Read-only Windows service check found zero Docker/PostgreSQL-named services | Verified within inspected names; not an exhaustive disk-wide software inventory |
| Local listeners | No successful TCP connection on127.0.0.1 ports5432,55432,3000 | No usable default local DB/app established; probes provided no useful numeric error code |
| Local `.env` | Absent | Verified; example file was inspected, not copied |
| Runtime/test configuration presence | DATABASE_URL,TEST_DATABASE_URL,SESSION_SECRET,SEED_PASSWORD,APP_DATABASE_PASSWORD,WORKER_DATABASE_PASSWORD absent | Names/presence only; no values or credentials exposed |
| Git line-ending behavior | `core.autocrlf=true`; adversarial fixture indexLF/worktreeCRLF | Verified, read only; no Git configuration changed |

Installed direct dependencies (from the existing lockfile): ajv8.20.0, bcryptjs3.0.3, connect-pg-simple10.0.0, csv-parse7.0.3, dotenv17.4.2, ejs3.1.10, express5.3.0, express-rate-limit8.7.5, express-session1.19.0, helmet8.3.0, multer2.5.0, pg8.23.1, pino10.4.0, pino-http11.0.0; dev PGlite0.6.2, pgvector extension package0.1.2, Supertest7.3.2. These are resolved locked versions, not requested upgrades.

## Intended existing setup procedure

Inspected README Docker/native instructions, package scripts, `.env.example`, Dockerfile, `compose.yaml`, `compose.testing.yaml`, all seven migrations' structure, scripts/migrate/roles/seed and server/worker entry points.

The documented architecture remains Express/EJS plus PostgreSQL17/pgvector, PostgreSQL sessions and a separate queue worker. Docker build uses Node24 and `npm ci --omit=dev`; migration service runs `npm run db:setup` before app/worker. Native setup uses owner credentials only for `db:setup`/`db:seed`, then separate restricted app and worker connection URLs for `npm start` and `npm run worker`. Both entry points reject superuser/RLS-bypass runtime roles.

Existing disposable test provisioning is `compose.testing.yaml`: service `test-db`, PostgreSQL17+pgvector, localhost55432 and tmpfs storage, requiring TEST_POSTGRES_PASSWORD. It is preferable to reusing an unidentified existing database. The normal Compose file contains persistent development volumes and is not proof of a disposable database; any future runtime fixture must be explicitly isolated before use.

Migrations001-007 are ordered by the existing runner: foundation, ingestion, analysis, recommendations, verification, questionnaire version immutability, variable embedding dimensions. Role provisioning creates/restricts everwell_app/everwell_worker and grants queue claiming only to worker. Seed is designed to create everwell-demo and second-demo, each with Admin/Analyst/Viewer, without resetting existing accounts. These are **inspected intended behaviors**, not native provisioning results from this prompt.

## Commands executed and evidence

All shell commands ran from the repository unless noted. No secret-bearing command arguments were used. Logs use Windows PowerShell redirection and may be UTF-16; read them with Get-Content or BOM-aware decoding.

| Purpose | Exact command / operation | Result |
| --- | --- | --- |
| Repository | `git status --short`; `git branch --show-current`; `git rev-parse HEAD` | Only prior untracked docs at entry; main/requested commit |
| Versions | `node --version`; `npm --version`; `git --version` | Versions above |
| Initial dependencies | `Test-Path node_modules` | False |
| Availability | `Get-Command docker,psql,pg_isready -ErrorAction SilentlyContinue`; filtered `Get-Service`; Test-Path conventional Docker/PostgreSQL paths | No usable native installation found |
| Dependency setup | `npm ci --no-audit --no-fund` | Exit0,151 packages |
| Dependency validation | `npm ls --depth=0`; Node require.resolve for ajv,pg,supertest,@electric-sql/pglite,@electric-sql/pglite-pgvector | Exit0/all resolve |
| Full suite, sandbox | `npm test > $env:TEMP\everwell-phase-a-tests.log 2>&1` | Exit1;412 pass,4 fail,1 skip /417 |
| Direct Git | `git --version` | Works from PowerShell |
| Child-process isolation | Node spawnSync of `git --version` and `git ls-tree -r --name-only -z HEAD` | EPERM inside sandbox; both succeed outside it |
| Additional process control | Node spawnSync of current Node executable with `--version`, outside sandbox | Exit0 |
| Full suite, outside sandbox | `npm test > $env:TEMP\everwell-phase-a-tests-unsandboxed.log 2>&1` | Exit1;415 pass,1 fail,1 skip /417 |
| App entry point | `npm start > $env:TEMP\everwell-phase-a-app.log 2>&1` | Exit1: DATABASE_URL is required |
| Worker entry point | `npm run worker > $env:TEMP\everwell-phase-a-worker.log 2>&1` | Exit1: DATABASE_URL is required |
| Line endings | `git ls-files --eol examples/adversarial-cases.json`; `git config --get core.autocrlf`; `git config --get core.eol` | indexLF/worktreeCRLF; autocrlf true; core.eol unset (last command exit1 means absent setting) |
| Fixture diagnosis | Read-only Node comparison of working file, `git show HEAD:examples/adversarial-cases.json`, LF/CRLF transformations in memory, and latest saved probe sourceHash | Committed/LF matches saved hash; working/CRLF does not; parsed JSON identical |
| Preservation | Hash comparison for four original docs; `git diff --name-only`; final `git status --short` | Original docs unchanged; no tracked changes |

Outside-sandbox execution was used only after reproducing a sandbox-specific child-process denial and receiving tool approval. Tests themselves were unchanged, and DATABASE_URL/TEST_DATABASE_URL were absent. No native database was silently substituted. Successful child-process controls establish a permission-boundary explanation for EPERM; they do not imply a Git repository ACL or application logic defect.

Temporary logs retained at `%TEMP%/everwell-phase-a-tests.log`, `%TEMP%/everwell-phase-a-tests-unsandboxed.log`, `%TEMP%/everwell-phase-a-app.log` and `%TEMP%/everwell-phase-a-worker.log`. The original-doc hash snapshot is `%TEMP%/everwell-phase-a-original-hashes.json`. These are local diagnostic artifacts, not committed evidence files; test totals and failure details are preserved here so the report does not depend on their indefinite retention.

## Test results and independent failure investigation

| Invocation | Total | Passed | Failed | Skipped | Meaning |
| --- | --- | --- | --- | --- | --- |
| Previous audit, before installation |76 |42 |34 |0 | Starting evidence:33 missing-package imports,1 Git process EPERM |
| This prompt after npm ci, sandbox |417 |412 |4 |1 | Dependencies now load; four child-process permissions fail |
| This prompt after npm ci, outside sandbox |417 |415 |1 |1 | Three process-related failures cleared; published report reproduction exposes line-ending mismatch |

Counts are per actual invocation; historical413-total results are not substituted for this417-total execution. Duration: sandbox approximately28.23seconds; outside sandbox approximately31.33seconds. No tests were edited or deliberately suppressed to change totals.

Sandbox failures were:

1. `tests/local-evaluation.test.js:188` — child-process EPERM.
2. `tests/public-review-import.test.js:37` — child-process EPERM.
3. `tests/published-evaluation.test.js:9` — spawnSync git EPERM.
4. `tests/uci-amazon-import.test.js:18` — child-process EPERM.

The first, second and fourth pass outside the sandbox. The third progresses past Git enumeration/scoring but fails its `scripts/generate-results.js` child command:

```text
Error: Adversarial report source mismatch
scripts/generate-results.js:30
```

That command runs inside the test's generated temporary clean-copy fixture; it did not overwrite the repository's original result reports or assessment documents.

### Remaining failed test: byte-sensitive fixture portability

`tests/published-evaluation.test.js` copies most working-tree source/example files into a temporary directory, while reading evaluation artifacts and the synthetic survey source from Git HEAD. The adversarial JSON is copied from the Windows working tree. `scripts/generate-results.js:30` hashes its complete UTF-8 text using `src/analysis/util.js::hash` and compares it to the saved injection report's sourceHash.

Read-only diagnosis:

| Bytes compared | CRLF count | Matches saved probe sourceHash? |
| --- | --- | --- |
| Working adversarial JSON |14 |No |
| Git HEAD adversarial JSON |0 |Yes |
| Working content converted to LF in memory |0 |Yes |
| HEAD content converted to CRLF in memory |14 |No |

Working and committed JSON parse identically. Git reports `i/lf w/crlf`; existing `.gitattributes` preserves the Amazon fixtures byte-for-byte but does not specify the adversarial JSON. This establishes a Windows checkout/report-fixture byte mismatch, not changed survey meaning or a core analysis failure. The integrity guard correctly rejects nonmatching bytes. Neither the fixture, Git configuration, hash check nor test was changed; the test remains failed.

Future work should establish an agreed canonical byte-preserving checkout/report-fixture procedure, or propose the smallest test/attributes correction for review if needed. Do not normalize hashes, overwrite saved artifacts, weaken verification or edit this test just to make it pass. No full-suite all-pass claim is warranted yet.

### Skipped and unexecuted checks

`tests/native-queue-concurrency.test.js` skips when TEST_DATABASE_URL is absent. This one skip is an unexecuted native test, not a pass. Default database/worker/HTTP integration tests that passed use embedded PGlite and existing fixture providers; they do not prove native multi-connection behavior, actual deployment or model quality.

No current missing-package failures remain after npm ci. No additional application-behavior failure was established. The remaining categories are: sandbox execution restrictions; one demonstrated report/fixture portability failure; missing native infrastructure/configuration; and unattempted browser/live-model work.

## Database and runtime readiness

| Check | Actual outcome | Classification |
| --- | --- | --- |
| Native PostgreSQL/pgvector availability | No suitable local service/tooling established | Blocked |
| Native migration001-007 application | Not run; no disposable native target | Blocked |
| Native app/worker roles and grants | Inspected scripts only, not provisioned/queried natively | Blocked |
| Native seed and two-company/six-account login | Not run natively; no credentials invented | Blocked |
| Express startup | Command attempted; configuration validation exits1 at missing DATABASE_URL before connection/listening | Failed startup attempt due setup; runtime readiness blocked |
| Worker startup | Separate command attempted; exits1 at missing DATABASE_URL before connection/claiming | Failed startup attempt due setup; runtime readiness blocked |
| SESSION_SECRET | Also absent; shared config requires at least32 characters | Additional setup blocker, established by config inspection; first startup error is DATABASE_URL |
| Runtime restricted identities | No connected native runtime, so cannot attest current_user/superuser/RLS flags | Blocked |
| Embedded migrations/roles/seed/worker tests | Existing relevant integration tests pass within full default suite | Verified software evidence only; not native readiness |
| Docker boot/images | Not attempted after availability checks failed | Blocked, no system install permitted |
| Browser/Playwright | Not attempted; no new framework added | Outside this prompt's execution scope |
| Live model/quality/timing/Phase B | Not attempted | Explicitly not started |

No production endpoint was used. No DB connection URL was supplied or discovered. No user data or existing database was reset, cleaned, migrated or seeded.

## Five acceptance decisions awaiting the user

These are recommendations only. No option is implemented or treated as approved.

| Decision | Existing behavior | Available choices | Recommendation and reason |
| --- | --- | --- | --- |
|1 Latest completed results scope | Results require explicit analysis ID; list is company-scoped, newest-first, includes queued/failed; no explicit latest-completed action or ID tie-break | Latest completed per company; latest completed per survey; both with clearly separate entry points | Per-survey latest completed as primary, with an optional clearly labeled company-wide recent-results shortcut. This keeps different survey datasets from being silently conflated. Needs explicit approval of scope |
|2 Uncertainty versus substantive gaps | unverified_context/unassessed entries share gaps collection with evidence-backed comparisons; source/context can be absent | Separate presentation/typed category; one mixed list with prominent type badges; omit unsupported entries | Retain uncertainty in a distinct Coverage and uncertainty section/type; reserve substantive gap presentation for context-and-evidence-backed comparisons. Preserve useful warnings without inventing a gap |
|3 API and Viewer contract | Form routes/consolidated results differ from literal REST checklist; Viewer also reads legacy own-company documents/jobs | Accept documented form-route equivalence and legacy reads; require literal API aliases; restrict Viewer to results/verbatims/export and essential analysis navigation | Accept existing form-route equivalents for MVP; restrict Viewer legacy document/job access if the original results-only role is authoritative. These are two separate contract choices requiring approval, not silent permission changes |
|4 Sentiment acceptance | Saved baseline72.67% overall, with82/97 personalisation errors; original plan defines no sentiment cutoff | Measurement/disclosure only; explicit overall threshold; overall plus per-category floor and downstream review | Proposed initial target: >=85% overall and >=80% for each adequately sampled reviewed category on a separate held-out corpus, with full error/downstream rule review. Tiny categories reported without unsupported precision claims. These numbers are a proposal, not existing plan requirements; user must approve/adjust before tuning |
|5 Full1k/10k performance | Only10k ingestion and1k cached clustering evidence; full timing previously stopped by decision | Require both full workloads; require1k and explicitly defer10k; defer both and narrow capacity claims | Require one authorized1k full-pipeline measurement for MVP; explicitly defer10k inference if runtime budget is unacceptable, while retaining10k ingestion-limit/integrity tests and clearly withholding10k inference-readiness claims. Prior stop remains until approval; no timing job started |

## Recommended next action / Prompt 2

**Prompt 2 is needed.** Phase A is not complete because full regression is not green and native runtime readiness is unestablished.

It should address only remaining Phase A work:

1. Provide an already available/startable Docker or disposable native PostgreSQL17+pgvector environment, or explicitly authorize system setup separately. This prompt prohibited system installation; none was performed. Configure secrets privately by variable name, with a confirmed local disposable target and separate owner/app/worker roles.
2. Establish a canonical byte-preserving fixture/checkout procedure for the published-evaluation test and rerun the unchanged full suite outside sandbox process restrictions. If fixing attributes/test setup is necessary, propose and authorize that minimal change first; keep hash/source guarantees and saved artifacts intact.
3. Apply existing migrations/role provisioning/seed to that isolated target; verify pgvector, two tenants/six accounts and repeated seed behavior without altering schemas or production data.
4. Start app and worker separately under intended restricted roles; verify initialization, DB health, sessions and existing queue smoke behavior. Execute the native concurrency test with an explicit disposable TEST_DATABASE_URL; record actual passes rather than relying on embedded evidence.
5. Obtain explicit choices on the five decisions above and record them for later implementation. Do not start Phase B, change product logic, add Playwright, tune models or deploy as part of this closeout.

Prompt 1's investigation/report work has reached its permitted stopping point. This is a partial baseline restoration, not a claim that Phase A or the MVP is finished.

# Phase A, Prompt 4 — native PostgreSQL setup and validation

Date: 18 December 2026, Asia/Karachi. Repository `D:/Documents/Projects/Everwell`; branch `main`; commit `0f760d61754c771944275d29731331082dd805f5` matches the expected baseline.

**Phase A remains INCOMPLETE. Nothing was installed.** The official Windows installer requires administrator privileges, and the current process is not elevated. Prompt4 explicitly requires stopping when an operation needs administrator privileges. Installation was stopped before downloading/running an installer or requesting elevation. Native database/security/runtime/concurrency gates therefore remain blocked. Independent existing regression checks were run without changing the implementation.

## Repository and preservation

The starting tracked diff is exactly the previously approved one-line addition in `tests/published-evaluation.test.js`; existing completion reports are untracked user files. This is the expected Prompt3 state, not an unexpected discrepancy. The committed-adversarial-fixture copy remains present, and Prompt3 records416 passed/0 failed/1 skipped out of417.

Read the baseline, closeout, Prompt3, implementation-assessment and completion-roadmap reports. Existing reports, fixture correction, package.json and lockfile were hashed before work and compared afterward. None changed. This new report is the only authored file in Prompt4. No application, tests, schema, migration, role definition, fixture, attributes, integrity guard, queue or dependency was changed. No commit, push, deployment, PhaseB, product-decision implementation, inference or1k benchmark occurred.

## Requirements inspected from the repository

| Requirement | Existing implementation/configuration | Evidence limit |
| --- | --- | --- |
| PostgreSQL | Major17; intended test database/owner names everwell_test; loopback test port55432 in compose.testing.yaml | Configuration reference only; no container command used; no native connection settings invented |
| pgvector | Extension name vector; migration001 uses CREATE EXTENSION IF NOT EXISTS vector;003/007 use vector cache/dimension checks | Exact native extension version/build not installed or selected |
| Migration lifecycle | scripts/migrate.js sorts/applies001-007 transactionally, records schema_migrations and serializes runners | Inspected, not native execution |
| Setup | npm run db:setup runs existing migration and role scripts | Blocked without approved disposable target/private credentials |
| Runtime roles | everwell_app and everwell_worker; scripts/roles.js sets NOSUPERUSER/NOBYPASSRLS/NOCREATEDB/NOCREATEROLE and grants | Native role existence/privileges not queried |
| Queue function | claim_job; intended execution grant only to worker; five-minute claim lease in existing SQL | No actual function ACL/current_user/queue verification |
| Seed | Existing script expects everwell-demo/second-demo, each Admin/Analyst/Viewer; repeat seed retains existing accounts | No native seed execution |
| Runtime | server and worker call assertRuntimeRole; shared configuration requires DATABASE_URL and SESSION_SECRET | Actual restricted app/worker connection not established |
| Native suites | database.test.js and ingestion-http.test.js select TEST_DATABASE_URL; native-queue-concurrency.test.js skips without it | Other default suites can remain embedded; full-suite pass is not blanket native evidence |

All seven migration files remain present. No replacement schema/script or additional privilege was introduced. The existing native concurrency test covers two independent worker-role connections, locked-row skipping, distinct claims/tokens/PIDs and state; it does not by itself establish every lease/retry/recovery scenario.

## Installation investigation and precise stopping boundary

Current local checks found no psql,postgres,pg_ctl or pg_config on PATH, no PostgreSQL-named service, and no conventional Program Files PostgreSQL installation folders. No usable existing PostgreSQL17 installation was established. The Windows process-token check returned `CURRENT_TOKEN_IS_ADMIN=False`.

The [PostgreSQL official Windows download page](https://www.postgresql.org/download/windows/) directs Windows users to the EDB distribution and also describes a binary archive. [EDB's installation requirements](https://www.enterprisedb.com/docs/supported-open-source/postgresql/installing/requirements/) explicitly require administrator privileges for Windows installation. The graphical/service installation path therefore reaches the user's mandatory stop condition. No UAC prompt, RunAs, installer, service creation, firewall/security change or reboot was attempted.

The [pgvector upstream Windows instructions](https://github.com/pgvector/pgvector#windows) require Visual Studio C++ support and an administrator x64 Native Tools prompt for its nmake build/install path. `cl`, `nmake` and `msbuild` were not found on PATH; the conventional vswhere executable was absent. This does not prove build tools exist nowhere, but no usable matching toolchain/build was established. No trustworthy prebuilt pgvector binary was selected or downloaded for an exact PostgreSQL17 installation; compatibility is unverified, not failed by an attempted build.

The official PostgreSQL binary archive is an alternative packaging option, but a portable user-space cluster and a separately sourced extension were not silently substituted for the requested Windows installation/service validation. No native archive, third-party extension, package manager or toolchain was installed. Installer/admin and extension prerequisites remain explicit follow-up work; the integrity or database implementation was not weakened to bypass them.

| Installation verification | Status | Actual result |
| --- | --- | --- |
| PostgreSQL installation | Blocked | Administrator stop condition; not launched |
| Installed PostgreSQL exact version/path | Not attempted | No installation; no version/path to report |
| psql --version | Blocked | Executable absent; no version command could run |
| PostgreSQL service status | Blocked | No matching existing service found; none created |
| Actual connected server version | Blocked | No server connection |
| Compatible pgvector build/install | Blocked | No exact server installation/build; official build prerequisites not established |
| CREATE EXTENSION vector / extversion | Blocked | No disposable DB/server; no SQL attempted |

## Private configuration and disposable target

No .env exists. Presence-only checks show these names absent: DATABASE_URL,TEST_DATABASE_URL,SESSION_SECRET,SEED_PASSWORD,APP_DATABASE_PASSWORD,WORKER_DATABASE_PASSWORD. No values were printed, generated, stored in reports or invented. No installer superuser credential was supplied privately either; no default password was chosen.

Before native operations can continue, the user must privately configure the server/setup credentials and the named project variables on the machine. DATABASE_URL must select only the explicitly approved disposable target for setup and the correct restricted identity separately for app/worker runtime; TEST_DATABASE_URL must point exclusively at the positively identified disposable test DB. Owner credentials must never be used for runtime. Do not paste passwords or connection strings into ChatGPT or terminal/report output.

**No disposable database was created or identified.** Server/database identity, physical storage, production/development separation and extension version therefore have no native evidence. No connection to an existing/unidentified/development/production database was made. No database was dropped, recreated, reset or cleaned. No credentials or runtime configuration were fabricated.

## Native validation and runtime outcomes

| Check | Status | What ran |
| --- | --- | --- |
| Actual server17 and extension identity | Blocked | No native SQL |
| Migrations001-007/history/repeat behavior | Blocked | Script inspection only; no db:setup/db:migrate execution |
| Restricted role provisioning and ACLs | Blocked | No db:roles operation or native grant/identity query |
| current_user/session_user/superuser/bypassrls | Blocked | No actual role connection |
| Tenant seed/six accounts/repeat seed | Blocked | No native db:seed execution |
| Tenant A/B RLS/read/write isolation | Blocked | Existing embedded regression is separate evidence |
| Viewer enforcement | Blocked natively | Existing software tests retain current implementation; approved future permission change not implemented |
| App startup/native sessions/health | Blocked | Not started without verified native target/restricted credentials |
| Separate worker/native queue startup | Blocked | Not started without verified native target/restricted credentials |
| Two-connection native queue claims/lock contention/state | Blocked | Existing native test skipped because TEST_DATABASE_URL absent |
| Native lease/retry/recovery | Not attempted | No corresponding native execution; no pass claimed |
| Docker/Podman/WSL/virtualization | Not attempted | Excluded; no container/system-substitution actions |

No native test passed or failed: the required native assertions did not execute. Embedded software passes are not native proof.

## Regression checks actually executed

Independent regressions remained safe without native setup and used the existing installed locked Node dependencies. Runs used approved outside-sandbox execution only to avoid previously demonstrated child-process EPERM; that process-permission approval was not Windows administrator installation authorization.

| Command | Result |
| --- | --- |
| node --test --test-isolation=none --test-concurrency=1 tests/published-evaluation.test.js | Exit0;1 total,1 passed,0 failed,0 skipped; duration5410.7946ms |
| npm test | Exit0;417 total,416 passed,0 failed,1 skipped; duration51214.9616ms |
| git diff --check | Passed; exit0, no whitespace errors |

The native skip is the pre-existing TEST_DATABASE_URL condition in native-queue-concurrency.test.js. Default DB/HTTP integration uses PGlite when that variable is absent. These runs do not validate installation, service startup, native pgvector, runtime identities or native concurrency. The fixture correction and adversarial hash guard remain unchanged.

Logs: `%TEMP%/everwell-phase-a4-focused.log` and `%TEMP%/everwell-phase-a4-regression.log` (PowerShell output may be UTF-16). Prior-report/test/package preservation hashes: `%TEMP%/everwell-phase-a4-preservation.json`.

## Commands and inspections

Executed from repository:

```powershell
git branch --show-current
git rev-parse HEAD
git status --short
git diff -- tests/published-evaluation.test.js
Get-Command psql,postgres,pg_ctl,pg_config,cl,msbuild -ErrorAction SilentlyContinue | Select-Object Name,Source
Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'postgres' } | Select-Object Name,Status
Get-Command nmake,cl,msbuild -ErrorAction SilentlyContinue | Select-Object Name,Source
Test-Path -LiteralPath 'C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe'
node --test --test-isolation=none --test-concurrency=1 tests/published-evaluation.test.js > $env:TEMP\everwell-phase-a4-focused.log 2>&1
npm test > $env:TEMP\everwell-phase-a4-regression.log 2>&1
git diff --check
```

Additional read-only operations: WindowsIdentity/WindowsPrincipal administrator-role check; Python file hashes/UTF8 reads of required prior reports and presence checks of private variables/.env/standard PostgreSQL installation paths; Get-Content package/scripts/Compose reference/native test; Get-ChildItem migrations; rg native URL selection and assertRuntimeRole. Browsed the official PostgreSQL Windows page, EDB requirements/installation documentation and pgvector upstream documentation. No download or installer command was issued. No process elevation/installation was requested or rejected by automatic approval review.

## Next action and Phase A decision

**INCOMPLETE.** The concrete system action required is administrator execution of the official PostgreSQL17 Windows installer (server and required command-line tools only, no unrelated tools), followed by installation of pgvector built for that exact server/architecture. That must be handled by the user/administrator or under a separately authorized administrator-capable session; Prompt4 requires stopping at this boundary. If the upstream build route is used, Visual Studio C++ prerequisites and its administrator build/install action also need explicit scope resolution. Do not run an unknown binary or substitute an extension.

Please configure the required credentials privately on the machine once that installation is available; do not send secret values in chat. An explicit disposable target authorization is still required before setting setup/runtime URLs or creating/seeding that database. Only then can the existing setup, role/security/tenant/runtime/native-test steps run and produce actual supporting evidence.

No product decision needs reapproval: the seven active Prompt3 decisions remain recorded, with only the fixture correction implemented. Stop after this report; no PhaseB or deployment is authorized by this partial native setup investigation.


---

## Neon validation attempt ? 18 December 2026 (supersedes local-installation path)

The user subsequently authorized the dedicated hosted Neon target, without local installation, and privately configured the ignored .env. Earlier sections are retained as historical local-installation evidence. This section records the hosted attempt; no earlier report content is replaced.

### Actual connection evidence

Both configured URLs now use the same Neon host/database, direct rather than pooled connections, with sslmode=require. All six required private values are present and meet the project's checked minimum lengths. No values, hostname, connection string or password are reproduced here. Project/branch identity and parent history have not yet been independently established; the user identified the project as dedicated to PhaseA, but no branch identity was supplied.

Read-only queries using the existing pg driver returned:

| Check | Status | Actual result |
| --- | --- | --- |
| Hosted connection | Passed | Existing Node pg client connected successfully |
| Server major17 | Failed | version(): PostgreSQL18.7; server_version_num180007. This violates the requested major17 gate |
| Database name | Passed identity query | neondb; not by itself proof of disposable-project isolation |
| Setup role | Passed identity query | current_user=session_user=neondb_owner |
| Setup role attributes | Passed inspection | rolsuper=false, rolbypassrls=true, rolcreaterole=true, rolcreatedb=true, rolinherit=true |
| Membership | Passed inspection | neondb_owner inherits neon_superuser; admin_option=false, set_option=true |
| Restricted runtime roles | Not attempted | everwell_app/everwell_worker absent from matching role results; no provisioning |
| Client TLS | Passed | pg client TLS stream encrypted=true and authorized=true, checked without SQL on a separate connection |
| Backend SSL observation | Recorded, limited | pg_stat_ssl returned ssl=false for backend PID. This does not override observed authenticated TLS on the client connection; no end-to-end internal provider-hop claim is made |
| pgvector availability | Passed catalog inspection only | pg_available_extensions offers vector0.8.7; installed_version=null |
| Installed/functioning pgvector | Blocked | No CREATE EXTENSION, vector column or similarity operation executed |
| Existing relations | Passed metadata inspection | Nine neon_auth tables: account,invitation,jwks,member,organization,project_config,session,user,verification; no table contents queried |
| Disposable isolation/branch parent | Blocked | Existing managed-auth schema; no independent project/branch/parent verification or approval to alter inherited data |

**Stopped at PostgreSQL version mismatch as explicitly required.** No migration, extension installation, database/role creation or modification, grant, seed, runtime start or native test was executed. No database content was deleted or reset. neon_auth tables alone do not prove production/user data, but the target is not schema-empty and must not be assumed disposable without further identity/history verification.

The setup role's neon_superuser membership and BYPASSRLS are not acceptable app/worker runtime credentials. No runtime security approval follows from this successful administrative connection. Restricted role creation/password policy, SET ROLE permissions, security-definer behavior and actual tenant isolation remain unverified provider capabilities.

### Commands/query scope

Presence-only configuration validation imported dotenv/config and parsed URLs in memory; it printed only booleans for Neon/direct/SSL/same-target checks. The first pg client executed SELECT version(), current_setting('server_version_num'), current_database(), current_user, session_user and pg_stat_ssl; metadata SELECTs against pg_roles,pg_auth_members,pg_tables and pg_available_extensions. The second client inspected its existing TLS stream flags only, with no SQL. Both clients closed after inspection. Errors were sanitized to code/type rather than raw connection data. No provider API token, console automation or project settings change was used.

Neon connection checks were not regression-test runs. The last actual full regression remains the earlier Prompt4 result:417 total,416 passed,0 failed,1 native skip. It was run without TEST_DATABASE_URL. It is not a hosted/native pass; no full suite was launched against this newly configured PostgreSQL18 target.

### Remaining gates and next action

PhaseA remains **INCOMPLETE**. Migrations001-007/history/idempotence, runtime role ACL/RLS, six-account/two-tenant seed, actual app/worker startup, hosted native integration and two-connection concurrency are all Blocked by the major-version/isolation gates; their assertions did not run.

Privately update both URLs to an explicitly dedicated disposable **PostgreSQL17** Neon target, keeping direct SSL connections. Supply only the non-secret project, branch and database names plus whether the branch was freshly created or inherited from a parent. Confirm that any existing managed-auth data is disposable or select a fresh test database/target without it. Do not drop, recreate, migrate or repurpose the existing PostgreSQL18 database to bypass the gate. Do not paste secrets into chat.

No software installation, architecture/dependency/test/schema/security change, model call, performance benchmark, commit, push, PhaseB or deployment occurred. Existing approved fixture correction and historical reports are preserved; only this hosted-attempt section was appended to the requested report.

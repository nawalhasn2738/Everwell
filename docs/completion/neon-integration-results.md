# Neon integration execution results

Date: 18 December 2026 (Asia/Karachi). This report covers the later, explicitly authorized Neon setup and integration request. Historical Phase A reports remain unchanged; this is not a claim that their PostgreSQL 17 requirements passed on PostgreSQL 18.

## Target and deployment

- Organization: `org-purple-hill-12928373`.
- Project: `wandering-sky-60616421` (`everwell-backend-DB`), `aws-ap-southeast-1`.
- Linked branch: `production`, ID `br-wandering-art-bie630on`.
- Actual hosted PostgreSQL: **18.7**, with vector enabled through the existing migrations.
- Disposable native-test branch: `everwell-qa-integration-20261218`, ID `br-quiet-lab-bifm2056`, inherited from production. It contains inherited data and is not an empty database. Test writes and test-role password changes on this branch do not modify its parent.
- `neon deploy` exited **0**, provisioning the declared services and pulling their environment variables. The deployed public hello function returns HTTP 200 with `Hello from Neon Functions` at https://br-wandering-art-bie630on-hello.compute.c-5.ap-southeast-1.aws.neon.tech/ .
- The Express app and worker run locally; the web application has not been published to a public host. Local address: http://localhost:3000 .

## Configuration and tooling changes

Neon CLI 9.19.3 was installed. The seven Neon agent skills are installed and current. The existing Neon plugin MCP configuration uses OAuth at `https://mcp.neon.tech/mcp`; no duplicate MCP entry was added. That MCP server is not exposed as a live tool in this chat, so execution used the authenticated CLI and application clients. Initialization installed Neon tooling for detected coding agents; existing configuration was retained.

`.neon` links the project and production branch and is Git-ignored. `neon.ts` declares managed Auth, AI Gateway, Realtime preview, a private uploads bucket, and the hello function. Non-default newly created branches receive the generated seven-day TTL policy. `hello.ts` contains the static health function.

The existing ignored `.env` was privately backed up before changes. Existing user-supplied secrets were retained. Deployment supplied the Neon service variables; restricted `APP_DATABASE_URL` and `WORKER_DATABASE_URL`, `UPLOAD_STORAGE=neon`, `LLM_API_BACKEND=neon`, and the function URL were configured. `TEST_DATABASE_URL` now targets the dedicated QA branch. No credentials are included in this report. `.env`, `.neon`, and the generated smoke ledger were confirmed ignored by Git.

Added runtime packages: `@neon/config`, `@neon/env`, `@neon/auth`, `@aws-sdk/client-s3`, `@neon/realtime`, and `ws`; development packages: TypeScript and Node type definitions. Updated `package.json` and lockfile. Installation audit reported zero vulnerabilities.

## Application and test changes

- `scripts/roles.js`: support managed administrative roles without unsupported superuser alterations, while rejecting elevated runtime roles or inherited superuser/RLS-bypass privileges. Production application and worker roles are separate, non-superuser, non-bypass roles without role/database creation privileges.
- `src/config.js`, `src/worker/index.js`: separate restricted app/worker connections and reject connections targeting a different active Neon branch/database. Require the separate worker URL when the separate app URL is configured.
- `src/neon/storage.js`, `src/services/ingestion.js`: private S3-compatible uploads, tenant-scoped keys, conditional creation, size checks, bounded timeouts, and existing source-hash reverification. Local storage remains available when Neon storage is not selected.
- `src/neon/auth.js`, `src/services/auth.js`, `src/routes/auth.js`, `src/views/login.ejs`: optional Neon sign-in alongside existing login. Verified Neon identity must match an existing active company membership; Everwell membership remains authoritative for roles. Provider cookies remain server-side. No seed identities were silently migrated or verified.
- `src/neon/routes.js`, `src/app.js`: administrator-only integration diagnostics and function/gateway calls, with branch identity checks and sanitized responses.
- `src/analysis/config.js`, `provider.js`, `engine.js`, `src/services/results.js`, `src/views/analysis.ejs`: optional Neon OpenAI-compatible gateway backend, supported default models, backend-specific cache identity, existing strict result validation, and safe exported configuration without tokens. Existing direct OpenAI/Ollama paths remain available.
- `scripts/build.js`, `tsconfig.json`, package scripts: JavaScript syntax, EJS compilation, and Neon policy/function type validation. There is no client bundler in this Express/EJS architecture.
- `scripts/verify-neon.js`: explicit write-enabled, branch-pinned live verification with labeled synthetic fixtures, separate service outcomes, and nonzero exit for blockers. Refuses fixture writes if the running application's branch differs from the verifier.
- `tests/neon-integration.test.js`: six additional security/configuration/API checks.
- `tests/database.test.js`: reserve a real native database session for session-scoped `SET ROLE` tests. A pool can replace its connection after an expected permission failure; the old harness consequently lost its role. Assertions were preserved. Independent concurrency tests still use separate connections.
- `docs/NEON_SETUP.md`: setup, architecture, blocker, and safe test-lane instructions.
- The previously approved fixture correction in `tests/published-evaluation.test.js` remains intact; the committed fixture and integrity/hash guard were not replaced.

Production migrations 001–007 and seed operations were run and repeated successfully. The seed provides two demo companies and six users. Production role flags were verified over actual direct connections. A separate direct app-role tenant-isolation check returned zero company-A responses while scoped to company B. Only QA received non-inheriting administrative `SET ROLE` membership needed by the native harness. No schema migration was rewritten, Docker/WSL installed, billing changed, commit pushed, or production web host deployed.

## Final verification evidence

`npm run build` exited **0**:

```text
Build passed: 123 JavaScript modules, 20 EJS templates, Neon policy and function types. Express runs native JavaScript; no client bundler is required.
```

The full embedded regression lane deliberately excluded `.env` loading, so it did not touch a hosted database. `npm test` exited **0**:

```text
tests 423
pass 422
fail 0
skipped 1
duration_ms 30176.5168
```

The skip is the native-only check in this lane. Native validation was executed separately against the disposable QA branch:

```text
node --test --test-isolation=none --test-concurrency=1 tests/database.test.js tests/ingestion-http.test.js tests/native-queue-concurrency.test.js
tests 21
pass 21
fail 0
skipped 0
duration_ms 105809.2025
```

This includes real tenant-role enforcement, ingestion HTTP behavior, and two-connection queue locking without duplicate ownership. An initial QA run had 19 passing and two failed test entries because of the session-losing harness; all 21 passed after the harness correction. No assertion was relaxed.

Final `npm run verify:neon`: **14 passed, zero failed, three blocked; exit 2**. This exit deliberately reports incomplete acceptance rather than success. Live smoke results and remaining blockers are recorded below. Detailed generated evidence is in ignored `tmp/neon-integration-results.json`; terminal logs are in the user's temporary directory under `everwell-neon-*-final.log`. The final retained synthetic survey is `d0f3ccca-72a2-476d-8962-a03ef39079dc`; its completed worker job is `72027673-7524-4873-8dcb-1fb678db9244`.

| Live check | Result |
| --- | --- |
| App health | HTTP 200 |
| Actual app connection | `everwell_app`; superuser and RLS-bypass flags false |
| Existing local login/session/logout | Login 302, restored session 200, logout 302 |
| Administrator-only integration routes | HTTP 200 for administrator |
| Deployed function through app | HTTP 200, exact expected response |
| AI Gateway catalog | HTTP 200; 25 models, zero enabled |
| Viewer authorization | Write and administrator integration access denied with 403 |
| Private storage ingestion | Upload 302, mapping 302, validation 200; source read/hash reverified |
| Foreign tenant access | Foreign survey 404 with successful own-tenant control |
| Restricted worker | Exact queued foundation job completed |
| Neon invalid credentials | HTTP 401 |
| Neon anonymous provider session | Successful null-session response |
| Neon positive company-member login | **Blocked:** verified account credentials not configured |
| Actual gateway inference | **Blocked:** HTTP 403, models require paid-plan credits |
| Realtime connectivity | Constant-data `SELECT 1 AS readiness` subscription received data |
| Tenant Realtime subscriptions | **Blocked:** provider does not support RLS-protected tables |

Positive managed login requires private `NEON_TEST_EMAIL`, `NEON_TEST_PASSWORD`, and `NEON_TEST_COMPANY` for a verified account matching an existing membership. Platform CLI sign-in is not an application-user sign-in. No such credentials were invented.

AI inference and embeddings cannot be claimed successful: the actual supported-model request was rejected with HTTP 403. No billing plan was enabled, fallback model substituted, or successful classification claimed.

Tenant Realtime is not integrated into private tenant-table UI flows because doing so would conflict with enforced RLS. Existing authenticated polling remains. Only service connectivity with constant data passed; this is not proof of tenant-data realtime behavior. Resolving that requires a separately reviewed compatible architecture/provider capability.

## Execution incident and unresolved mitigation

An initial regression attempt set `TEST_DATABASE_URL` to an empty PowerShell environment value. PowerShell removed the variable and dotenv reloaded the older target from `.env`. The run consequently reached the **previously configured Neon target**, distinct from current production and QA, rather than remaining isolated. It recorded 403 test entries, 400 passing and three failing, and performed committed migration/provision/seed/test-fixture setup before failing native role switching.

A read-only inspection of that older target found seven migration records, six companies, and 14 users. These are observed totals, not a claim that every row was created by this run. Both `everwell_app` and `everwell_worker` remained login-enabled with the suite's known test passwords. This is an unresolved credential exposure on that older target. No destructive cleanup, data deletion, or password change on that target was attempted.

The current test URL was retargeted to QA. Embedded tests now use an explicitly empty dotenv file instead of relying on an empty environment assignment. Branch guards were added before live fixture writes and runtime startup.

The user explicitly approved disabling the two older-target logins. The mitigation verified that the older hostname differs from current production and QA, then committed only `ALTER ROLE everwell_app NOLOGIN` and `ALTER ROLE everwell_worker NOLOGIN` in one transaction. Verification returned `rolcanlogin=false` for both roles. The SQL transaction committed successfully; PowerShell reported a nonzero wrapper exit after Node emitted a PostgreSQL SSL-mode warning on stderr. No records were deleted and current production/QA roles were not altered. NOLOGIN prevents new connections; it does not terminate any sessions already established. Before re-enabling either older-target role, replace its test password with a private value.

An additional proposed unscoped private-table Realtime diagnostic was rejected by automatic approval review because it could transmit private analysis identifiers/status/progress. It did not execute. A constant-data probe was used instead and passed; the rejection was not bypassed.

## Completion boundary

Build, embedded regressions, disposable native PostgreSQL checks, private storage, restricted worker execution, function calls, and service connectivity were validated. Full requested service acceptance remains incomplete for the three explicitly blocked checks above. Synthetic live smoke records and the QA branch were retained for inspection. Existing historical assessment and Phase A reports were preserved.

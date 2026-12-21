# Neon integration blocker assessment and next steps

Assessment date: 18 December 2026, Asia/Karachi.

This assessment read local files only. No Neon API/database connection, application request, migration, seed, test execution, credential change, environment change, role change, deployment, commit, or push was performed. The only authored file is this report. URL comparisons parsed existing private files in memory and emitted only database names and comparison booleans. Connection strings, hosts, passwords, tokens, and private account identities are omitted.

## Findings and evidence limits

The three service blockers remain open. The old-target login-disable approval is **not pending**: the latest execution report records the user's approval and a committed NOLOGIN transaction for both roles. Its earlier paragraph describing login-enabled roles is a historical observation, superseded by that later mitigation paragraph. No fresh server verification was authorized or performed for this assessment.

| Blocker/check | Exact existing evidence | Status and impact |
| --- | --- | --- |
| `gateway.inference` | Actual embedding request: HTTP 403, `retryable=false`; catalog HTTP 200, 25 models, zero enabled. Prior assessment identifies catalog reason `paid_plan_required`. | Open: account/model entitlement or credits needed. Affects configured application AI execution, not just evaluation. |
| `auth.neon-positive-company-login` | Verifier recorded a prerequisite message, not a provider error: requires private `NEON_TEST_EMAIL`, `NEON_TEST_PASSWORD`, `NEON_TEST_COMPANY`. All three are absent in the current local file. | Open: verified managed-Auth application account matching an active Everwell company membership is needed. |
| `realtime.tenant-tables` | Verifier records documented RLS incompatibility. Only `SELECT 1 AS readiness` received data. Private-table diagnostic did not execute. | Open architectural incompatibility with required enforced tenant RLS; tenant subscriptions are not implemented or proven. |

Sources: `neon-integration-results.md`, ignored `tmp/neon-integration-results.json`, existing temporary smoke/native/regression logs, `docs/NEON_SETUP.md`, and source files named below. Provider behavior statements below describe these recorded results and the installed documentation snapshot, not a newly checked current service capability.

## 1. Intended targets and current local configuration

| Purpose | Non-secret identity | What is established |
| --- | --- | --- |
| Earlier hosted Phase A selection | User named project `divine-firefly-50953183`, branch `br-shiny-river-bib68u0t`, organization `org-purple-hill-12928373`; historical connection reported database `neondb`. Human-readable branch/project display names are not established. | These are the earlier user-supplied identifiers. The historical Phase A report explicitly says project/branch mapping was not independently established. It measured PostgreSQL **18.7**, despite the requested 17 gate. |
| Later authorized integration | Project `wandering-sky-60616421`, display name `everwell-backend-DB`; branch `production`, ID `br-wandering-art-bie630on`; database `neondb`. | Current `.neon` and integration evidence agree. Actual recorded version is **18.7**. |
| Native 21-test run | Same later project; branch `everwell-qa-integration-20261218`, ID `br-quiet-lab-bifm2056`; database `neondb`. | Saved branch metadata, saved QA URL comparison, final native log and execution report identify the disposable QA child of production. It inherited data and PostgreSQL 18.7; it was not a PostgreSQL 17 run. |
| Mistakenly modified older target | Database `neondb` reached through the pre-init backup's `TEST_DATABASE_URL`. | Local endpoint comparison confirms it differs from both current production and QA. Earlier user-supplied project/branch above are the historical candidate, **not a proven endpoint-to-project mapping**. Do not present that association as verified. |

**There is no evidenced PostgreSQL 17 Neon target.** The exact project/branch/database for a compliant PostgreSQL 17 environment remains unestablished. Naming an earlier project does not prove its version or map the older connection to that branch. The safe next identity action is for the user to inspect the Neon console and provide the non-secret mapping and version; no credentials need to be shared. Do not migrate, reset, downgrade, or reconfigure a target to resolve this ambiguity.

Read-only local `.env` assessment:

- `DATABASE_URL` is pooled; `DATABASE_URL_UNPOOLED` is direct. Their database names and endpoint identity agree after normalizing the pooler suffix. Raw hostname inequality here is expected, not evidence of different branches.
- `APP_DATABASE_URL` and `WORKER_DATABASE_URL` match the direct production endpoint/database. The startup branch/database guard is present in `src/config.js`.
- `TEST_DATABASE_URL` matches the saved QA connection's endpoint/database and differs from production and the older target. All database names are `neondb`; the branch/endpoint distinction matters.
- `.neon`, `NEON_BRANCH`, and `NEON_BRANCH_ID` identify production in the later project.

Thus local routing is consistent with the later PostgreSQL 18 integration. This does **not** establish live credential validity, server availability, PostgreSQL 17 compliance, current remote branch lifecycle, or the environment inherited by an already running process. No connection was made to verify those claims. The existing verifier is production-pinned and writes synthetic records: it must not be run during a read-only investigation, nor casually repointed for QA without reviewing all service targets.

## 2. AI Gateway

The backend is Neon AI Gateway using the existing OpenAI-compatible provider adapter (`LLM_API_BACKEND=neon`, provider `openai`), rather than a successful direct OpenAI subscription. Defaults in `src/analysis/config.js` are `qwen3-next-80b-a3b-instruct` and `qwen3-embedding-0-6b` with 1024-dimensional embeddings. Gateway secrets remain server-side.

The failed live operation was an embedding request; no successful live classification or embedding is evidenced. The exact saved smoke error is `{reason: "No enabled models/credits", http: 403, retryable: false}`. The saved ledger does not preserve the full provider error body. The earlier result attributes disabled models to `paid_plan_required`; this assessment does not invent an exact credit amount, price, or billing plan from that label.

This blocks real survey analysis needing uncached embeddings/classification through the currently selected backend. Queue foundation checks, local login, storage ingestion, and non-AI views can work independently; a completed foundation job does not prove the AI pipeline. Fully cached work might avoid a provider call, but cannot establish live inference readiness.

User action: review the project's Gateway billing/model-access page, confirm an acceptable spending limit and model entitlement, and explicitly authorize any paid activation. No purchase/provider switch is part of this assessment. After that authorization and activation, separately authorize a minimal synthetic inference and end-to-end analysis run.

Closure requires: catalog access for the selected embedding and chat models; successful actual embedding with expected dimensions; strict-schema classification with existing validators; and a small synthetic survey analysis completed by the restricted worker with correct persisted results and tenant isolation. The current verifier records `not attempted` when the catalog has enabled models: merely rerunning it after adding credits cannot close paid inference acceptance. A bounded test change or separate reviewed test will be needed, under implementation authorization.

## 3. Verified Neon application test account

This is a **test-account prerequisite for managed Neon Auth**, not CLI/account sign-in, PostgreSQL authentication, or app/worker role credentials. No evidence proves that a particular real user's email is unverified. The positive test did not submit credentials at all because the three optional test variables were missing.

`src/neon/auth.js` requires provider `emailVerified === true` and matching email. `src/services/auth.js` additionally requires an existing active Everwell user within the selected company; local membership determines permissions. No automatic signup/migration is implemented. The existing 401 check intentionally uses bad credentials for a seeded local user and can be rejected by either layer; it is not evidence of a real verified-account failure. The anonymous provider session check succeeded with no user.

User action: select/create a test application account in the **branch's managed Neon Auth**, verify its email through the normal provider email flow, and ensure that same email has an approved active Everwell company membership. If no such membership exists, its creation requires separate authorization; do not manufacture one or mark verification true in SQL. Then privately configure `NEON_TEST_EMAIL`, `NEON_TEST_PASSWORD`, and `NEON_TEST_COMPANY` (company slug) for the specifically approved test environment. Do not paste credentials into chat. None were configured here.

Closure requires actual app Neon sign-in returning 302 to `/`, restored authenticated `/analyses` returning 200, logout and subsequent denial; also unverified/unknown/inactive member denial, wrong-company denial, role enforcement, and provider-session expiry/revocation handling. Existing unit tests support the logic but do not replace positive live sign-in. A test can write sessions even without explicit SQL, so later execution needs write-capable test authorization.

## 4. Realtime and enforced RLS

Installed `neon-realtime/SKILL.md` and `references/queries.md` document rejection of RLS-enabled tables (`upstream_rejected`; documented diagnostic wording includes `unsupported query: row security`). This is documentation evidence, **not an error captured from an executed tenant-table subscription**. The rejected private diagnostic was not run, and no approval bypass was attempted.

`neon.ts` enables the service. `scripts/verify-neon.js` uses a server-side secret to subscribe to constant SQL. The recorded `data` callback establishes SDK/service connectivity only. There are no production tenant live-query endpoints or frontend subscriptions; `src/neon/routes.js` explicitly reports the block and retains authenticated polling. SQL migrations enable and FORCE RLS on tenant tables. Existing direct PostgreSQL tenant checks passed; those are distinct from Realtime authorization.

Unverified: tenant-scoped initial snapshots and updates, forged tenant parameters, absence of cross-tenant events, unauthenticated access, membership revocation, reconnection, and tenant-context/session propagation through Realtime. A query WHERE clause alone is not proof that the service enforces the existing RLS model. Disabling RLS, adding a bypass role, or exposing the server secret is not an acceptable closure.

Safe future compatibility experiment: after separate permission for creating a fresh **non-inherited, synthetic-only disposable environment**, create a minimal two-tenant canary table with only fabricated identifiers and marker strings, enable and FORCE the same RLS policy, and use least-privilege identities. Subscribe only to its explicitly named synthetic columns, never `analyses`, IDs/status/progress from real rows, or private tables copied from production. Capture only sanitized error codes or pass/fail counts. Expect rejection under the installed provider documentation. If rejected, record incompatibility and stop. A constant query or empty-result query cannot prove tenant isolation. If the provider later supports RLS, test both tenants, missing context, spoofing, writes/updates, revocation and reconnects before claiming support. This experiment was not executed.

Safest immediate product action is to retain authenticated polling and explicitly accept Realtime as deferred, or authorize a separate architecture assessment for an RLS-preserving push path. Neither option makes the requested tenant Realtime check pass; acceptance scope must be explicit.

## 5. Older-target modifications and exposure

The initial full-suite command attempted to remove the test URL via an empty PowerShell assignment. Dotenv then reloaded the older URL. The recorded run had 403 entries: 400 passed, three failed, zero skipped. Logs show SQLSTATE 42501 and denied SET ROLE for each runtime role. Suite setup occurred before those failures and is not rolled back as one global transaction.

Source and report reconstruct these operations:

1. Migration runner acquired its advisory lock, ensured `schema_migrations`, and applied pending files among 001–007 in individually committed transactions. They create the extension/schema/tables/indexes/policies/functions and later analysis/recommendation structures. Seven migration records were observed afterward; there is no pre-run inventory proving which migrations were new versus already present.
2. `provisionRoles` created missing runtime roles, set their known suite passwords and restricted attributes, revoked PUBLIC schema CREATE, and granted the table/function permissions listed in `scripts/roles.js`. Successful provisioning commits independently.
3. Database-suite seed ran twice. It ensured `everwell-demo`/`second-demo` and Admin/Analyst/Viewer users, preserving existing users/password hashes on conflict.
4. Database suite inserted two `test-a-*`/`test-b-*` companies, two test admins and a tenant-B document before SET ROLE failed. Ingestion suite inserted two `ingest-a-*`/`ingest-b-*` companies and six users before its SET ROLE failure. These fixture inserts were not wrapped in a cleanup transaction. Post-run observed totals were six companies and 14 users, consistent with these setup paths, but exact ownership/newness of each row requires an authorized before/after audit. No successful later ingestion assertions or AI calls follow from those failures.
5. The native concurrency test also invokes migrations and attempts its own synthetic company/user/jobs before role switching; its finally block attempts fixture-only deletions. Existing aggregate totals do not certify every cleanup statement. Do not infer an exact retained job/document count or a row-level change manifest from them.
6. Subsequently, with explicit approval, only `ALTER ROLE everwell_app NOLOGIN` and `ALTER ROLE everwell_worker NOLOGIN` were committed on the older target. Verification in that transaction returned `rolcanlogin=false` for both. A PowerShell nonzero wrapper exit arose with a Node SSL-mode warning; the recorded SQL result says commit succeeded. No password rotation or session termination is evidenced.

Security exposure:

- Known test passwords were not rotated and should be treated as compromised, not as secret credentials. Existing evidence cannot prove their hashes changed; NOLOGIN prevents new direct logins even with a matching password. This assessment did not attempt authentication.
- Existing old-target inspection recorded both roles with superuser=false and BYPASSRLS=false. Provisioning specifies no database/role creation and refuses elevated ancestry on managed setup. Complete current memberships/effective ACLs were not captured; source is not a substitute for a fresh authorized privilege audit.
- App grants include SELECT on companies/users/documents/jobs and derived results; writes to uploads/responses/analyses/jobs; and SELECT/INSERT/UPDATE/DELETE on sessions. The users table contains password hashes; sessions contain session payloads and potentially provider cookies. Worker grants include survey/response/analysis access, caches/results/recommendations writes, and `claim_job()` execution. These are sensitive capabilities, not harmless test-only roles.
- Tenant RLS is enabled and forced in the migration design. Neither role has direct bypass flags, but RLS trusts `app.company_id`, which a database credential holder can set; do not treat application tenant scope as protection against someone possessing a runtime SQL credential. Sessions are not tenant-RLS-protected. Worker `claim_job()` is SECURITY DEFINER and deliberately claims across tenants. Actual effective scope on the older target remains unaudited.
- NOLOGIN does not end established sessions, remove grants, rotate passwords, or prevent authorized member roles from SET ROLE. There is no evidence of external misuse, nor evidence excluding it. Stored known credentials remain hazardous if LOGIN is later restored.

Safest proposed next security work, requiring new explicit approval: confirm older project/branch mapping; inspect only role flags, memberships, ACLs and session metadata; identify consumers; terminate affected established sessions only with explicit disruption approval; rotate each role to a unique private random secret through an approved secure channel while keeping NOLOGIN; update only approved consumers; re-enable LOGIN only if needed and after least-privilege review. Verify disabled-role connection rejection and/or rotated-secret login without printing secrets. Do not rerun `db:roles` or native suites there, drop roles, delete fixtures, or reset data as a shortcut. No additional NOLOGIN action is needed solely to repeat the completed mitigation.

## Ordered next actions and acceptance

1. **Identity/version decision:** user confirms the older endpoint-to-project/branch mapping in the console and whether strict PostgreSQL 17 validation remains required. If yes, identify an approved fresh disposable 17+pgvector environment; 18.7 evidence cannot close it. Preserve later integration resources.
2. **Complete old-target containment:** user separately authorizes metadata/session review and credential rotation; keep existing NOLOGIN in place. Approve session termination only after assessing client impact. No automatic cleanup.
3. **Provide managed Auth prerequisite:** verified application test identity plus approved matching active membership; privately configure the three test inputs in the approved environment, then authorize session-writing acceptance checks.
4. **Resolve model entitlement deliberately:** user reviews and explicitly approves budget/credits/model access, then authorizes minimal paid synthetic inference and worker tests. Fix the verifier's enabled-model coverage gap under separate implementation scope.
5. **Choose Realtime acceptance scope:** keep polling and defer the requirement, or authorize the isolated synthetic RLS compatibility experiment and an architecture review. No private-data probe and no RLS weakening.
6. **Execute only newly needed checks under new authorization:** capture target identity first, isolate synthetic fixtures from persistent development/production, test each unresolved behavior, and report paid requests and writes honestly. Repeat broader regression/build only if implementation changes warrant it. A clean all-service acceptance requires actual passing tests; provisioning/catalog/constant connectivity cannot substitute.

Already complete and not to repeat merely for this assessment: CLI/skills/MCP installation and sign-in; deployment of declared services/hello function; migrations 001–007 and demo seed on the later project; approved fixture correction/hash guard; restricted production role setup; build (123 JS modules, 20 EJS templates, policy/function type validation); embedded regression (422 passed, one native-only skip, zero failed); disposable native tests (21/21 on 18.7); private upload/hash reverification; existing local login/session/logout; Viewer and foreign-tenant denial; restricted foundation worker execution; Gateway catalog connectivity; constant-only Realtime connectivity; and approved older-target NOLOGIN mitigation. Historical evidence is not a new live-state guarantee.

No remediation or implementation was performed. Stop after this report.

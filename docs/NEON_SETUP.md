# Everwell on Neon

The existing Express/EJS modular monolith, pg driver, PostgreSQL sessions, tenant RLS and separate queue worker are retained. Neon CLI manages services through `neon.ts`; `.neon` and private environment files are Git-ignored. The current linked project is `wandering-sky-60616421`, branch `production` (`br-wandering-art-bie630on`), region `aws-ap-southeast-1`, PostgreSQL18.7. Earlier PhaseA PostgreSQL17 reports remain historical and are not rewritten as18 verification.

## Commands

```powershell
npm run build
npm start
# In a second terminal:
npm run worker
# Live checks: creates a tagged demo survey/object and queue job:
npm run verify:neon
```

`build` checks native JavaScript syntax, compiles every EJS template and type-checks `neon.ts`/`hello.ts`. Express needs no bundler. The web app runs locally at `http://localhost:3000`; the remote deployed `hello` Function is not a public deployment of the Express frontend or worker.

The live verifier is explicitly pinned to this project/branch. Exit0 means all checks passed; exit1 means a check failed; exit2 means required checks remain blocked. Its private, Git-ignored ledger is `tmp/neon-integration-results.json`. Do not mistake configured services, a model catalog response, or a constant Realtime query for a fully verified analysis/login/live-progress workflow.

## Private configuration

`neon deploy` pulls managed variables into the existing ignored `.env`. Never display or commit its values. Existing files were backed up privately before pulls. The supplied setup connection remains administrative; it is not used by the app or worker.

| Names | Use |
| --- | --- |
| DATABASE_URL / DATABASE_URL_UNPOOLED | Neon-managed setup connections; use direct connection for migrations/session semantics |
| APP_DATABASE_URL | Separate direct everwell_app connection, preferred by readConfig for web runtime |
| WORKER_DATABASE_URL | Separate direct everwell_worker connection for queue runtime |
| TEST_DATABASE_URL | Dedicated QA branch only, never production. Current target is br-quiet-lab-bifm2056 |
| SESSION_SECRET / SEED_PASSWORD | User-supplied local session/seed secrets, retained privately |
| APP_DATABASE_PASSWORD / WORKER_DATABASE_PASSWORD | User-supplied role credentials, used to configure runtime identities |
| UPLOAD_STORAGE=neon | Select private Neon storage; omit for existing local filesystem behavior |
| AWS_ENDPOINT_URL_S3 / AWS_REGION / AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY | Pulled Neon private S3 endpoint/credential; used only on server |
| NEON_UPLOAD_BUCKET | Optional bucket name; defaults to declared uploads |
| NEON_AUTH_BASE_URL | Enables optional Neon sign-in on existing login form |
| APP_ORIGIN | Explicit app origin for server-side auth; defaults to localhost3000; configure for another host/port |
| NEON_FUNCTION_URL | Deployed hello function endpoint used by the authenticated integration check |
| LLM_API_BACKEND=neon | Select Neon as backend for the existing OpenAI-compatible provider; token stays out of snapshots |
| NEON_AI_GATEWAY_BASE_URL / NEON_AI_GATEWAY_TOKEN | Pulled private gateway configuration |
| NEON_LLM_MODEL / NEON_EMBEDDING_MODEL | Optional catalog IDs; current defaults qwen3-next-80b-a3b-instruct / qwen3-embedding-0-6b; default dimension1024 for this backend |
| NEON_REALTIME_URL / NEON_REALTIME_SECRET | Pulled service connection/sealing credential; keep secret server-side |
| NEON_TEST_EMAIL / NEON_TEST_PASSWORD / NEON_TEST_COMPANY | Optional private positive-login test account; must be email-verified in Neon and already a member of that company in Everwell |

Changing `LLM_PROVIDER` to ollama still selects the existing local adapter. Neon uses `/v1/chat/completions` with strict schemas and `/v1/embeddings`, preserving untrusted-source prompts and downstream quote/count validators. Run metadata/cache keys record the backend; embedding_cache.provider remains `openai` to describe its existing API adapter, with `apiBackend=neon` separately identifying the service. No schema migration was needed for the adapter.

## Security and compatibility

- Startup uses direct restricted-role connections. Roles are NOSUPERUSER/NOBYPASSRLS/NOCREATEDB/NOCREATEROLE. Managed provisioning checks for dangerous inherited memberships and refuses elevated existing roles; it does not ask a managed administrator to alter unsupported superuser flags.
- After changing branches, stop/restart the app and worker and regenerate their restricted URLs for the new target. Startup rejects restricted connections whose host/database differs from the active unpooled branch target; the live verifier also checks the running app's branch identity before writing fixtures.
- Neon Auth is an additional sign-in method, not automatic migration or public account provisioning. A verified provider email must match an active company membership. Roles stay in Everwell. Provider cookies stay in the PostgreSQL-backed server session; the browser receives the existing opaque session cookie. Existing local seeded login remains available.
- Uploads use private bucket `uploads`, keyed by company UUID/file UUID. Authorization precedes storage access. Existing source hash, raw-cell verification, invalid dataset rejection and source-report re-verification still run. No public bucket/presigned access was added.
- Admin-only `/integrations/neon`, `/function` and `/models` expose bounded status/model metadata, never credentials or private object keys. Viewer/Analyst cannot call them.
- [Neon's Realtime query guidance](https://neon.com/docs/realtime/guides/queries) says RLS-protected tables are unsupported. Everwell retains FORCE RLS and authenticated progress polling; no tenant live subscription is enabled. The verifier uses only `SELECT 1 AS readiness` for connectivity.
- AI inference requires model access/credits. The account currently reports25 models with enabled=false and paid_plan_required; the observed embedding request returns403. No billing changes or fallback to another paid provider are performed. See [Neon gateway credits](https://neon.com/docs/ai-gateway/prepaid-credits).

## Testing without touching hosted data

`.env` intentionally has a QA connection, so plain `npm test` selects native cases. For the embedded regression lane, prevent dotenv from loading that connection:

```powershell
# tmp/neon-no-database.env is an ignored, intentionally empty file.
$env:DOTENV_CONFIG_PATH = Join-Path (Get-Location) 'tmp\neon-no-database.env'
Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
npm test
```

Do not rely on `$env:TEST_DATABASE_URL=''` in Windows PowerShell: an empty assignment can remove the variable, allowing dotenv to reload a hosted value. Native checks must use a positively identified disposable branch. The QA branch inherits data/roles from production, and its test role passwords may change; none of those changes apply back to its parent. It is not empty and is not a production substitute.

Existing native commands (with TEST_DATABASE_URL explicitly set to QA privately):

```text
node --test --test-isolation=none --test-concurrency=1 tests/database.test.js tests/ingestion-http.test.js tests/native-queue-concurrency.test.js
```

The native database suite reserves a real session because SET ROLE is session-scoped; pg.Pool.query replaces a client after expected permission failures. No assertions are removed or relaxed. The concurrency suite separately uses independent connections/backend PIDs. QA setup identity has non-inheriting SET ROLE membership for those tests; production runtime roles do not gain administrator membership.

## QA credential separation

Embedded PGlite role-provisioning tests generate independent role passwords in memory and do not read environment credentials. Native setup-capable tests require an explicitly disposable `TEST_DATABASE_URL` plus independent private `TEST_APP_DATABASE_PASSWORD` and `TEST_WORKER_DATABASE_PASSWORD` (at least sixteen characters each), validated before pool creation. Native setup still migrates/provisions roles on its selected target; do not run it on an existing hosted QA or production database without separate authorization. No native setup was run in the credential refactor.

Read/fixture QA tools use existing-role `OLLAMA_QA_APP_PASSWORD` and `OLLAMA_QA_WORKER_PASSWORD`, a separate private source from setup-capable tests. They never extract test-source passwords or provision roles. The old reuse flag is rejected; branch identity must be explicit where required. Existing private configuration is retained untouched. Historical passwords may still be active on hosted QA: removing them from source does not rotate them or remove them from Git history. Rotation requires separate approval.

# Secure QA rotation implementation and execution evidence

## Execution complete — 22 December 2026

The user explicitly approved both hosted phases. **Both QA role passwords were rotated once and verified; the complete guarded ten-check native acceptance suite passed on PostgreSQL 18.7.** [Detailed sanitized evidence](qa-rotation-execution-evidence.json).

An initial operation-schema mismatch stopped execution after encrypted app-secret capture. Neon returned a project-scoped `epc_sync` dependency without a branch identifier. Four targeted recovery/API regressions passed after a narrow anchored-dependency correction; the saved app operation was resumed without repeating its reset, and the worker reset then completed. The correction still rejects foreign projects, branches, endpoints, unknown project-scoped actions and unanchored dependencies. [Provider operation examples](https://github.com/neondatabase/website/blob/main/content/docs/manage/databases.md).

Fresh independent authentication passed for both roles, with LOGIN/no-superuser/no-BYPASSRLS/no-CREATEDB/no-CREATEROLE preserved and the exact captured grants/memberships and broader security hash unchanged. New private-store credentials and actual redaction were verified without printing values. Original private files remain unchanged; a separate encrypted store and browser configuration were published. The six reviewed URI-pattern matches are unchanged local examples, environment substitutions or rejected-input fixtures, not the new QA credentials.

Native fixture run `b995efbc-888f-4629-abdb-f15273d67628` retained companies `9bd68f29-35af-4204-9191-efdae9c11636` and `462609c4-c8d6-4d0b-bffd-3dbbec936f9b`. All ten checks below executed and passed, including actual restricted-role sessions, PostgreSQL RLS, atomic analysis publication/export, retries/exhaustion, stale ownership fencing and distinct-backend SKIP LOCKED behavior. Postflight role/grant hash matched the rotation baseline, with zero pending/running jobs and zero app/worker sessions. No paid/live inference or legacy setup/provisioning/migration/cleanup path was used.

Final isolated `npm test`: **458 total, 457 passed, zero failed, one legacy native-only skip; 76.913 seconds**. Final build: **141 JavaScript modules, 20 EJS templates and policy/function types passed**. Final logs: `tmp/qa-rotation-postexecution-local.log`, `tmp/qa-rotation-postexecution-build.log`. These are separate from the ten actual hosted native checks. There is no remaining blocker within the approved rotation/native fixture scope; historical password-negative probes, legacy migration/upgrade setup paths and broader product acceptance remain outside this result.

The pre-execution implementation record below is retained as history; its approval-pending and NOT RUN statuses are superseded by the execution evidence above.

21 December 2026, Asia/Karachi. Base HEAD `9a79677727491e3c9aaad5f04c4c69e24270062f`, branch `main`. Existing work and frozen evidence are preserved. Nothing staged, committed, pushed or deployed.

## Implemented behavior

| File | Purpose |
| --- | --- |
| `scripts/rotate-qa-credentials.js` | Explicit project/branch/database arguments; distinct preflight versus reset-approval mode; sanitized output/errors only |
| `scripts/lib/qa-identity.js` | Exact QA allowlist; production/default/unknown/missing/ambiguous identity rejection; direct TLS-validated connection; no credential fallback |
| `scripts/lib/qa-neon.js` | Pinned management GET/reset operations, private OAuth handling, bounded polling without automatic POST retry, read-only catalog inspection and fresh restricted-role authentication |
| `scripts/lib/qa-rotation.js` | Approval gate, role/grant/queue/session baseline checks, two independent resets, encrypted journal transitions, recovery without old-password rollback, final authentication and publication checks |
| `scripts/lib/qa-private-store.js` | Windows DPAPI CurrentUser, owner-only directory ACL, encrypted atomic file replacement and concurrency lock; duplicate config detection; new private browser config preserving the original |
| `scripts/lib/existing-qa.js` | Explicit verified encrypted-store loading, rejecting mixed or mismatched credential sources; existing explicit private environment pair remains supported |
| `scripts/lib/e2e-report-privacy.mjs`, `tests/e2e/lib/environment.mjs` | Load the selected private store for authentication/redaction; reject conflicting sources; retain legacy-reuse denial |
| `scripts/verify-qa-native.js`, `scripts/lib/qa-native-checks.js` | Separately gated native-only acceptance runner; no migration, provisioning, seed, role reset or historical-fixture cleanup |
| `tests/qa-rotation.test.js` | Identity, approval, ACL/DPAPI, publication, API, partial failure, recovery, native-write gate and redaction regressions |

The private destination is `tmp/qa-secrets/credentials.dpapi.json`. Plaintext secrets exist only transiently in process memory. DPAPI calls receive private input on stdin with captured output, never password arguments or console echo. The new private browser config is `tmp/qa-secrets/browser.qa.json`; it contains a credential-file pointer, not role passwords. The source `.env`, `.neon` and original browser private configuration are preserved. All `tmp/` artifacts stay ignored.

Provider resets generate independent passwords under the documented Neon policy; the helper also requires at least sixteen characters and rejects equal or test-like results. No plaintext password SQL is issued. No claim is made that the provider supplies a 256-bit generator. If its returned value fails policy, the encrypted recovery journal is retained and execution stops; validation is not weakened.

The recovery journal saves a `requesting` state before each POST, encrypts the returned secret before polling, and stops on an uncertain result rather than sending another reset. Re-entry can finish a known pending operation but cannot automatically repeat an uncertain reset. Grants, role properties and memberships are never repaired or widened by this tool.

## Actual local verification

| Executed check | Result |
| --- | --- |
| Focused rotation, credential/privacy and embedded database/ingestion suite | 43 passed, zero failed/skipped; 45.988 seconds |
| Full `npm test` | 457 total: 456 passed, zero failed, one native-only skip; 73.834 seconds |
| Real Windows DPAPI + ACL/private publication regression | Passed with random synthetic secrets; encrypted roundtrip, no plaintext in stored bytes, original config unchanged, new config pointer preserved |
| `npm run build` | Passed: 141 JavaScript modules, 20 EJS templates, Neon policy/function types |
| Syntax checks | Affected modules checked with `node --check`; build checks all `.js` source |
| Secret scan and preservation | 398 tracked/proposed files scanned: zero exposed/configured-secret or hardcoded role-password matches; all 38 protected baseline evidence/dataset files unchanged |
| `git diff --check` | Passed; only Windows LF/CRLF normalization notices |
| Native hosted suite | NOT RUN: separate fixture-write approval required |
| Hosted resets | NOT RUN: explicit two-role reset approval required |

Local regression processes selected a nonexistent dotenv path and removed inherited hosted database variables. Embedded integration migration/provisioning functions operated only inside in-memory PGlite fixtures. The real Windows protection regression used a disposable synthetic directory below workspace `tmp/`; no actual QA credentials were collected or persisted. Logs remain ignored: `tmp/qa-rotation-local-final.log`, `tmp/qa-rotation-full-local-final.log`, `tmp/qa-rotation-build-final.log`.

## Actual hosted read-only preflight

Executed `scripts/rotate-qa-credentials.js` in **preflight mode only**, using the earlier explicit read-only approval. Identity:

- Project `wandering-sky-60616421`.
- Branch `br-quiet-lab-bifm2056` / `everwell-qa-integration-20261218`, non-default/non-primary.
- Database `neondb`, PostgreSQL `18.7 (70668ff2)`, pgvector `0.8.7`.
- Direct endpoint matched live control-plane metadata and differed from production configuration; no production or old-target connection was attempted.
- `everwell_app` and `everwell_worker`: LOGIN enabled, unexpired, no SUPERUSER/BYPASSRLS/CREATEDB/CREATEROLE/REPLICATION; no parent roles.
- Existing inbound owner membership graph matched the previously captured four edges; no grant changes.
- Captured 82 direct table grants and one routine grant matched earlier hashes. Broader role/ACL baseline SHA-256: `373b9fa1ad0f5d22bb404e7541be90172c255c4e03f40b7c0d86aa5983f16d59`.
- Pending/running jobs: zero. App/worker sessions: zero at inspection.
- All database inspection used server-enforced read-only connections and a read-only transaction. Former role passwords were not reconstructed or probed; current validity remains unknown.

## Native harness audit and supported execution

The legacy database suite runs migrations twice, alters role passwords/grants through provisioning, seeds existing demo company accounts and writes integration fixtures. The ingestion suite runs migrations/provisioning and performs mapped-response replacement. The legacy concurrency suite runs migrations and deletes its owned jobs/users/companies. Those setup paths are not safe password-preserving defaults for this task and were not executed.

The new guarded native runner uses the current installed schema, the verified DPAPI role credentials and two unique synthetic tenant IDs. Its ten checks cover migration-name/pgvector baseline, actual restricted logins, isolated fixture creation, PG sessions/CSRF/Viewer restrictions, CSV persistence/RLS, transaction rollback and foreign writes, concurrent deduplicated analysis and exports, retries/backoff, retry exhaustion, expired leases/stale cache/publication fencing, and two-connection SKIP LOCKED behavior. The fixture provider is injected explicitly; no inference service or paid API is contacted. This runner is not a claim that every legacy setup/upgrade test executed on native PostgreSQL.

Global queue claims are fenced in a transaction: any unrelated job is rolled back and refused before processing. Native fixtures are retained. Normal application operations may delete only their own mapping replacement rows/logout session; no global prune, truncate, schema reset or historical cleanup is permitted. A failed run leaves its owned fixtures available for diagnosis and does not automatically clean or reset them.

## Reviewable execution commands — not yet executed

These flags are execution gates, not substitutes for explicit conversational approval. Never put passwords, tokens or connection strings in commands.

```powershell
# Separately approved reset of the exact two roles, after immediate revalidation:
node scripts/rotate-qa-credentials.js --project=wandering-sky-60616421 --branch=br-quiet-lab-bifm2056 --database=neondb --approve-reset-two-qa-roles

# Separately approved synthetic native acceptance writes, only after verified rotation:
node scripts/verify-qa-native.js --project=wandering-sky-60616421 --branch=br-quiet-lab-bifm2056 --database=neondb --credential-file=tmp/qa-secrets/credentials.dpapi.json --approve-native-fixture-writes
```

## Remaining blocker

Local implementation and verification are complete. Execution is blocked only by the required **new reset approval** and **separate native fixture-write approval**. The user has not yet granted those approvals in this implementation task. After approval the tools must immediately revalidate live identity and the captured security baseline; any mismatch, queue activity, ambiguous state, storage/ACL failure or authentication failure stops execution. No exposed password may be restored as recovery. Native schema migrations/provisioning are excluded rather than being presumed authorized.

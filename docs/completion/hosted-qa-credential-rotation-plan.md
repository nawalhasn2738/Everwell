# Hosted QA credential status and rotation plan

## Executed outcome — 22 December 2026

Both separate approvals were received: the exact two-role QA reset, and then the guarded native fixture-write suite after verified rotation. **Rotation is verified for both roles, and all ten native PostgreSQL acceptance checks passed.** [Sanitized execution evidence](qa-rotation-execution-evidence.json) records the exact scope and limitations.

Each role received exactly one reset request. The first attempt stopped after saving the app role's returned secret because a project-scoped `epc_sync` operation lacks `branch_id`. A regression-tested correction accepts only that returned dependency anchored to the QA-bound catalog operation and verified endpoint. Execution resumed from the encrypted pending state; the app reset was not repeated. Fresh app/worker authentication and exact role/ACL baseline comparisons passed. The final security hash remains `373b9fa1ad0f5d22bb404e7541be90172c255c4e03f40b7c0d86aa5983f16d59`.

Actual secrets are stored only in the approved Windows-protected private store. The new private browser configuration preserves the old settings while disabling legacy reuse and selecting that store explicitly. Original `.env`, `.neon` and private browser configuration remain untouched. Redaction was verified against both real new credentials; neither appears in tracked/proposed files or the original private files.

The guarded native run used PostgreSQL 18.7/pgvector 0.8.7 and retained its uniquely named synthetic fixtures. No migrations, role provisioning, seed of existing demo accounts or historical cleanup ran. No production/old-target connection or AI-service call occurred. Postflight found zero pending/running jobs and zero app/worker sessions. The legacy setup/native-only paths remain unexecuted; this is not a claim that their migration/upgrade assertions passed.

Final local verification: **457 passed, zero failed, one legacy native-only skip (458 total)**; build **141 JavaScript modules, 20 EJS templates and policy/function types passed**. The prior implementation/preparation entries below are dated history and are superseded by this execution result. No staging, commit, push or deployment occurred.

## Current implementation and execution status — 21 December 2026

The secure rotation client, encrypted recovery store, explicit credential loading/redaction and a guarded native acceptance runner are now implemented. See [implementation and actual verification](qa-rotation-implementation.md). Local full suite: **456 passed, zero failed, one native-only skip (457 total)**; focused suite **43/43**; build **141 JavaScript modules, 20 EJS templates and policy/function types passed**. Windows DPAPI encryption, owner-only ACLs and private browser-config publication were actually tested with synthetic credentials. No real QA secret was generated or stored.

The newly implemented client executed the already-approved read-only preflight successfully: exact QA branch and direct endpoint, PostgreSQL 18.7, pgvector 0.8.7, seven existing migration records, unchanged previously captured grants/memberships, zero pending/running jobs and zero app/worker sessions. Current broad security baseline SHA-256: `373b9fa1ad0f5d22bb404e7541be90172c255c4e03f40b7c0d86aa5983f16d59`.

**Hosted resets and native fixture writes have NOT been executed or approved in this implementation task.** Earlier read-only approval is not reset approval. The current request explicitly requires separate approvals before those operations. No staging, commit, push or deployment occurred.

The implemented publication destination is the ignored, owner-only `tmp/qa-secrets/credentials.dpapi.json`, encrypted using Windows DPAPI CurrentUser, and a new `tmp/qa-secrets/browser.qa.json` containing only an explicit store pointer plus the preserved browser settings with legacy reuse disabled. This supersedes the earlier proposed `.env` replacement: **the original `.env`, `.neon` and `tmp/e2e/qa.local.json` remain untouched**. Operators must explicitly select the new browser file through `E2E_QA_CONFIG` or supply the non-secret credential-file pointer to maintained QA helpers. No plaintext database password is published into dotenv/JSON.

Reset implementation: existing-role branch-pinned management API only; no password SQL, provisioning or grant alteration. Provider generates each new password independently; the client rejects weak/short/shared/test-like results, encrypts returned secrets before waiting, never blindly retries an ambiguous POST, verifies fresh app/worker authentication and exact before/after security hashes, and marks the private store usable only after complete verification. Provider password policy is not claimed to provide 256-bit entropy. Recovery may require new explicit approval; exposed values are never restored.

Native implementation: a complete **new guarded acceptance suite with ten named checks**, using native restricted-role PostgreSQL connections and an explicitly injected software fixture provider, not PGlite or live AI. It verifies existing migrations/pgvector rather than applying migrations. It creates two uniquely named synthetic tenants and their own test rows; updates only those test jobs for lease/retry checks; retains fixtures; and permits the application to destroy its own test logout session and replace its own mapped responses. No historical rows, roles, passwords, grants or schemas are changed. Legacy native setup suites are **not** automatically launched: their migration/provisioning/seed/deletion side effects remain separately identified and unapproved.

The prior preparation record below is retained as history; its statements about missing implementation and pending read-only approval are superseded by this section.

## Earlier preparation record

21 December 2026, Asia/Karachi. Repository branch `main`, inspected HEAD `9a79677727491e3c9aaad5f04c4c69e24270062f`.

**Status: preparation only; hosted credential validity remains UNKNOWN.** No Neon control-plane request, database connection, password reset, role alteration, migration, provisioning, seed, record change, deployment, commit or push was performed. Public vendor documentation was consulted. Only this plan was created; private configuration, application code, credential-separation implementation and historical evidence were left unchanged.

## Local findings

Private values were inspected in memory. Only presence, equality, target-match and configuration-policy conclusions were emitted; no passwords, tokens, connection strings, private endpoints or environment values were printed or included here.

| Source / check | Observed status |
| --- | --- |
| Root `.env` | Supplies the QA inspection connection. Its configured runtime branch and the local CLI selection refer to production, so neither default runtime startup nor implicit CLI context is a safe QA selector. |
| Explicit existing-role QA credentials | Neither `OLLAMA_QA_APP_PASSWORD` nor `OLLAMA_QA_WORKER_PASSWORD` is supplied by the inspected dotenv/process configuration. No private file currently supplies this pair. |
| Native setup credentials | Neither `TEST_APP_DATABASE_PASSWORD` nor `TEST_WORKER_DATABASE_PASSWORD` is supplied. These are a separate setup-capable test interface, not the rotation destination. |
| `tmp/e2e/qa.local.json` | Present; explicitly identifies the authorized QA project/branch/database. Still enables the obsolete `reuseExistingTestCredentials` option. Browser fixture-write opt-in is also enabled; that setting does not authorize any writes in this task. |
| Browser credentials | Not stored in that JSON file; maintained code expects the private existing-role password pair above. The obsolete reuse setting and missing pair make current browser QA fail closed before creating pools. |
| Former password values in current private files | No exact match in the inspected `.env`, `.neon` or browser QA JSON. This is a value-comparison result, not proof that all external secret stores or other shells are clean. The browser setting still references the former reuse mechanism. |
| Cached endpoint metadata | QA inspection endpoint matches the saved authorized QA compute, database name matches, and QA endpoint differs from the configured production endpoint. Saved branch metadata marks QA non-default/non-primary. These are cached local observations, not fresh hosted verification. |
| Cached metadata age | Latest browser metadata files were last written at `2026-12-21T02:58:19Z`; older private QA metadata dates from 19 December. Refresh after approval; file timestamps alone do not establish present branch identity or readiness. |

Only the repository dotenv, the selected default private browser configuration, local CLI-selection file, applicable cached metadata and this process environment were inspected. No claim is made about credentials in other machines, processes, vaults, CI settings or database sessions. Private configuration is Git-ignored and must remain so.

## History and exposure

The former role-password literals remain in reachable Git history, including:

- `54e38d520227b69cd98d89e108771bc5f8080956`
- `3f5c81c118449cb0070b4f34aa370a60ac55d252`
- `0f760d61754c771944275d29731331082dd805f5`

They are absent from the current corrected test sources. The checkpoint commit retains those ancestors; removal from the working tree did not erase exposure or revoke access. Git history was not rewritten or fetched during this preparation. Repository visibility, clones and external copies were not audited.

[Historical native integration](neon-integration-results.md), [actual browser QA](playwright-browser-qa-report.md), [the final browser ledger](final-mvp-browser-evidence.json) and [credential separation](qa-credential-separation.md) document the previous QA role provisioning/reuse and successful restricted-role authentication. This establishes historical use, not current validity. The reports also distinguish the excluded older target and its historical mitigation; that target was not contacted and is not covered by this plan.

## Authorized target — exact allowlist

| Field | Required identity |
| --- | --- |
| Project | `wandering-sky-60616421` |
| Branch ID | `br-quiet-lab-bifm2056` |
| Branch name | `everwell-qa-integration-20261218` |
| Database | `neondb` |
| Existing roles | `everwell_app`, `everwell_worker` only |
| Branch flags | Non-default and non-primary |

No production connection, production role reset, old-target connection, branch creation/checkout/reset, project-wide rotation or role creation is included. Always pass the project and branch identity explicitly. Never rely on `.neon`, an active Console selection, the root runtime settings or a remembered hostname. A role password applies across the selected branch's databases, so inventory other QA consumers before scheduling the interruption.

## Rotation method and prerequisites

Use the branch-pinned Neon password-reset API for the two **existing** roles, with separate requests and privately captured responses. It generates fresh independent provider passwords without placing them in SQL. Do not use `scripts/roles.js`, a native test suite, `npm run db:setup`, a raw terminal reset command, or plaintext SQL password statements. The standard CLI reset command prints the password. Neon also documents that client-hashed passwords from psql `\password` are unsupported and that SQL password statements can be retained in query history/statistics. Password-only resets retain role attributes, memberships and grants. [Neon role management](https://neon.com/docs/manage/roles), [CLI reset behavior](https://neon.com/docs/cli/roles).

The proposed generation policy is independently generated provider passwords, meeting Neon's documented minimum 60-bit entropy and the application's minimum sixteen-character requirement; do not describe this as a verified 256-bit generator. If a stricter organizational entropy policy applies, obtain an approved compatible method before rotation rather than silently substituting SQL or weakening validation. Returned passwords must be nonempty, at least sixteen characters, distinct from each other, and different from the exposed values. Keep comparisons and values private. [Neon password policy](https://neon.com/docs/security/security-overview).

Before execution, require:

1. **Read-only hosted approval:** authorize fresh QA control-plane metadata and restricted-role/administrator read-only database checks. This approval does not authorize reset, fixture writes or private-file edits.
2. A current owner-approved QA administrative credential and management API authorization with access to the allowlisted branch. Neither was authenticated in this preparation. Do not borrow production runtime passwords, extract old test literals, print OAuth/API material or retrieve unrelated role passwords.
3. Confirm both roles exist, use password authentication, have a prior password, and are login-enabled without expired validity. If a role is missing, passwordless, expired or deliberately `NOLOGIN`, stop: creating roles or changing validity/login attributes requires another decision.
4. Baseline role attributes, memberships/grants, queue state, active sessions and every QA consumer. Require non-superuser/non-BYPASSRLS and no newly inherited administrative access. Preserve existing privileges rather than trying to fix them during rotation.
5. Confirm a secure private secret destination, restrictive Windows ACLs, no shell transcript/command echo, no HTTP body/header tracing, no API response logging and no request/error-body dumping. Only sanitized status/role/operation identifiers may reach output. A reviewed bounded reset client is still required before execution; none was implemented or run here.
6. **Separate rotation approval:** cover the two exact role resets, their operation-completion checks, the private QA credential/configuration updates, and verification. Include an agreed QA interruption window. Quiesce only identified QA clients/workers after jobs complete naturally; if queue/session ownership is uncertain, stop. Do not kill jobs or sessions, restart computes, modify roles, or launch browser/fixture tests without explicit scope.

Neon's reset API returns operations; a new password is not effective until the final operation completes, and an ambiguous timeout must not trigger blind duplicate POSTs. Its endpoint reference warns that compute connections can be dropped. Separate role-management guidance describes existing authenticated sessions potentially surviving until closure/restart. Conservatively assume both service interruption and residual sessions are possible: close known QA pools and verify session state after reset; do not claim password rotation alone evicts every session. [Password reset API](https://neon.com/docs/reference/api/branches/reset-project-branch-role-password), [role management](https://neon.com/docs/manage/roles).

## Exact execution sequence — NOT EXECUTED

### A. Read-only verification, after its own approval

1. Fetch fresh branch and compute metadata for the exact allowlisted project/branch through an authenticated read-only control-plane client. Capture metadata privately; emit only IDs and match results. Verify branch name, non-default/non-primary flags, writable compute and database. Compare the private QA endpoint against that compute and against production configuration **locally**, without contacting production. Stop on any discrepancy.
2. Read a coherent snapshot of the root/private QA configuration without rewriting it. Verify which files/processes supply credentials and that no process-variable override points elsewhere. Keep root production settings and all unrelated fields intact.
3. Connect a private administrator inspection client only to the freshly verified direct QA endpoint, with certificate/hostname validation and bounded timeouts. Do not print connection metadata or credentials. Use read-only transactions for inspection. Do not select password hashes or `pg_authid`.
4. Record safe baseline results from these queries, plus membership/grant and session/queue summaries. Do not dump respondent records, query bodies or session tokens:

```sql
SELECT current_user, current_database(), pg_is_in_recovery();
SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole,
       rolcanlogin, rolinherit, rolreplication, rolconnlimit, rolvaliduntil
FROM pg_roles
WHERE rolname IN ('everwell_app', 'everwell_worker');
```

5. Require both rows and non-superuser/non-BYPASSRLS/non-createdb/non-createrole status. Inspect recursive memberships for effective or assumable administrator/RLS-bypass capabilities; preserve the baseline membership graph. An elevated or unexpected state is a blocker, not authorization to alter grants.
6. Current runtime password validity remains untested if no owner-supplied existing-role credentials are available. If the owner supplies them privately, perform only fresh TLS authentication and `SELECT` identity checks against QA. Do not reconstruct public historical passwords merely to try them. An administrator can plan reset without a successful old-password login; no success should be fabricated.
7. Close inspection clients and report the sanitized baseline. Obtain the separate rotation approval against that concrete target and state.

### B. Rotation and private configuration, only after separate approval

8. Revalidate the pinned branch/compute identity immediately before mutation. Finish the agreed QA quiescence and record role attributes/memberships/grants from the approved baseline. Keep an independent QA management recovery path available.
9. Issue exactly the first branch-pinned request through the reviewed secret-safe client:

```text
POST /projects/wandering-sky-60616421/branches/br-quiet-lab-bifm2056/roles/everwell_app/reset_password
```

10. Parse the response in memory, validate the role/branch and password policy, and securely capture the new secret in the approved private vault/staging destination. Retain only sanitized operation identifiers in evidence. Poll returned operation IDs to terminal success. On timeout, ambiguous response, missing secret, policy mismatch or failed operation, stop and enter recovery; do not send another reset automatically.
11. Once the first operation is confirmed successful, repeat steps 9–10 independently for:

```text
POST /projects/wandering-sky-60616421/branches/br-quiet-lab-bifm2056/roles/everwell_worker/reset_password
```

12. Update the approved private QA credential source with the new `OLLAMA_QA_APP_PASSWORD` and `OLLAMA_QA_WORKER_PASSWORD`, and explicitly set `OLLAMA_QA_BRANCH_ID` to the allowlisted QA branch. The minimal existing-file option is to add/update only those QA-specific keys in `.env`; never replace production URLs, `NEON_BRANCH_ID`, production role-password fields or unrelated settings. First reject duplicate/ambiguous keys and concurrent edits. Prepare a restricted-ACL same-directory temporary replacement, verify all unrelated content is unchanged, then atomically replace the owner-approved private file. Maintain an access-controlled recovery copy; never include it in Git or reports. Do not echo a diff of secret-bearing files.
13. In the owner-approved private browser JSON, disable/remove only the obsolete reuse option after privately validating its target. Preserve fixture IDs, accounts, write-opt-in and all unrelated settings. Do not create credentials in browser JSON or enable additional write permission. If an owner instead chooses a separate ignored QA dotenv file, review its complete required configuration and explicit selection first; do not invent an undocumented fallback.
14. Reload only the identified QA consumers so process-environment overrides and old pools cannot retain stale secrets. Do not start the root production app or run native setup. Browser form/session workflows are not necessary for credential verification and are not included automatically.

### C. Verification and completion

15. Use fresh, non-pooled QA connections for each new role. Verify `current_user`, `current_database()` and direct role flags; require the expected role and `neondb`, with `rolsuper=false` and `rolbypassrls=false`. Repeat for a pooled QA route only if that route is actually used, with a newly authenticated connection rather than a reused session.
16. From the independent read-only QA inspector, compare **all** baseline role attributes, memberships and grants with the post-reset state. Passwords must be the only database-role change. Check remaining QA sessions without exporting query text. Unexpected sessions or privilege changes are blockers; targeted session termination or compute restart needs separate approval.
17. In memory, verify the private existing-role helper accepts the new independent explicit pair and the browser configuration no longer requests reuse. Confirm ignored/private-file status and scan tracked/proposed files for the new secrets without printing values. Retest environment precedence and branch separation locally. Do not invoke a runner that logs in through HTTP, writes sessions, queues analyses or provisions roles.
18. Where the owner supplies the exact old credential privately and explicitly approves negative authentication checks, make one bounded fresh authentication attempt per role and used route after provider operations finish. Record denial only; do not repeatedly retry or recreate credentials from Git. Without that check, report provider-confirmed reset and successful new-password authentication, but explicitly leave direct old-password-denial evidence untested.
19. Record only target IDs, timestamps, operation completion, role flags, unchanged-privilege results, fresh authentication success/denial status and remaining session limitations. Do not save passwords, verifiers, connection strings or API responses. Declare rotation complete only when both roles, private configuration and required verification pass.

## Recovery without re-enabling exposed credentials

- If verification fails before a reset, change nothing and keep QA offline until the cause is understood.
- If only one role was reset, retain its new secret securely and keep QA consumers quiesced. Do not reset it back to the exposed value to make the pair appear consistent.
- If a reset response/secret is lost or completion is uncertain, inspect operation status through the independent management path. Stop before further writes. Obtain approval for a new provider-generated reset of the affected existing role if the secret cannot be recovered securely; never restore a public password.
- If configuration publication fails, retry publishing the **new** securely retained credentials after checking ACLs and concurrent edits. Restore unrelated configuration fields only; never restore old QA credential fields from a backup.
- If role properties, grants, validity or login state differ unexpectedly, stop and request a distinct remediation decision. Do not widen privileges, create replacement roles, change authentication policy or clear `NOLOGIN` automatically.
- If provider operations succeed but sessions remain or identities cannot be verified, leave the result incomplete. Compute restart/session termination and consumer changes outside the allowlisted QA clients are separate authorization items.
- No database restore/reset, record cleanup, migration, production connection or old-target probe is an acceptable recovery step.

## Remaining uncertainties and approval request

Fresh branch existence/compute availability, current administrative authority, actual role flags/memberships, current validity/expiry, existing sessions, available secure secret destination and all active QA consumers remain unverified. The private configuration currently lacks explicit QA role credentials and retains the obsolete reuse option. Provider-generated password compatibility with the sixteen-character helper gate must be checked without weakening it. Hosted runtime behavior after rotation is not certified by historical browser/embedded test results.

**Next approval requested:** read-only QA control-plane identity and role/security/session verification against the exact allowlisted branch, with no role reset, fixture writes or private-file changes. Rotation/private configuration publication requires a second explicit approval after the sanitized preflight report. This document authorizes neither phase by itself.

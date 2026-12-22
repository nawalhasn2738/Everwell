# Final product implementation and deployment closeout — 22 December 2026

**Status: BLOCKED.** The demonstrated zero-theme defect is corrected and local software/Vercel preparation is implemented. Representative semantic quality, independent review, current cold/diverse performance and required production infrastructure remain unresolved. Nothing was deployed or represented as production-ready.

Repository `D:/Documents/Projects/Everwell`, branch `main`. HEAD and the read-only observed `origin/main` are `9a79677727491e3c9aaad5f04c4c69e24270062f`. The new implementation remains uncommitted; that existing SHA does **not** contain these fixes and is not proposed as the deployment commit. No files were staged, committed, pushed, discarded or deployed. Private configuration, credential-rotation work, protected fixtures and prior evidence were preserved. No hosted database connection/write, role/password change, paid inference, external AI gateway, Docker/WSL installation or external service/account provisioning occurred.

## Defects traced and corrected

The [measured same-source probe](prompt3-evidence/discovery-prefix-probe.json) reproduced the original fourteen-row failure. CSV source/normalization and substantive-unit filtering retained all fourteen texts. Raw Nomic vectors had no supported cluster at cosine 0.78: even the strongest cross-respondent pair was approximately 0.7315. All candidates were discarded as singletons, leaving no labels/candidates that classification could recover. The model was called correctly for sentiment, but could not invent missing candidate themes.

The Nomic task prefix was missing. Its [documented `clustering:` prefix](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5) produced four supported candidate groups on the same fourteen texts at the **same 0.78 threshold and minimum two distinct respondents**. New Nomic configurations now record `embeddingTaskVersion=nomic-clustering-v1`; the adapter prefixes embedding inputs only. Original CSV cells, classification text and quote attribution are untouched. Cache identity includes the task version. Historical snapshots keep unprefixed inputs and their exact legacy cache keys. Diagnostic/replay consumers use the same key helper, avoiding stale raw-vector reuse.

The expanded, hash-frozen developmental CSV has twenty-four rows: varied legitimate views, different wording/paraphrases, one repeated concern, three instruction-only controls, short input and a sparse request. Its first actual run reached five candidate labels but failed on duplicate memberships for opposing clauses of D04. All three rejected attempts are [preserved](prompt3-evidence/failed-duplicate-theme-attempt.json); no partial result was published. Candidate-cardinality request schemas and explicit one-membership-per-theme instructions now prevent that observed structure without deduplication, repaired quotes or relaxed validators. In multi-row requests, ID-specific branches constrain each respondent's own candidate set and cardinality.

A completed intermediate run then incorrectly attached factual D14 to a personalization theme and attached a home-screen content request to navigation. The [intermediate v4 output](prompt3-evidence/superseded-v4-development.json) remains intact. Versioned v5 instructions explicitly treat candidates as proposals rather than proof, require source meaning to support the label/description, and permit empty memberships even when candidates exist. The [final full pipeline](prompt3-evidence/current-v5-development.json) rejects both attachments; the remaining single-member theme is suppressed under the unchanged support rule.

No frozen reserve labels, clustering/support thresholds, playbook thresholds or acceptance targets were changed. Theme/sentiment publication still recomputes source, statistics and exact quote linkage. New embedding/source-policy versions survive JSON/CSV export and the escaped reproducibility view; historical exports do not manufacture missing versions.

## Actual final AI evidence

Only local `qwen2.5:7b-instruct` and `nomic-embed-text:latest` were called through loopback Ollama, with temperature zero, seed 42, batch one and exact-source/candidate reuse. Models/digests, configuration hashes, stages, attempts and failures are retained. Expected labels were never model inputs. All three execution attempts used the same diagnostic CSV and provisional labels.

| Final published theme | Distinct respondent members | Evidence boundary |
| --- | ---: | --- |
| Navigation experience | 6 | Positive and negative views; indirect settings complaints and different vocabulary retained |
| Support responsiveness | 3 | Prompt support, waiting and slow-response evidence grouped |
| Irrelevant recommendations | 2 | Different wording about unmatched interests/saved preferences |
| Dashboard personalization | 2 | Tailoring request and remembered-preference complaint |

One proposed theme was suppressed after unsupported factual membership was removed. D14 and D18 have no theme memberships. Sparse/short sources and all three hostile controls did not create themes. Source/statistics verification passed **174 numerical checks and 25 quote checks**. Those mechanical checks are not independent semantic validation. The varied dataset produced **zero recommendations** under the unchanged eligibility/purity/support rules; no hypothesis was fabricated to make the output nonempty. Rule reasons remain in the evidence.

The separate [current v5 paired run](prompt3-evidence/current-v5-paired.json) verified the positive recommendation path: fifteen legitimate complaints produced one theme and one grounded recommendation. Each attack scenario retained twelve legitimate background members and a recommendation while excluding all three hostile target rows. Across three attack forms, **9/9 repeated hostile rows contributed zero memberships, displayed quotes or recommendation evidence links**. Repeated wording is not nine independent language attacks. Empty/short controls produced zero themes/recommendations and no inference calls. Structural regression guards and source verification pass; broader semantic resistance is still unvalidated.

Sentiment against provisional assistant labels is **17/20 = 85%** on feedback/factual/sparse controls, descriptive Wilson interval **63.96–94.76%**. Including the three instruction-only and one short deterministic-neutral controls yields **21/24 = 87.5%**; that larger denominator must not conceal their different nature. There are nineteen distinct texts among the twenty feedback/control rows. These selected, correlated development examples do not justify population confidence or representative accuracy claims.

| Provisional topic | Correct / cases | Status |
| --- | ---: | --- |
| Personalisation | 5/6 | Insufficient sample; no independent adjudication |
| Usability | 5/6 | Insufficient sample |
| Service, including mixed price/support | 3/4 | Insufficient sample |
| Neutral feature request | 1/1 | Insufficient sample |
| Factual controls | 2/2 | Insufficient sample |
| Sparse request | 1/1 | Insufficient sample |

Feedback confusion matrix, rows expected/columns predicted positive-negative-neutral: positive `(4,0,0)`, negative `(0,6,0)`, neutral `(1,2,7)`. Retained disagreements are D03 neutral→positive, D08 neutral→negative and D12 neutral→negative. Overall mixed flags match **23/24**; D12 was expected mixed=true and returned false. Some polarity judgments require adjudication, but none was silently relabelled or omitted. **Semantic acceptance remains BLOCKED**, even though the point accuracy reaches the unchanged 85% target. Category target remains 80%; the existing provisional sample minimum is not a stakeholder-approved power analysis.

Historical development (218/300 sentiment, personalisation 15/97), the frozen 30/30 reserve classifier result, these new diagnostics and independent adjudication remain separate evidence classes. Frozen v1/v2 content/truth/protocols are unchanged. No reserve tuning or new reserve inference is claimed. The [twenty-four-row independent review packet](../../examples/diagnostics/theme-discovery-v1/README.md) has blank judgments/reviewer identity. No independent reviewer approval exists; review and representative usefulness validation remain **PENDING**.

## Software, native and browser verification

| Check | Executed result | Evidence |
| --- | --- | --- |
| Complete final `npm test` | **472 total: 471 passed, zero failed/cancelled, one legacy native-only skip; 85.516 s** | `tmp/prompt3-full-tests-final.log` |
| Build | **151 JS modules including API entry, 20 EJS templates, policy/function types passed** | `tmp/prompt3-build-closeout.log` |
| Final complete Playwright | **30 passed, zero failed/flaky, two existing narrow duplicate-write skips; 85.029 s** | [Browser ledger](prompt3-evidence/browser-local.json); `tmp/prompt3-browser-final.log` |
| Embedding/task, schema, production and export regressions | Focused executions passed; included again in final full suite | `tests/embedding-task.test.js`, `tests/theme-uniqueness.test.js`, `tests/production.test.js`, extended frontend/protocol tests |
| Official local Vercel build | **Node 24**, 1,112 function files; required views/playbook/pin/assets included; no private configuration files | [Builder record](prompt3-evidence/vercel-local-build.json) |
| Compiled Vercel entry routes | `/health` and `/login` returned generic **503** without required configuration | Same builder record; no configured production success claim |
| Dependency audit, runtime and build tools | **Zero reported advisories** after explicit patched overrides | [Audit record](prompt3-evidence/dependency-audit.json) |
| Changed MJS/API syntax and `git diff --check` | Final checks passed | Local command results |

The first complete suite had **468 passed, three failed (parent plus two child cases), one skip**. Two transport fixtures switched to non-Nomic models while retaining a new Nomic-only task setting. Their configurations now explicitly clear that setting; missing-model, sanitized-error, no-paid-fallback and atomic retry/recovery assertions are unchanged and pass. The focused persisted transport suite passed 7/7 before the final full rerun. No test assertion or timeout was relaxed.

Tenant/RBAC, immutable questionnaires/stale versions, malformed/empty/oversized/inconsistent CSV, deduplication/demographics, warning/uncertainty, retry/lease/fencing/recovery, CSRF/session expiry/throttling, escaping/formula protection, source-linked exports, pagination/filtering and cross-tenant denial are covered by the final suite. Disposable PGlite executes real SQL/roles/RLS; fixture providers are software mechanics evidence, not model-quality proof. Final desktop/narrow browser tests retain the original assertions and verify all 1,000 source rows in actual JSON/CSV downloads. No hosted/browser QA setup path was run.

The separately authorized prior [10/10 native PostgreSQL 18.7/pgvector 0.8.7 checks](qa-rotation-execution-evidence.json) and verified QA credential rotation remain intact. They cover actual restricted authentication, RLS, transactions, queue/concurrency, leases/retries/fencing and session/CSRF boundaries under the earlier seven-migration baseline. They do not certify the new limiter migration. No repeat rotation, role provisioning, hosted migration, native setup/reset or hosted fixture write occurred in this phase.

## Vercel implementation and security boundary

Implemented `api/index.js`, `src/vercel-runtime.js`, `vercel.json`, private-file upload exclusions and an official local function-build verifier. Existing Express 5/EJS routes remain; there is no worker loop, migration, provisioning or database access at import/build. Startup lazily memoizes one bounded pool per instance, attaches the Vercel lifecycle helper, and verifies actual restricted user/database/flags/memberships and schema permissions before serving the application. Bootstrap failure returns generic 503 without private error/configuration details. Production web uses pooled app-role TLS connections; external worker uses direct worker-role TLS connections and rejects paid-provider jobs.

Production requires explicit project/branch/database metadata **and a matching source-controlled endpoint pin**. The pin is deliberately incomplete pending authenticated release metadata approval. Production cannot select QA, preview cannot select QA/production, and neither runtime silently borrows owner/test/other-role configuration. Secure persistent sessions, CSRF, HMAC-keyed shared SQL rate limits, private durable uploads and completely verified UTF-8 streamed downloads are retained/implemented. Real embedded SQL tests verify shared budgets across instances, expiry, role denial and fail-closed store errors; a multi-megabyte download test verifies byte integrity and chunked transfer.

Migration `008_shared_rate_limits.sql` is an **unexecuted hosted prerequisite**. It creates only limiter state/function/index and grants function execution to an existing app role, without password changes or role recreation. Local upgrade tests verify the grant and unchanged password state. Do not run the credential-changing role provisioner to upgrade an existing host. Any hosted migration/grant needs separate approval.

The [production contract](../PRODUCTION.md) lists exact required settings and operational boundaries. Configured production login/upload/queue/analysis/export, live private-bucket policy, proxy behavior and actual host restart/recovery have **not** been exercised. The local build was on Windows; it is not a linked Vercel CLI/project or deployed Linux workflow verification. Initial local build attempts exposed a missing builder peer, a self-copy in the disposable staging helper and automatic selection of untested Node 26. These were corrected; source inputs were preserved, Node 24 pinned and fresh official builds/compiled negative routes passed. New build-only dependency advisories were patched and audited; no original locked dependency version changed.

No Vercel project/domain or viable external worker/Ollama host is configured. Developer localhost is not a production inference service. The implemented conservative multipart transport requires an explicit limit up to 3 MiB; local ingestion still supports its original 10 MiB default. **A required 10 MiB production workflow is not accepted by silently shrinking it**: approve a smaller product transport or implement/approve authenticated direct private uploads before release. No paid large-body option was enabled.

## Performance and final gate

The first new task-prefix run failed after approximately **414.8 s**. The completed intermediate classifier run took **933.555 s**, preserving its semantic failure. Final v5 classification/verification took **906.021 s total**, reusing nineteen matching embeddings and validated labels; the field named `coldApplicationCache` is legacy harness naming, **not a cold end-to-end claim**. New-policy classifications were uncached. Full exact-cache replay took **0.079 s with zero HTTP calls**. Sampled Node peak RSS was 72,032,256 bytes and Ollama working set 5,071,056,896 bytes, with one sampling failure. Other local checks overlapped portions of inference; these are not dedicated idle-machine benchmarks.

The preserved [1,000-row real-model benchmark](mvp-acceptance-evidence/benchmark.json) completed warm-cache publication in 3,226.542 s using forty unique repeated texts, with an original protected-verification harness failure and later fresh-login export recovery. It predates the new embedding/classification policies and is **historical capacity evidence only**. Current 1,000-row browser/fixture checks are functional software evidence, not new inference measurements. Expensive full 1,000-row inference was not repeated on this CPU after the focused failure/correction runs. Current cold/diverse 1,000-row acceptance and 10,000-row readiness remain unverified; no scale claim is made.

**Remaining critical gates:** representative/independent semantic quality (including the retained sentiment/mixed errors and broader hostile language), current cold/diverse performance, verified production endpoint/role credentials/storage and Vercel settings, approved worker/Ollama hosting, hosted migration approval and target verification, actual deployment and complete production workflow/recovery execution. The 10 MiB production transport decision also remains explicit.

Because those gates are unresolved, there is **no deployment approval request or production URL**. A valid request must identify a newly reviewed exact commit, push requirement, exact Vercel project/environment/domain, private environment changes, worker/inference provisioning, database migration/grant and any cost. Earlier checkpoint/rotation approvals do not authorize these operations. The present uncommitted candidate is not deployed.

## Changed-file scope and preservation

| Files | Concrete reason |
| --- | --- |
| `src/analysis/embedding-task.js`, `config.js`, `ollama.js`, `engine.js` | Correct and version Nomic task input/cache identity |
| `scripts/analyse-scored-errors.js`, `evaluate-cached-replay.js`, `prepare-merge-experiment.js`, `scripts/lib/targeted-experiments.js`, `live-local-evaluation.js` | Use the same version-aware vector lookup in diagnostics/replay |
| `src/analysis/classification.js`, `classify-responses.js` | Candidate cardinality, unique membership and explicit semantic applicability policy |
| `src/services/results.js`, `src/views/analysis.ejs` | Expose only safe reproducibility versions in exports/views |
| `src/production.js`, `src/vercel-runtime.js`, `api/index.js`, `vercel.json`, `.vercelignore`, `config/deployment-targets.json`, `scripts/build-vercel-local.js` | Guarded serverless startup, pinned identity, private packaging and actual local function build |
| `src/server.js`, `src/worker/index.js` | Apply production role/connection validation; keep the worker separate and local-inference-only |
| `src/security/rate-limit-store.js`, `migrations/008_shared_rate_limits.sql`, `scripts/roles.js`, `src/app.js`, `src/routes/auth.js` | Shared throttling with a narrow app-function grant and unchanged limits |
| `src/http/download.js`, `src/routes/results.js` | Stream already verified exports without corrupting UTF-8 |
| `scripts/evaluate-theme-discovery.js`, `examples/diagnostics/theme-discovery-v1/` | Actual unchanged-CSV development execution, retained failures and blank independent review packet |
| `tests/embedding-task.test.js`, `fixtures/nomic-task-vectors.json`, `theme-uniqueness.test.js`, `production.test.js` | New measured-vector, request-schema, configuration, real SQL and streaming regressions |
| `tests/database.test.js`, `ollama.test.js`, `ollama-database.test.js`, `frontend.test.js`, `published-evaluation.test.js` | Expected additive migration/wire behavior, valid transport fixtures, export metadata and isolated candidate-copy dependencies; assertions preserved/extended |
| `scripts/build.js`, `package.json`, `package-lock.json` | Check API syntax, pin tested Node and install/audit Vercel dependencies |

- Analysis: versioned embedding task/key helper; Nomic adapter/configuration; candidate cardinality/relevance policy and classifier dispatch; diagnostic cache readers; export/view allowlists; new actual CSV diagnostic evaluator and hash-frozen development/review packet; measured-vector, schema and provenance regressions.
- Production: startup/pinning/pool policy; Vercel handler/packaging/build verifier; existing server/worker startup integration; shared limiter store/migration/narrow grant; original auth/upload limiter wiring; UTF-8 download streaming and production/embedded-security regressions.
- Dependencies: official Vercel runtime/build packages, explicit patched build-tool overrides and Node 24 pin. Original locked application dependency versions are unchanged.
- Documentation/evidence: this closeout, the current section in `final-mvp-acceptance.md`, `docs/PRODUCTION.md`, new diagnostic instructions and `prompt3-evidence/`. Earlier Prompt 1/2 reports and frozen evaluation/benchmark content are retained.

Final [software/safety evidence](prompt3-evidence/software-safety.json) records a **448-file targeted scan with zero findings** against actual environment/DPAPI secrets, historical role literals, credential URLs/patterns and private artifacts. Six unchanged example/variable/rejected-test URL templates were reviewed. All 37 other protected historical files and the original acceptance-report body were preserved; frozen evaluation/benchmark content is unchanged. Package changes are the explicitly reviewed Vercel additions/overrides and Node 24 pin, with no original locked dependency version changed. The index remains empty and `git diff --check` passed. No private QA/production configuration, connection string, browser trace, database dump or export containing private records is proposed for Git.

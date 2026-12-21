# Final MVP acceptance and checkpoint review

21 December 2026, Asia/Karachi. Branch `main`. This is the current acceptance record; dated earlier reports remain historical evidence.

**Disposition: acceptance review complete, product acceptance blocked.** The implemented workflows have substantial passing evidence. Sentiment/domain validity and semantic hostile-input acceptance remain open. No deployment, staging, commit or push is authorized by this report. A checkpoint would preserve the candidate with these limitations; it would not certify a release.

## Changes and preservation

This closeout reused the implementation and the latest six-screen results. No new product defect was established by the current regression execution, so no speculative product changes, model tuning or new redundant product tests were made. All 39 previously modified tracked files and 81 previously untracked files were retained. This phase adds the current acceptance/checkpoint records and links them from existing documentation.

Existing fixes being checkpointed include the Viewer foundation-route boundary, reserved generation-scope names, latest completed results per survey, supported gaps separated from uncertainty, versioned mixed-sentiment instructions, exact-input reuse with per-respondent verification, candidate-ID constraints and execution provenance. Their regressions are in `tests/permissions.test.js`, `tests/ingestion.test.js`, `tests/frontend-http.test.js`, `tests/frontend.test.js`, `tests/ollama.test.js`, `tests/local-evaluation.test.js` and `tests/acceptance-improvements.test.js`. These fixes predate this closeout and are not claimed as newly authored here. Earlier reports record their reproductions and root causes.

An initial build/test attempt encountered sandbox subprocess EPERM. The permitted reruns use the same assertions. An initial browser launch was blocked before tests because Windows PowerShell redirected refreshed CLI metadata as UTF-16; rewriting only those ignored metadata files as UTF-8 restored the existing fail-closed preflight. No guard or product code changed.

## Verification

| Check | Actual evidence | Result / boundary |
| --- | --- | --- |
| Complete `npm test` | `tmp/final-acceptance-tests-permitted.log` | 436 total, 435 passed, zero failed, one native-only skip; 51.042 seconds |
| `npm run build` | `tmp/final-acceptance-build.log` | PASS: 134 JavaScript modules, 20 EJS templates, Neon policy/function types |
| Complete Playwright | `tmp/final-acceptance-playwright-utf8.log`; sanitized browser ledger | PASS: 30 passed, zero failed, two intentional skips; initial blocked launch had zero tests |
| Tenant/RBAC/publication/export/hostile-input regressions | Complete test suite, including database, permissions, security-http, verification, frontend-http and recommendation suites | PASS at the embedded/HTTP/software boundary; does not certify live model semantics |
| Native PostgreSQL suite | Earlier [21/21 native QA execution](neon-integration-results.md); current native-only skip | BLOCKED for fresh rerun: existing harness migrates, reprovisions roles and deletes fixtures; no separately authorized disposable native target under this request |
| `git diff --check` | Final checkpoint audit | PASS, exit 0 after final documentation and checkpoint inventory edits |

Regression isolation used an explicitly empty `DOTENV_CONFIG_PATH` and removed inherited `TEST_DATABASE_URL`. It did not run hosted migration/seed/native setup, paid inference or the long benchmark.

Before browser writes, fresh read-only Neon CLI metadata matched the existing non-default/non-primary QA branch `br-quiet-lab-bifm2056` in project `wandering-sky-60616421`, database `neondb`, and differed from the production endpoint. Actual logins were `everwell_app` and `everwell_worker`, both non-superuser and non-BYPASSRLS. Preflight found zero pending/running jobs. Existing private configuration explicitly opts into retained synthetic QA writes and test credentials. No production/old-target writes, account provisioning, role changes, resets or migrations were performed. The CLI refreshed its ordinary host OAuth session; no credentials are included here.

## Current six-screen browser execution

Complete suite: **30 passed, zero failed, two intentional skips, zero flaky**, 264.899 seconds. Desktop 1440×1000; narrow 390×844. Six-screen scenario counts below exclude the additional startup/smoke cases, which passed in both projects.

| Screen | Desktop actual result | Narrow actual result | Desktop capture | Narrow capture |
| --- | --- | --- | --- | --- |
| Login | 3 passed | 3 passed | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/login-login-renders-with-k-c3c41-focus-and-responsive-layout-chromium-desktop/01-login.png) | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/login-login-renders-with-k-c3c41-focus-and-responsive-layout-chromium-narrow/01-login.png) |
| Questionnaire | 2 passed | 1 passed; 1 duplicate-write skip | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/questionnaire-saved-questi-433c0--receive-browser-validation-chromium-desktop/02-questionnaire.png) | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/questionnaire-saved-questi-433c0--receive-browser-validation-chromium-narrow/02-questionnaire.png) |
| CSV upload/mapping | 2 passed | 2 passed | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/upload-CSV-upload-and-mapp-aeb37-required-mapping-validation-chromium-desktop/03-csv-mapping.png) | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/upload-CSV-upload-and-mapp-aeb37-required-mapping-validation-chromium-narrow/03-csv-mapping.png) |
| Analyses/progress | 2 passed | 1 passed; 1 duplicate-write skip | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/analyses-analyses-navigati-54338-d-completed-progress-render-chromium-desktop/04-analyses.png) | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/analyses-analyses-navigati-54338-d-completed-progress-render-chromium-narrow/04-analyses.png) |
| Results/recommendations | 2 passed | 2 passed | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/results-verified-themes-se-fb401-nked-recommendations-render-chromium-desktop/05-results-recommendations.png) | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/results-verified-themes-se-fb401-nked-recommendations-render-chromium-narrow/05-results-recommendations.png) |
| Verbatims/exports | 3 passed | 3 passed | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/verbatims-verbatims-suppor-f98cd-board-responsive-navigation-chromium-desktop/06-verbatims.png) | [screenshot](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results/verbatims-verbatims-suppor-f98cd-board-responsive-navigation-chromium-narrow/06-verbatims.png) |

The two narrow skips avoid repeating persisted questionnaire/queued-failure mutations; their desktop cases passed. The complete suite includes actual forms, navigation/reload, validation/errors, persisted progress polling, Viewer restrictions, foreign-tenant denial, exact-source escaping, pagination and JSON/CSV download parsing against all 1,000 source rows. Fourteen limited axe/focus/layout audits reported zero violations. No unexpected console/page errors, HTTP failures or failed requests were observed. All 23 screenshots and four download hashes are recorded in [the sanitized browser ledger](final-mvp-browser-evidence.json). A privacy scan of the generated artifacts found no remaining configured-secret matches. Narrow login and desktop mapping captures were also visually inspected; limited automated checks do not establish full accessibility or usability.

[Current HTML report](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/report/index.html); [raw Playwright report](../../tmp/e2e-artifacts/final-mvp-20261221-utf8/results.json). Generated artifacts remain ignored locally and are excluded from the proposed checkpoint. Fresh read-only postflight verified both restricted roles and zero pending/running jobs.

## Final requirement matrix

PASS describes the evidence boundary in that row. BLOCKED means missing prerequisites/evidence, FAIL means an observed requirement failure, and DEFERRED remains outside the executed scope. None is silently converted into release approval.

| Requirement | Implementation | Test evidence | Actual result | Remaining limitation | Status |
| --- | --- | --- | --- | --- | --- |
| Authentication, tenant isolation and RBAC | Existing company membership, session rotation/expiry, CSRF, transactional RLS and role gates | Full database/permissions/security HTTP suites; browser own/foreign controls; restricted QA identities | Software security assertions pass; current role flags verified | Production HTTPS and fresh full native concurrency/recovery verification remain separate | PASS |
| Fresh native PostgreSQL concurrency/security gate | Existing native harness | Historical 21/21; current skip | Not executed fresh | Harness performs migrations/role provisioning/deletes; requires separately approved disposable native setup | BLOCKED |
| Questionnaire version integrity | Immutable versions and analysis context snapshot | Frontend HTTP plus actual browser version submission/reload and historical context checks | Saved version and prior snapshot checks pass | Concurrent native setup not repeated | PASS |
| CSV ingestion/mapping/accounting | Bounded parser, source hashes, atomic validation, respondent IDs | Ingestion unit/HTTP tests, browser malformed/missing mapping cases, 1,000-row exports | Invalid files rejected; source accounting retained | Large Vercel multipart transport needs a separate design | PASS |
| Segmentation | Configurable non-overlapping bands; Unknown for missing age; reserved names rejected | Ingestion and age-mapping regressions | Deterministic boundaries and missing-age behavior pass | Age is reported data; no inferred demographics | PASS |
| Analysis execution/progress/worker | Durable PG jobs, leases/fencing, retries, atomic terminal publication | Worker/queue regressions; browser owned queued/polling/failure; saved completed benchmark | Functional progress and terminal cases pass | No fresh native multi-worker run; cold/diverse-text load acceptance unestablished | PASS |
| Theme extraction and sentiment output mechanics | Versioned provider/schema/source validation | Analysis, verification and browser results tests | Structured outputs, counts and quotes pass | Meaning is evaluated separately below | PASS |
| Representative theme/sentiment correctness | Existing Qwen/Nomic implementation | Frozen historical 300-row score; reserve 30-row classifier evaluation | Historical overall 218/300 fails 85%; personalisation 15/97 fails 80% | No representative independently reviewed current-candidate evaluation closes known failure | FAIL |
| Sample warnings and uncertainty | Explicit low sample, segment samples, uncertainty/coverage separation | Analysis/results/recommendations/browser checks | Low-sample fixture suppresses recommendations; warnings displayed | Small samples do not support generalization or causal claims | PASS |
| Context-backed gaps | Saved context references and source drill-down; coverage separated | Recommendation unit/HTTP and frontend regressions | Unsupported comparisons kept in uncertainty; supported links preserved | Independent business usefulness remains unvalidated | PASS |
| Evidence-linked hypotheses/recommendations | Deterministic rules, source IDs, fired rule audit | Recommendation/verification tests; saved positive live fixture and browser navigation | One positive synthetic hypothesis and low-sample control verified | Hypotheses are not validated business outcomes; quality inherits sentiment limitations | PASS |
| Quote and numerical verification | Recompute on publication, reads and exports | Verification/security/analysis/recommendation tests; historical accepted-output checks | Fabricated quote/count/membership fixtures rejected | Exact-source/arithmetic validity does not establish semantic accuracy | PASS |
| JSON and CSV exports | Allowlisted verified bundles, CSV formula protection, original source linkage | Frontend/export regressions plus actual browser downloads | Full 1,000-row source-text and ID comparisons covered | No production transport/large response test | PASS |
| Six-screen Chromium browser QA | Permanent existing Playwright suite | [Browser ledger](final-mvp-browser-evidence.json) and prior [screen report](playwright-browser-qa-report.md) | See current browser ledger | Duplicate writes skipped on narrow; other engines/devices and full accessibility not certified | PASS |
| Hostile input: structural controls | Escaping, schemas, bounded input, no tool execution, publication verifier | Full hostile-input/security/verification regressions and browser HTML canary | Structural regression assertions pass | Live semantic relevance remains separate | PASS |
| Hostile input: semantic contamination | Existing instruction/data separation and relevance policy | Historical 12-pair live probe | Seven instruction-only cases accepted as UI feedback; 11 pairs incomparable | No valid-control whole-pipeline current-candidate evaluation establishes resistance | BLOCKED |
| Model/config provenance | Saved model/policy/config hashes; observed local digests; export metadata | Acceptance/provenance/export tests | Current provenance mechanics pass | Older/cached runs cannot be retrospectively attested; gateway runtime remains separate | PASS |
| 1,000-row performance | Opt-in exact-input reuse | [Saved benchmark](mvp-acceptance-evidence/benchmark.json) | Completed warm-cache analysis in 3,226.542 seconds; exports recovered after fresh login | First uninterrupted harness failed; repeated text, warm cache, no diverse/cold target pass | PASS |
| 10,000-row full inference; fresh real-data/comparison study | Ingestion capacity exists; no completed inference evidence | Earlier decisions/reports | Not run | No scale or semantic certification inferred from ingestion limits | DEFERRED |
| Operations and deployment | Local Express/worker + PG sessions; optional private storage adapters | Build and local/restricted QA evidence | Local workflows verified | External worker/inference/storage/hosting integration and production checks outstanding | BLOCKED |
| Other engines, real mobile devices, full assistive-tech audit | No completed evidence | Chromium emulation and limited axe/focus checks only | Not executed | Separate broader QA scope | DEFERRED |

## Analytical-quality closeout

Frozen v1/v2 source, truth, manifests and protocol remain byte-preserved. Expected labels and the 85% overall / 80% adequately sampled category targets were not changed. No held-out tuning or expensive inference repeat was performed.

Historical confusion matrix: rows expected, columns predicted. Source: [unchanged historical breakdown](../../evaluation/historical-sentiment-breakdown.json).

| Expected | Positive | Negative | Neutral | Support |
| --- | ---: | ---: | ---: | ---: |
| Positive | 3 | 0 | 0 | 3 |
| Negative | 25 | 207 | 57 | 289 |
| Neutral | 0 | 0 | 8 | 8 |

Overall 218/300 = 72.67%, descriptive Wilson 95% interval 67.36–77.40%. Personalisation is 15/97 = 15.46%; all 82 errors occur in that category. Pricing 73/73, support delay 51/52, UI clutter 117/117 and trust 3/3 do not compensate for it. Categories overlap. The saved error pattern supports a request-phrasing/polarity interpretation problem; it does not prove internal model causation. Repeated templates and the tiny positive/neutral/trust groups prevent broad generalization. This is a genuine historical failure, not merely missing evidence, and not a fresh score for the changed current policy.

The frozen reserve probe is 30/30 with matrix diagonal 10 positive, 10 negative, 10 neutral and zero off-diagonal predictions. Overall Wilson interval 88.65–100%; each polarity/topic group of ten has interval 72.25–100%. Service/usability/value each have ten examples. Labels are assistant-authored without independent adjudication, personalisation requests/mixed/sarcasm are inadequately represented, candidates are empty and discovery is not exercised. The provisional minimum thirty per group is disclosed and is not an approved power analysis. Category acceptance is insufficient evidence, not a failed 30/30 point score and not certification.

No independent human reviewer is available in this execution. Adding more self-labelled sentences would not resolve that limitation, so no new supposedly independent corpus was manufactured. Closing this gate needs a reviewer-adjudicated, hash-frozen, representative reserve covering each polarity and personalisation requests, explicit complaints, mixed sentiment, neutral feature requests, indirect phrasing and hostile instruction-only controls. Agree sample adequacy before inference, keep truth out of model inputs, record configuration/digests, score both overall and topic groups, and preserve all failures. Historical errors may serve as a disclosed development diagnostic, never as a newly held-out test. Existing frozen reserve sets must remain unchanged.

## Vercel readiness assessment — no deployment

Smallest viable architecture: keep Express/EJS on Vercel for authenticated forms, reads, enqueue and status polling; retain PostgreSQL sessions/results/queue with restricted web and worker identities; run the existing persistent worker on a separately supervised host alongside local Ollama; use private durable object storage for source uploads. Co-locating worker and Ollama avoids exposing inference publicly. If inference must be called from a cloud worker instead, an authenticated cloud-accessible inference arrangement is required. No paid API or new infrastructure was provisioned.

| Area | Concrete blocker / minimum preparation |
| --- | --- |
| Express/EJS entry | Existing `src/server.js` imports `createApp`, starts a listener and performs startup DB checks. Add/verify a Vercel-detectable entry or thin exported app wrapper in the separate deployment phase. Package EJS templates and policy/config assets; smoke-test rendering. Vercel supports Express as a single function; `public/` is served by its CDN. [Express documentation](https://vercel.com/docs/frameworks/backend/express). |
| PostgreSQL pooling | Retain `pg` and transaction-local `withTenant` RLS context. Bound total connections across instances and integrate pool lifecycle with Fluid compute using `attachDatabasePool`. [Pool lifecycle reference](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package). The current branch guard compares exact hostnames; pooled and direct Neon aliases must be safely normalized and regression-tested before configuring that combination. Do not solve it by weakening branch identity or using the owner at runtime. |
| Persistent worker/background reliability | `npm run worker` is a continuous process and the measured 53m46s analysis must survive request lifetimes. Keep it on the supervised external host with existing lease, retry, heartbeat and publication fencing. A function timeout or `waitUntil` is not durable job execution. Current documented function limits remain below that measured run even with extended duration. [Limits](https://vercel.com/docs/functions/limitations), [duration](https://vercel.com/docs/functions/configuring-functions/duration). |
| Local Ollama | Vercel's `localhost:11434` is the Vercel instance, not this developer machine. Current Ollama URL validation intentionally permits only local/container hosts. Worker co-location preserves that protection; remote inference would require a deliberate secured adapter/configuration and quality validation. The optional gateway's existence/hello endpoint does not prove enabled inference or equivalent model quality. |
| Uploads and storage | Default local uploads are not durable across function instances. Use the existing private object-store adapter after deployment-specific IAM/tenant/readback checks. The app accepts 10 MiB CSV by default, while Vercel function request/response payload limits are 4.5 MB; use authenticated direct-to-private-storage upload plus bounded server-side verification, or a clearly approved smaller transport limit. Large exports also need transport verification. [Function limits](https://vercel.com/docs/functions/limitations), [runtime filesystem](https://vercel.com/docs/functions/runtimes). |
| Sessions | Keep `connect-pg-simple`, stable `SESSION_SECRET`, secure cookies and the correct proxy/origin configuration across instances. Test HTTPS login/logout/expiry/CSRF in preview before release; no MemoryStore fallback. |
| Environment and secrets | Configure restricted `APP_DATABASE_URL`/`WORKER_DATABASE_URL`, authoritative branch identity, `SESSION_SECRET`, `NODE_ENV`, `COOKIE_SECURE`, `TRUST_PROXY`, `APP_ORIGIN`, model/policy settings and private object-store credentials in the appropriate service scopes. Never bundle `.env`; keep migration-owner credentials out of web/worker runtime. |
| Distributed operations | In-process login/upload rate limits do not provide a shared multi-instance budget. Validate shared rate limiting, queue recovery after host restarts, observability, backup/restore, upload retention and connection limits before release. |
| Production tenant isolation | Re-run authenticated own/foreign tenant reads/writes/exports with restricted production-equivalent roles on an approved preview target. No production DB writes or deployment validation occurred in this closeout. |

This architecture is a reasoned deployment plan based on the repository and current platform documentation, not an executed hosting acceptance test. Free continuously available worker/inference capacity has not been established; this workstation alone is not a reliable production service.

## Checkpoint decision

The exact proposed files, complete Git status and private-data exclusions are in [the checkpoint inventory](final-mvp-checkpoint.md). The accumulated source/tests/docs and synthetic evidence can be preserved without claiming MVP certification. No broad staging command is proposed. Review and explicit approval must precede any staging/commit/push. Deployment remains a separate phase.

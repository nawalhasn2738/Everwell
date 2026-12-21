# Everwell implementation assessment

Assessment: 18 December 2026, Asia/Karachi. Baseline commit: `0f760d61754c771944275d29731331082dd805f5`. Working tree initially clean. Inspection/documentation only; no application fixes, dependency installation, configuration changes, deployment, commits or pushes.

## Evidence standard

The original **Everwell MVP Plan (2-Week Technical-Depth Build)** was read in full using installed pypdf from `D:/Documents/Projects/Everwell_MVP_Plan__2-Week_Technical-Depth_Build_.pdf` (11 pages). Requirements: page3; pipeline: pages4-5; playbook: page5; screens/API: page6; tests: pages7-8; permitted scope reductions: page9; definition of done: page11. The source PDF is outside Git; preserve a durable reference when sharing. `docs/DECISIONS.md` records subsequent choices, including Ollama, deterministic recommendation wording, separate recommendation jobs, and stopped evaluation work.

**Verified** means an inspected implemented execution path supported by relevant saved functional evidence within stated boundaries. It does not mean independently rerun here, browser verified, or production ready. **Partial** means an acceptance condition or important execution boundary remains incomplete. **Not implemented** means no meaningful implementation. **Unverified** means code exists without adequate demonstrated behavior. Documentation errors are tracked separately. No completion percentage is inferred from tests.

Current `npm test` was attempted on Node v24.14.0: **76 tests, 42 pass, 34 fail, 0 skip**. Of the34 failures,33 are test-file import failures for missing packages (including `ajv` and `pg`); one is `spawnSync git EPERM` in `tests/published-evaluation.test.js` when launching its clean-checkout child process. These are environment/import/process-permission failures, not34 established product defects. The complete intended suite did not run. Log: `%TEMP%/everwell-assessment-tests.log`. No packages were installed. Docker is not on PATH. No native DB, app/browser workflow, model request, evaluation regeneration or deployment ran here.

Historical `evaluation/testing/status.json` and `node24-final.log` record **412 pass, 0 fail, 1 skip / 413**, generated 9 December 2026. Native concurrency was skipped; 132 running-app probes were blocked; manual browser checks were not executed. These are not current passes. Frontend HTTP suites use Supertest/PGlite; `tests/frontend-progress.test.js` uses `node:vm` and a simulated DOM, not a browser.

A read-only Node probe confirmed that `ingestionConfig` accepts a generation named `overall`. Downstream duplicate rule IDs are established by code tracing, not an executed DB publication test. No cross-tenant exploit is claimed.

## Repository state and architecture

| Area | Actual implementation/evidence | Boundary |
| --- | --- | --- |
| Runtime | Express5/EJS modular monolith, native fetch; `src/app.js`, `server.js`, `config.js` | README/Docker target Node24; package engine allows >=22 |
| Packages | `package.json`/lock: ajv, bcryptjs, connect-pg-simple, csv-parse, dotenv, EJS, Express/rate-limit/session, Helmet, Multer, pg, Pino; dev PGlite/pgvector and Supertest | No bundler, external queue, Playwright package/config/script |
| Scripts | start/dev/worker, db:migrate/roles/setup/seed, demo:generate, evaluate/phase4/phase5, full tests and phase2-6 subsets | Evaluation commands can write artifacts/invoke models; none regenerated here |
| Data | Seven migrations: tenant/users, questionnaires, uploads/responses, jobs, analysis/cache/theme/membership/segments, recommendation audit/evidence | Foundation documents/chunks remain; active survey vectors are in embedding cache |
| Configuration | `.env.example`, ingestion/analysis config, `config/playbook.v1.json` | No private secrets copied/read for this report. Native default OpenAI; examples/Compose explicitly Ollama |
| Tenant scope | `src/db.js::withTenant`, explicit bound company predicates, FORCE RLS and composite FKs | Application tenant context remains a trust boundary; compromised runtime credentials are not made harmless by RLS |
| Queue | migration001 `claim_job`, `src/worker/*`, fenced repositories | SKIP LOCKED/five-minute lease/advisory execution lock; native contention unverified |
| Frontend | Six requested screens plus reachable foundation document/jobs/user-directory pages | Extras are retained functionality, not reasons to rebuild |
| Packaging | Dockerfile, Compose/testing Compose, Postgres17+pgvector, migrate/roles, separate worker, optional seed/Ollama | No demonstrated Docker boot; localhost HTTP defaults are not deployment sign-off |
| Evaluation | scripts/lib, examples, evaluation artifacts and results reports | Fixture/live/experiment/cached/stopped evidence must stay distinct |

### Schema, permissions and migrations

Migrations001-002 provide company-local identities, company/email uniqueness, tenant-safe composite references, survey/respondent uniqueness, ready-status checks and a trigger preventing invalid/count-mismatched survey jobs. Indexes cover tenant lists, pending jobs, session expiry and response generation grouping. Migration003 adds unique analysis run keys, normalized classifications/memberships, caches and segment keys. Migration004 adds recommendation runs, rule evaluations, gaps, trigger/gap links and evidence. Migration005 enforces source-survey/original-cell associations. Migration006 prevents questionnaire updates/deletes. Migration007 permits variable vector dimensions and checks vector length/provider.

Tenant tables FORCE RLS. Companies are globally looked up by slug for authentication; sessions use opaque IDs rather than a company column. This is intentional, not an unscoped result query. `scripts/roles.js::provisionRoles` separates grants; only worker gets queue-claim execution. `assertRuntimeRole` rejects superuser/bypassrls startup in server/worker. Owner-only migration/seed use remains essential. Native grants, function ownership and cross-connection context cleanup need actual PostgreSQL proof. App UPDATE grants on jobs/analyses are broader than individual actions; no route bypass was established.

`scripts/migrate.js::migrate` serializes migration runners, applies each file transactionally and records filenames, not checksums. Do not edit applied migrations. No ANN index is needed for current JS centroid clustering; absence is not a missing MVP feature. Larger-input costs remain unmeasured.

## Pipeline trace

| Stage | Functions/modules and data flow | Finding |
| --- | --- | --- |
| Upload | app auth/role -> bounded multipart -> CSRF -> `routes/surveys.js` -> `services/ingestion.js::upload` | File writes follow authorization/CSRF; parsing itself occurs before CSRF, within limits |
| Structure | `ingestion/csv.js::readCsv` | UTF8/BOM, quoting/width/header/control checks, bytes/rows/columns/cells bounded; UUID private filename, hash/settings recorded |
| Mapping/clean | `map` rereads/hash-checks original -> `validateDataset` | Required ID/text mapping, trim/NFC/newline clean; raw cells/source rows retained; exact duplicates removed, conflicting duplicates invalidate all |
| Segment/stats | `segmentAge`, `computeStatistics` | Config/reference year snapshot, Unknown optional values, hand-countable deterministic stats; reserved name collision remains |
| Save | `repositories/surveys.js::saveValidation` | Locks survey; remapping after job denied; invalid dataset stores zero responses/no stats; atomic replacement |
| Start | analysis route/service -> `repositories/analyses.js::enqueue` | Role, UUID, tenant, ready/count and SQL-trigger gates; questionnaire/config snapshot; run-key dedupe and linked job transaction |
| Claim/load | `processNextJob` -> `processAnalysisJob` -> fenced job repository | Advisory execution lock held on reserved connection; short transactions close before network; token/lease checked on mutations |
| Units/embed | `runAnalysis` -> `buildUnits` -> provider/embed cache | Identical unit text deduped; vectors normalized; tenant cache; 6000 chars/response,1500/unit,8 units; short policy-neutral rows |
| Discovery | `discoverClusters` | Ordered cosine centroid discovery; default max200 clusters/20 themes/support2; discards/overflow recorded; no truth labels in runtime |
| Labels | `generateLabels`, schemas, optional `theme-merging.js` | Questionnaire context supplied, constrained label/description/placeholder, three semantic attempts, validated cache; merge experiment not default |
| Sentiment | `classifyResponseInputs` -> `classifyWithSplits` -> `validateClassifications` | Context/candidates/text supplied; exact ID coverage, candidate-only themes, original quotes; retries/splits. No independent semantic instruction-only detector |
| Numeric stats | `analysisStatistics` -> `finalizeClassifications` | JS counts/shares/tallies/sample flags, suppress under-supported final themes, first up-to-five member quotes; model never computes counts |
| Analysis verify/store | analysis repository `complete` -> `verifyAnalysisResult` | Independent arithmetic/source checks; normalized rows, summary and completed job publish atomically |
| Recommendation start | Authorized POST -> recommendation repository -> worker | Explicit second action/job against completed analysis; original context/playbook/source hash snapshots; no automatic chaining |
| Gaps/rules/wording | `recommendations/engine.js`, `rules.js`, `evidence.js`, `gaps.js`, `recommend.js`, `wording.js` | Six JSON rules; sample/count/share/purity/quote gates, unique-top pricing, Unknown suppression; deterministic hypothesis templates |
| Recommendation verify/store | `verifyPublication`, repository `complete`, evidence SQL trigger | Canonical recomputation, audit/source checks, atomic output; no partial publication |
| Read/export | `load-analysis.js`, `load-recommendations.js`, results `bundle`, export services | Rechecks normalized rows/source claims, no model calls on reads; incomplete results409, verified authorized exports |

The ordering is coherent as **two jobs**. Analysis storage precedes gaps/recommendations, differing from one final-store conceptual pipeline but documented and preserving reusable results. Ordinary HTTP analysis does not bypass readiness gates.

Worker/results verification trusts stored `responses.text/raw_values`; validation-report reads alone reparse/hash the disk file. Result verification is a stored-database-source guarantee, not fresh disk integrity attestation on every result read. Compose worker has no upload mount. Disk tamper/loss and privileged DB tamper need explicitly scoped QA; hostile-owner resistance is not claimed.

Quotes must occur in both cleaned response and a raw cell. Joined-field/Unicode-normalized excerpts absent literally from the original cell fail closed. This can reject legitimate feedback but never justifies weakening provenance. Numeric claims come from JS/SQL; label validators forbid quantitative text; recommendation templates and canonical verification reject altered figures/references. These checks establish provenance/arithmetic, not semantic correctness.

## README claim ledger

Significant assertions are grouped below across every README section; repeated commands inherit the runtime caveats.

| README claim | Classification | Evidence / correction |
| --- | --- | --- |
| Node24/Express/EJS/Postgres17/pgvector/separate worker, no bundler/external queue | Verified | package, Dockerfile, Compose, app/worker; clarify >=22 engine versus24 target |
| Phases1-6 implemented/six screens integrated | Partial | Routes/services/views and historical integration evidence exist; browser/native/security acceptance incomplete |
| Reviewed 300-row baseline: sentiment72.67%, support recall88.46%, others100%, trust3 | Verified saved measurement | Dated live metrics/alignment/error report; not rerun or real-data generalization |
| C02 recovered omissions/C03 negative/defaults unchanged | Verified saved experiment scope | experiment artifacts, config v1/v3; in-sample, not independent improvement |
| Alternate extraction stopped/unscored, fresh timing/repro skipped, Amazon inference not run | Verified disclosure | comparison/status/cached-replay/public artifacts |
| Injection12 pairs/15 rejections/11 incomparable | Verified execution; partial resistance | dated adversarial counts; seven instruction-only cases assigned UI evidence |
| Regression412 pass/one skip | Verified historical, current unverified | Dec9 log/status; current missing packages block full rerun |
| Local Ollama/no paid or mock fallback | Verified implementation | provider/config dispatcher/adapters; inference unavailable here |
| Host/container origins and007 preserving old vectors | Verified config/code; runtime unverified | Compose/env/config/migration007; models/network/profile not run |
| Saved baseline score makes no model calls; alignment review/hash-bound | Verified implementation/historical tests | evaluate CLI, live-local-evaluation, published-evaluation tests; no regeneration here |
| Local batch5/temp0/seed42/context8192/output4096/timeout240s | Verified | analysis config/Ollama adapter; separate OpenAI constants |
| Private caches excluded; cache scripts need original cache | Verified | gitignore and error/merge/replay scripts; committed reports readable |
| Scope follows original plan/approved decisions | Verified with deviations | PDF/decision log; literal API deviations below |
| Versioned questionnaire, idempotence/stale409/draft retention | Verified software boundary | questionnaire service/repo/routes, migration006, frontend-http; browser pending |
| Upload/map/invalid rejection/frozen job-linked survey | Verified software boundary | ingestion service/repo/migration002 and HTTP/security tests |
| Persisted progress/retries/reuse | Verified software boundary; native unverified | analysis repo/worker/status/progress.js; real contention/browser pending |
| Completed verified results/gaps/recommendations | Partial | bundle/verifiers/templates; gaps can lack context/evidence, direct per-gap source links absent |
| Original mapped verbatims/combined filters/50-row pages | Verified software boundary | results service/repo/view; full bundle loaded before filtering |
| Authorized verified JSON/CSV with method/sample/limits and formula hardening | Verified software boundary | exportBundle/exportCsv/csvCell/routes/tests; nested JSON stays original as disclosed |
| Source/numeric safeguards and sanitized logs | Verified implementation/historical negative tests | verification, migration005, errors/logger/security-http; not semantic immunity |
| Untrusted input/strict schemas reject invented IDs/extra numbers | Verified structure; partial semantic defense | prompts/provider/schemas; real source instruction text can still become evidence |
| Six data rules/thresholds/hypotheses/no generic fallback/no LLM wording call | Verified | playbook/rules/gaps/recommend/wording/workers; real usefulness unverified |
| Embedding/clustering/batching/caches/context snapshot | Verified | engine/config/providers; complete metadata/quality caveats remain |
| CSV limits/duplicates/configurable generation/Unknown/snapshots | Verified except custom-name safety | parser/validator/segmentation/config/repo; `overall` collision |
| Docker boot/migrate/roles/volumes/health/seed | Unverified runtime | configuration implemented; Docker absent here/historically blocked |
| Tests use embedded DB/SQL/roles/sessions/worker | Verified with suite-specific caveat | database/ingestion-http use DB sessions; frontend-http uses MemoryStore; only selected suites switch native |
| Structure lists services as auth/document validation | Partly outdated | services now cover ingestion/analysis/results/context/recommendations |
| Authorization/tenant predicates/FORCE RLS | Verified code, partial operation | middleware/repositories/migrations/grants; native/running ID tampering pending |
| Session rotation/idle30min/absolute12h/logout/role reload/CSRF/Helmet | Verified code/historical HTTP evidence | app/auth/security; browser cookies/HTTPS/proxy not demonstrated |
| SKIP LOCKED/leases/advisory lock/fencing/atomic publish/three retries | Verified code, native unverified | workers/repos/migration001; native test skipped |
| Public data still waiting for supplied dataset (last paragraph) | Incorrect documentation | Amazon source/import already committed; inference remains not run; contradicts accurate current-status section |

Also date the test headline, qualify blanket phase completion, distinguish VM tests from browsers, document literal API departures/two-step recommendation flow, reconcile generated sign-off with FR04/07/11 below, and document scope names/full metadata. Keep historical evidence rather than overwriting it with implied current success.

## Functional requirements

| ID | Status | Implementation and acceptance boundary |
| --- | --- | --- |
| FR-01 Tenant/RBAC | Partial | withTenant, middleware, company-scoped repositories, FORCE RLS/composite FKs and role grants; historical HTTP/PGlite evidence. Native RLS/grants/multi-session/running-app tamper not demonstrated |
| FR-02 Questionnaire | Verified | JSON form/service/repo, immutable versions006, enqueue snapshot, engine label/classification context; tests cover stale/double submits; empty context allowed/reported, browser pending |
| FR-03 CSV/mapping | Verified | Actual upload/parser/map/atomic validation/service+SQL job gates and hash checks; meaningful invalid rejection, not README-only |
| FR-04 Generations | Partial | Default boundaries/ranges/Unknown/settings snapshots implemented; accepted custom `overall` collides with aggregate recommendation scope/IDs |
| FR-05 Themes/sentiment/quotes | Partial | Backend count/share/sentiment and2-5 exact quotes; live precision100%, support recall88.46%; sentiment218/300 with82/97 personalisation errors. No quality threshold invented by audit |
| FR-06 Segments/sample flags | Verified | statistics/verifier/results/rules show per-generation sample/strict n<threshold flags and suppress small/Unknown conclusions; no-age notice, empty-theme population display still needs QA |
| FR-07 Gaps/context/evidence | Partial | detectGaps stores pointers/evidence when available; unverified_context has no context refs, unassessed has no evidence, both serialized as gaps. Gap UI lacks direct per-gap evidence drill-down |
| FR-08 Recommendations | Verified | Versioned six-rule JSON, gates, evidence/trigger/gap links, hypotheses, canonical publication/read verification/FKs; usefulness not independently validated |
| FR-09 Latest/results/verbatims | Partial | Explicit-ID results/newest-first list/filter/source links; no explicit latest-completed action, no tie-break in list order, real browser unverified |
| FR-10 Exports | Verified | JSON and CSV with method/sample/limits, auth/scoped verification, typed rows/formula hardening; browser download pending |
| FR-11 Run metadata | Partial | Models/prompt/config/context/local options saved. exportBundle omits classificationConfigVersion; OpenAI reasoning/output cap constants absent from saved params; runtime mutable tags lack resolved digest (evaluation tooling richer) |

Totals across exactly11 FRs: **5 verified, 6 partial, 0 not implemented, 0 wholly unverified**. Operational unverified checks remain explicit inside partial rows and QA. Verified does not waive release QA. Generated REQUIREMENTS_SIGNOFF is more optimistic; this audit intentionally considers additional acceptance edges.

### Architecture and literal API differences from plan

Preserve Express/EJS/Postgres/pgvector/local uploads/background queue/plain UI. Deterministic gaps/rules/wording and separate jobs are recorded decisions; do not add an LLM merely to match the initial diagram. Sentence centroid discovery is not literal map-reduce summaries, but batching/cache exist.

Plan page6 lists `/auth/login`, `/auth/logout`, `/me` and GET analysis `/themes`, `/segments`, `/gaps`, `/recommendations`. App uses `/login`/`logout`, no `/me`, consolidated server-rendered results/status and separate recommendation resources. Questionnaire PUT exists alongside POST. CLI uses evaluate plus web/worker orchestration instead of named run-pipeline/run-evaluation. Resolve the literal API checklist explicitly; missing routes do not imply missing underlying themes/gaps. Do not add redundant routes before that decision.

### Six screens

| Screen | Implemented states/path | Remaining verification/edge |
| --- | --- | --- |
| Login | Seeded company/email/password; validation400, generic401, limiter, rotated session, logout | Actual seeded boot, cookies/expiry/replay/browser |
| Questionnaire | Empty, required validation, saved/history, stale409/draft retained, Analyst read-only/Viewer403 | Browser keyboard/forms; historical version-detail UI not required |
| Upload/mapping | Empty/list/form, header mapping/preview, structural errors, invalid/ready reports, issue caps/sample flags | Global error pages/correction navigation/draft retention need browser checks |
| Analyses/progress | Empty/list, queued/running JSON/poll, offline note/manual refresh, completion/failure/retry/dedupe | List manual refresh; latest-completed action/tie ordering; network/browser proof |
| Results | Verified stats/quotes/method/limits, no themes/no age; no/pending/failed/completed recommendation | Pre-completion409; gap evidence presentation; no-theme segment population visibility |
| Verbatims | Combined validated filters/source links, pagination50, no matches/invalid filters, escaped originals/sample counts | Full bundle verification then memory filtering;10k/browser performance |

### Security

| Concern | Defenses traced | Residual evidence/risk |
| --- | --- | --- |
| Tenant/ID tamper | Auth-derived scope, predicates, RLS, UUID validation, tenant/source FKs | Native and real HTTP positive/negative controls pending |
| RBAC | Server-side Admin context; Admin/Analyst ingest/start/retry; all roles results/verbatims/export | Viewer also reads own legacy documents/jobs (README permits); reconcile original stricter role wording |
| Session/CSRF | PG store default, HttpOnly/SameSite lax, secure configurable, rotation, idle30min/max12h, active/role reload, constant-time token | Some frontend tests MemoryStore; persistent sessions/restarts/actual HTTPS proxy not demonstrated |
| CSV/files | Bounds/UTF8/parser rejection/private UUID/auth before write/hash | Synchronous CPU/memory; crash orphan files; formulas remain source data but flat CSV export hardened |
| Prompt injection | Fixed instructions, escaped untrusted JSON, no tools/secrets, schemas/IDs/quote guards/retries | Live probe inconclusive; seven instruction-only cases accepted. Provenance cannot prove semantic fit |
| Untrusted display | EJS escapes, JS textContent, validated filters/source links | Trusted include directives not arbitrary HTML; real malicious browser cases pending |
| Privacy/logs | Only mapped response fields exported; private paths/credentials excluded; branded errors/log serializers | Mapped PII visible to authorized tenant intentionally; redaction outside MVP |
| Exports | Auth/scoped completed bundle/reverification; formula prefixes flat cells | Nested JSON retains source strings as disclosed; own-tenant sensitivity intentional |
| DB roles | Bound SQL, transaction context cleanup, startup role checks, worker-only claim | Owner access remains privileged; native function/grants/concurrent connections unverified |

## Evaluation requirements and actual evidence

| Criterion | Evidence | Meaning |
| --- | --- | --- |
| Themes | Dated live300 metrics: personalisation97/97, pricing73/73, UI117/117, trust3/3, support46/52; all precision1; micro336TP/0FP/6FN | Reviewed synthetic evidence, repeated templates/tiny trust; no real-language generalization |
| Sentiment |218/300=72.67%; personalisation82/97 wrong | Actual reliability limitation affecting rule eligibility; agree acceptance before tuning; preserve truth |
| Quote/number match |365/365 quote checks,256/256 number checks |100% accepted-output provenance/arithmetic; rejected attempts excluded, semantics unproven |
| Deterministic fixtures | phase3/4/5 metrics and adversarial harness | Software/evaluator validation; phase5 fixture misses personalisation/trust; not live scores |
| Live injection |12 pairs/15 rejected runs/11 incomparable; seven instruction-only nonneutral cases;54 outputs audited | No observed disclosure/schema break; most controls rejected; classification-only, not full pipeline resistance |
| Recommendations | phase4/5 fixture coverage/misses/source examples | Live themes baseline plus rule code does not establish full live usefulness |
| Performance1k/10k |10k ingestion software coverage;1000 cached clustering-only diagnostic; historical resumed300 ~117.34min | No complete fresh1k/10k timing; no fabricated throughput/SLA |
| Reproducibility | Snapshots/cached backend replay, zero new model requests | Independent repeat skipped by decision; plan allows dropping that test, metadata still required |
| Public data | Official Amazon1000 import/source committed, first300 inference not run | Plan page9 permits dropping; do not restart expensive work silently |
| Approach comparison | Extraction done/classification incomplete/unscored | Optional comparison not a blocker; no experimental-default promotion |

Reference files: `evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T150653600Z-{analysis,status,metrics,alignment,error-analysis}.json`, associated alignment-review; `...20261209T124531233Z-adversarial-probe.json`; `...cached-replay-and-scale.json`; `evaluation/phase5-deterministic-metrics.json`; `docs/RESULTS.md`, RESULTS_APPENDIX and TESTING. Previously stopped timing/repro/public/comparison work stays stopped during this audit. Measurement gaps need later explicit closeout/measurement decisions.

### Definition of done (page11)

| Item | Assessment |
| --- | --- |
| Seeded login/context/upload | Partial: persisted software path; actual Docker/browser pending |
| Themes/sentiment/quotes/segments/gaps/recommendations | Partial: two-job implementation; quality/custom-name/gap presentation limits |
| Planted themes and precision/recall report | Demonstrated saved synthetic run; support misses disclosed |
| Every quote verified/every figure computed | Strong publication/read safeguards and historical accepted evidence; source trust boundary retained |
| Results/verbatims/sample sizes | Partial until real browser/empty/no-age QA |
| Tenant/role/injection tests pass | Partial: software history, native/live gaps, semantic injection outcomes unresolved |
| README/decisions/evaluation/limitations | Present; contradictions/overclaims need reconciliation |

## Dead code, duplication and incomplete integration

- `services/ingestion.js::requireReadyForAnalysis` is used by tests; production analysis enqueue repeats readiness separately plus SQL trigger. Overlapping defense risks drift; do not delete guards just to deduplicate.
- `analysis/engine.js` has unused imports of statistics/classification helpers; legacy prompt branches are intentional compatibility, not wholly dead code.
- `responses.embedding` and document chunks are not populated by survey engine; tenant embedding_cache is active. Foundation document/jobs routes remain reachable.
- Source checks appear in model schemas, recommendation evidence, publication/read verification and SQL. Redundancy is useful but requires policy-consistency tests.
- `services/documents.js` throws unbranded validation errors; `publicMessage` hides intended details. Legacy draft form issue, outside six-screen core.
- Many evaluation manifests/private cache dependencies and generated sign-off statuses can drift; use one dated evidence ledger and retain historical limitations.
- Gap uncertainties live alongside supported comparisons; recommendation generation needs a second action; latest failed recommendation hides earlier completed output by design. Explicit QA/documentation needed.
- Lists cap100/history50; verbatim filtering loads full bundle. No general search/pagination expansion required, but accepted10k workload needs measurement.

## Unresolved uncertainties

No current full regression/native PostgreSQL/Docker/browser/download/fresh model/public inference/full-scale timing/independent live rerun was demonstrated here. Static code cannot establish deployed host/proxy/model behavior. **No P0 exploit is confirmed**; native tenant/security validation and semantic injection resistance remain P0 release gates. Companion roadmap distinguishes confirmed defects, semantic limitations, evidence gaps and optional scope.

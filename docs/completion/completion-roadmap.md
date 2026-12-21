# Everwell completion roadmap

Date: 18 December 2026. Baseline: `0f760d61754c771944275d29731331082dd805f5`. This document proposes future work only. No fixes, dependencies, tests, configuration, migrations, commits, pushes or deployments were performed by this assessment.

The implementation is substantial; completion depends on closing concrete acceptance edges and collecting missing evidence. Preserve the modular monolith, EJS, Postgres/pgvector, tenant RLS, local upload provenance, separate worker, strict verification and working functionality. No framework/queue replacement or extra product scope is warranted.

## Priority policy

- **P0 Critical:** security/integrity/core reliability defects or evidence gates that block reliable release. A P0 validation gap is not automatically a confirmed vulnerability.
- **P1 Major:** original requirement incomplete/unreliable, or essential acceptance evidence absent.
- **P2 Moderate:** meaningful robustness/usability/documentation/coverage improvements within current design.
- **P3 Optional:** work explicitly outside MVP or permitted to be dropped by the plan.

Every row identifies the condition, location, consequence, required action, test and milestone impact. QA IDs refer to qa-criteria-matrix.md. Do not treat proposed verification as measured results.

## Prioritized gaps

| Gap / priority / type | Missing or incorrect; location | Why it matters | Required correction or closeout | Verification | Blocks MVP? |
| --- | --- | --- | --- | --- | --- |
| G01 P0 validation gate | Native tenant/roles/session isolation and running-app tamper not demonstrated; `db.js`, repositories, migrations, `scripts/roles.js`, `tests/database.test.js`, saved132 blocked probes | Embedded SQL/HTTP checks cannot establish actual role/function/connection behavior | Establish isolated native fixture and restricted app/worker roles, run positive/negative tenant matrix; fix only observed failures | TEN01-04,SEC01,AUTH03-05,OPS01/02; retain native role/function/context logs | Yes: security closeout; no exploit confirmed |
| G02 P0 semantic security limitation | Classification-only injection probe has11 incomparable pairs/7 instruction-only inputs accepted as UI evidence; `classification.js`, schemas/prompts, engine, recommendations/evidence, evaluate-live-injection | Exact valid quotes can still describe commands as customer concerns and contaminate findings | Improve relevance/instruction-only handling using measured minimal changes; establish independently valid matched controls; evaluate upload/context through recommendations without weakening source/schema guards | AI02/03,PIPE04/05,VERIFY01/02; no invalid control counted secure pass | Yes: unresolved prompt-injection acceptance |
| G03 P0 core reliability evidence | Native two-worker claim/recovery not executed; worker/repositories/migration001 and native concurrency test | Lost/duplicate/stale publication cannot be dismissed from single-connection evidence | Execute existing native claim test, add missing real multi-connection recovery/advisory-lock/fencing cases in later work; test process loss during inference/cache/store | JOB03/04,PIPE01,VERIFY02; distinct PIDs/tokens, one terminal publication | Yes for reliable worker release |
| G04 P0 validation infrastructure | Current suite has33 missing-package load failures and one git child-process EPERM; no running app/browser/Docker proof; package/scripts, Compose, tests | Current candidate cannot be independently signed off using Dec9 logs | Later install locked dependencies under authorized QA scope; clean local disposable build/migrate/seed/session/worker workflow; preserve current artifacts | OPS01/02,AUTH01,CSV01,JOB02,UI01,EXPORT01 | Yes: present blocker, not code defect |
| G05 P1 confirmed config defect | `ingestion/config.js` accepts band `overall`; `recommendations/rules.js` builds aggregate+band scopes with same string; rule_evaluations PK in004 | Duplicate evaluation/trigger IDs prevent recommendation publication for accepted config; aggregate/segment meaning collides | Reject/document reserved name or use distinct typed internal scope identifiers; preserve existing default behavior and plan migration for any affected persisted surveys if needed | SEG03 plus native enqueue/worker/publication; custom normal bands/defaults unchanged | Yes: FR04 configurable contract |
| G06 P1 semantic quality limitation | Baseline sentiment218/300, personalisation82/97 wrong; classification/prompt/provider and downstream gates | Recommendation eligibility depends on interpreted sentiment; source provenance does not fix meaning | Agree acceptance policy before tuning; review error taxonomy, use independent/held-out small corpus; any prompt/options change versioned and benchmarked against unchanged truth | AI01,REC01/02; report per-category recall/precision and sentiment/errors; no automatic promotion | Yes: explicit quality acceptance needed; no plan-defined sentiment threshold invented |
| G07 P1 functional acceptance | `gaps.js` serializes context-free/evidence-free uncertainty as gaps; recommendation-results partial lacks per-gap source evidence links | FR07 says each gap cites context and supporting data; readers cannot directly audit every comparison | Keep uncertainties visible but distinguish their type/presentation from substantiated gap comparisons; expose context/version and supporting response links for actual gaps; preserve no-fabrication behavior | GAP01/02,UI01,EXPORT01; every substantive gap resolves context and source; uncertainty never asserted fact | Yes: FR07 |
| G08 P1 results contract | Explicit-ID results/newest-first list only, no explicit latest-completed action and no timestamp tie-break; analyses repo/routes/views | FR09 latest analysis acceptance ambiguous; newest pending run is not latest completed result | Define latest scope (company or survey) and deterministic completed selection; implement smallest navigation/query change, retain run history and explicit IDs | UI02 plus ties/new pending/failed/foreign tenant; UI01,VERB01 | Yes unless current selection semantics explicitly accepted as satisfying plan |
| G09 P1 reproducibility metadata | `services/results.js::parameterKeys` drops classificationConfigVersion; OpenAI reasoning/output cap hardcoded in provider, absent params; runtime Ollama tag mutable | Export/run recipe cannot fully explain effective request; eval digest evidence does not automatically apply to app jobs | Snapshot effective provider options/versions without secrets and include required metadata in exports; capture resolved local model identity where available, report unavailable historical values honestly | META01,Q03,EXPORT01; compare request body/DB/export, preserve old runs | Yes for complete FR11 metadata; fresh independent rerun not required |
| G10 P1 browser validation | Six screens/downloads only software/VM evidence; tests/frontend*, public/progress.js, all views | Real form/navigation/poll/download/cookie behavior not established | Small Chromium Playwright setup after authorized implementation; exercise role/tenant workflows, failure/empty/loading states plus manual keyboard checks | Browser cases in matrix, especially AUTH01,Q01/02,CSV01,JOB05,UI01/03,VERB01,EXPORT01/02 | Yes: end-to-end DoD |
| G11 P1 performance evidence | No full1000/10000 pipeline timing; only10k ingestion and1000 cached clustering; engine/clustering/results verification/bundle | Advertised upload capacity is not AI/worker/read/export capacity; synchronous parse and full-bundle revalidation may hurt responsiveness | Respect previous stop: first record explicit budget/scope decision; then measure authorized full runs with hardware/cache/provider state, or explicitly defer scale criterion without claiming passed performance | PERF01 plus CSV07/JOB04; timings, memory, retries, integrity and result/read latency | Unqualified plan sign-off yes; explicit scoped deferral required if not measured |
| G12 P1/P2 contract decision | Original API checklist differs from routes; original Viewer role says results/verbatims only while legacy docs/jobs readable | Literal plan adherence and user permissions must be defensible | Document accepted form-route substitutions and foundation access, or implement only required missing APIs/restrict legacy permissions after decision; do not build redundant API/features blindly | TEN04; direct route contract tests; all six screens remain usable | Yes for literal checklist until explicitly resolved; redundant APIs not inherently required |
| G13 P2 docs inconsistency | Last README paragraph says waiting for dataset despite committed Amazon import; blanket phase completion/current tests; generated signoff overlooks edges | Misleads review/closeout and can overwrite accurate limitations | Reconcile README/current results/signoff generator with dated actual evidence, stopped jobs and this audit; clarify Node24 target vs>=22 engine and suite-specific native coverage | Published-evaluation/report tests; manual compare all FR/evidence counts | Accurate documentation is DoD; edits small, after fixes/evidence |
| G14 P2 source/operations boundary | Worker/results verify stored DB cells; only validation report rehashes original file; uploads crash-orphan possible | Source loss/corruption boundary needs clear expectations and recovery | Explicitly document stored-source guarantee; validate backup/restore and file-integrity failure behavior; add minimal reconciliation or stronger boundary only if required by approved integrity contract | CSV09,VERIFY02,OPS01 with source restore; no silent recreation | Provenance must remain reliable; orphan cleanup alone not MVP blocker |
| G15 P2 UX/robustness | No-theme results have no per-theme segment rows; full bundle loaded for every filter/export; generic global upload errors; legacy unbranded document errors | Edge-state clarity and resource use; legacy validation message hidden | QA empty/no-age state first; add population summaries/correction guidance only if acceptance fails; fix branded legacy validation if retained; optimize only measured bottlenecks | UI03,VERB01,CSV03,PERF01,OPS03; useful sanitized errors | Core sample visibility/recovery failures block; cosmetic/legacy-only issues do not |
| G16 P2 maintenance | Unused engine imports, response embedding/chunk foundation, duplicate readiness/source checks, many status manifests | Dead-looking artifacts and drift complicate future changes | Document active stores/legacy paths; remove unused imports only with compatibility evidence; retain independent gates, consolidate evidence ledger rather than remove safeguards | Full regression + legacy prompt/cache tests and baseline report replay | No standalone blocker |
| G17 P3 explicitly optional | Fresh independent reproducibility, alternative discovery completion, real-data inference, theme curation/editor, PII redaction, charts/new UI | Original page9 permits dropping first three; later-product features outside MVP | Leave deferred with honest limits; do not restart stopped hours-long work or promote C01/C02/C03 defaults without a separate approved objective | If later pursued, independently reviewed/versioned evidence and separate acceptance | No; metadata and existing verification/eval harness still required |

There is no confirmed cross-tenant exploit in this audit. P0 G01/G03/G04 are evidence/reliability gates. G02 has observed historical semantic failures but no demonstrated disclosure/executable operation. G05 configuration acceptance is directly reproduced; duplicate-ID publication consequence is code-traced and needs fixture confirmation. This distinction should survive issue creation and status reporting.

## Implementation phases, in dependency/risk order

### Phase A â€” Re-establish an executable baseline and freeze contracts

**Objectives:** Make the unchanged candidate independently reviewable, establish safe fixtures, and resolve only acceptance ambiguities needed for later work. This is the recommended next phase; it is not deployment.

**Likely files/modules:** package/lock (installation only unless a proven incompatibility), existing compose/testing Compose, scripts/migrate/roles/seed, tests/database/ingestion-http/native-queue-concurrency, docs/TESTING/DECISIONS, scripts/probe-live-app and its fixture description. Inspect current app/worker secrets privately; do not expose or overwrite them.

**Dependencies:** None. Future setup/install is separate from this assessment, which expressly did not install dependencies.

**Work:** Set up disposable PostgreSQL17+pgvector with runtime roles; install locked dependencies; run full suite; build/boot existing containers locally; seed six accounts; capture role ownership/health/session persistence. Supply real own/foreign fixture IDs to existing live probes. Agree latest-results scope, uncertainty-versus-gap presentation, literal API/Viewer compatibility, quality acceptance, and timing budget/defer decision. Prior stops remain in force until explicitly revised.

**Automated tests:** Existing full regression, native DB/ingestion/concurrency suites, actual HTTP abuse probes with valid controls. No need to duplicate implementation in new tests.

**Manual cases:** AUTH01/03/05,TEN01/04,CSV01,OPS01,OPS03.

**Acceptance:** Intended suite fully loads and passes; critical native cases execute; clean/preserved boot and all six seed logins work; actual current evidence ledger produced; failures preserved and routed to later phases. Setup success alone does not sign off security semantics.

**Definition of done:** Reproducible local instructions, fixture ownership/cleanup rules, test logs with Node/PG versions, no unexplained import/boot failures, explicit contract decisions. G04 closed; G01/G03 evidence ready to evaluate.

### Phase B â€” Close security and worker integrity gates

**Objectives:** Demonstrate tenant/RBAC/session isolation and native queue correctness; correct prompt-injection semantic contamination with valid controls. Preserve all quote/numeric/schema/RLS fences.

**Likely modules:** db/middleware/auth, scoped repositories, roles/migrations only if proven defect, worker analysis/recommendations/queue, analysis classification/schemas/prompts, recommendations/evidence, injection evaluator/harness, security/native integration tests.

**Dependencies:** Phase A fixtures, functioning full suite, private test accounts and accepted injection criteria.

**Work:** Execute native own-/foreign-ID/security matrix and two-worker contention/crash/reclaim/fencing scenarios. Fix observed route/role/lease failures with smallest change. Establish accepted benign injection controls; improve measured relevance handling for instruction-only source/context. Version changed prompt/policy and keep historical artifacts. Run full upload-to-recommendations probes as well as classification checks. No validator weakening or tool/secret exposure.

**Automated tests:** SEC01,TEN01-04,AUTH03-05,JOB03/04,PIPE04/05,VERIFY01/02; targeted invariants for each observed fix plus full suite. Live AI02/03 are actual bounded inference, not mocked secure-pass assertions.

**Manual cases:** Tenant tamper/downloads, role direct requests, expiry/logout browser, source/render/log checks; semantic review of every live pair and accepted recommendation.

**Acceptance:** No foreign row/write/export, stale owner cannot mutate/publish, at most one terminal publication, recovery works, no critical session leak; valid controls accepted, adversarial instructions do not become fabricated survey findings/recommendations; exact source/count constraints remain100% on accepted output.

**Definition of done:** G01-G03 closed with actual native/browser or live evidence as appropriate; current full regression passes. Unresolved/incomparable critical cases remain blockers, never converted to passes.

### Phase C â€” Correct functional acceptance and metadata edges

**Objectives:** Close configurable-band, supported-gap, latest-results and run-recipe requirements without architectural change.

**Likely modules:** ingestion/config; recommendations/rules/gaps and output contracts; analysis config/provider/enqueue; results service/repo/routes, analyses list; recommendation/results views; export schema; focused ingestion/recommendations/frontend/verification tests. Prefer no schema change unless supported persisted-data compatibility requires it.

**Dependencies:** A contract decisions and B security invariants.

**Work:** Resolve reserved aggregate scope collision; distinguish substantive gap comparisons from uncertainty entries while preserving both; add direct per-gap context/source navigation. Provide deterministic latest-completed selection. Snapshot/export full effective request policy/options and model identity availability; do not backfill fictional historical metadata. Resolve literal endpoint/legacy Viewer contract by explicit documented equivalence or small needed changes.

**Automated tests:** SEG03 and valid custom/default regressions; GAP01/02 including no-context/no-evidence/aligned-strength; UI02 pending/failed/ties/tenant cases; META01 and old-export compatibility; Q03,EXPORT01/02,TEN04. Full verification/HTTP regression must remain green.

**Manual cases:** Custom band upload-to-recommendation; inspect each supported gap evidence link; latest results navigation; metadata/export comparison.

**Acceptance:** Accepted settings cannot produce duplicate scope IDs; substantive gaps all cite original context/evidence; uncertainty never established fact; deterministic latest completed result with source drill-down; effective run metadata aligns request/DB/export without secrets; agreed API/role contract satisfied.

**Definition of done:** G05,G07-G09,G12 closed, FR04/07/09/11 reassessed against actual evidence; old snapshots/references/results remain valid.

### Phase D â€” Establish defensible interpretation quality and performance

**Objectives:** Resolve sentiment usefulness explicitly and measure the remaining accepted workload; avoid tuning against unchanged truth and calling it independent success.

**Likely modules:** analysis classification/labels/config, provider options, evaluation/error analysis scripts, recommendation evaluation, statistics/verifier only if actual bug, saved run reports and docs/RESULTS. Results/bundle/clustering optimizations only after measurement identifies a bottleneck.

**Dependencies:** B semantic safety, C metadata and stable contracts, pre-agreed budget/acceptance from A.

**Work:** Review218/300 sentiment baseline and82/97 personalisation errors; prepare independently reviewed small held-out cases with sarcasm/requests/mixed/irrelevant text. Compare any versioned prompt/config change against baseline without changing truth or safety guards. Evaluate downstream rule consequences. If authorized after prior stop, record complete1000/10000 pipeline/read/export timing with hardware/cache/retries/memory, or explicitly record accepted scale deferral and narrow capacity claims.

**Automated tests:** AI01 plus unchanged theme/sentiment scoring and verifier suites; REC01/02 boundary/no-regression; PERF01,CSV07 and backend read/export integrity. Optional cached replay is not a substitute for full timing.

**Manual cases:** Full semantic error review, quotation/theme fit, per-gap/recommendation usefulness; inspect responsiveness during ingestion/worker completion/results/downloads.

**Acceptance:** Report per-theme precision/recall, sentiment/error counts and interpretation limits; meet pre-agreed quality policy,100% accepted quote/number checks; no manufactured performance figures or hidden rejected outputs. Measure approved scale successfully or explicitly close the deferral without claiming it passed.

**Definition of done:** G06/G11 closed by evidence or an explicit permissible scope decision; no benchmark/default promotion based solely on in-sample improvement. Optional comparison/public/fresh reproducibility stays deferred unless separately requested.

### Phase E â€” Browser QA and documentation sign-off

**Objectives:** Prove all six real browser flows and downloads across roles/tenants; reconcile final claims with evidence.

**Likely modules:** Minimal Playwright dependency/config/script and browser tests, existing views/progress/forms only for proven failures, README, TESTING, RESULTS/APPENDIX, DECISIONS, REQUIREMENTS_SIGNOFF and its generator. Keep these four audit files as dated baseline; add closeout records instead of silently rewriting history.

**Dependencies:** A-D acceptance passed/explicit permitted deferrals recorded; deterministic test fixture lane and small live lane clearly separated.

**Work:** Add smallest Chromium setup described in QA matrix. Exercise forms, context conflict, upload errors/correction, polling/offline/terminal/retry, empty/no-age/low-sample results, gap/source links, filters/pagination, both downloads, XSS/formulas, logout and all role/tenant denials. Perform keyboard/basic layout review. Correct only demonstrated failures. Reconcile contradictory dataset status, dated tests, native selection, model metadata and phase completion language.

**Automated tests:** Browser recommendations in matrix; existing full suite; published report/baseline replay tests; real current native security/worker checks. Critical browser failures cannot be waved away by Supertest passes.

**Manual cases:** All six screen positive/negative/empty/error states; AUTH05,UI01/03,VERB01,EXPORT01/02,OPS03; semantic review from D.

**Acceptance:** Every P0 and agreed P1 criterion passes on exact candidate, no unexplained blocked/skipped release gates, no runtime JS error or broken source navigation, downloads parse/match verified data. Readme/signoff reflect exact current run; no test count as completion percentage.

**Definition of done:** G10/G13 closed; core G14/G15 edge criteria resolved, G16 cleanup only if needed. All11 FR and page11 DoD reviewed individually with named evidence/limitations. Deployment remains unstarted.

### Phase F â€” Deployment preparation and deployment (final milestone)

**Objectives:** Prepare and execute deployment only after all preceding completion criteria have passed. This phase was not started by the audit. Original plan places deployment after MVP; it is kept last as requested.

**Likely modules/configuration:** Existing Dockerfile/Compose or chosen deployment manifest, runtime environment/secret handling, reverse proxy/TLS, migrations/roles, upload and DB backup/restore, release/runbook documentation. Keep hosting choices outside product UI. No monitoring/scaling platform expansion unless necessary for basic operation.

**Dependencies:** Signed A-E evidence and all required P0/P1 passes, expressly accepted plan-permitted deferrals, deployment target/authorization and privately supplied secrets. Elapsed time or a prior blocked test is not approval.

**Work:** Prepare concrete reviewable release/runbook, pinned candidate/model/version identities, secure cookie/proxy settings, restricted runtime users, persistent uploads/DB, provider reachability, migration ordering, backup/restore and rollback rehearsal. Remove/demo-disable local seeded accounts as appropriate for the chosen target. Execute authorized deployment, then smoke test the same tenant/role/core pipeline boundaries. No schema edits during release without regression/rehearsal.

**Automated tests:** Final full regression/browser/native gates on candidate; image/build/config validation; migration upgrade/restore rehearsal; post-deploy health/auth/own-/foreign-ID/export smoke with dedicated fixtures.

**Manual cases:** HTTPS login/logout, protected-cookie/cache behavior, one allowed upload-through-recommendation/source/export workflow, foreign-ID denial, failure recovery, backup restoration and rollback verification.

**Acceptance:** Real target has TLS/secure cookies/proxy configured, no owner runtime role/secrets in logs, source data persists across restart/rollback, worker/provider operate, release smoke passes, restore/rollback documented and tested. Any failure returns to relevant earlier phase; do not relabel deployment partial success as completion.

**Definition of done:** Approved immutable release deployed successfully, smoke evidence retained, data/backups/recovery verified, ownership/runbook handed over. MVP completion and deployment success are recorded separately.

## Exact recommended fix order

Current execution delta (19 December 2026): baseline, restricted native QA and free local-model activation have evidence; selected Phase C gaps (reserved scopes, per-survey latest completed navigation, evidence/uncertainty presentation and Viewer boundaries) now have targeted implementation/tests. Metadata is still partial: saved names/options are exposed safely, historical digests are unknown. Phase D is not closed: the bounded 1,000-row attempt did not complete and historical sentiment is 72.67%, below accepted overall 85%. A live mixed-sentiment failure is being corrected under an explicit version. Phase E browser execution is blocked by the browser runtime, despite HTTP passes. Phase F/Vercel remains untouched. See [the phased execution report](mvp-free-ollama-progress.md); do not interpret the historical matrix or successful infrastructure checks as full MVP completion.

1. Restore executable isolated baseline and agree acceptance boundaries (A).
2. Validate/fix tenant/session/native queue invariants and semantic injection resistance (B).
3. Fix reserved generation scope; gap evidence/uncertainty; latest completed results; complete run metadata and contract decisions (C, in that order).
4. Establish sentiment acceptance and authorized full-scale measurement/explicit closeout (D).
5. Execute real browser/download QA and reconcile every documentation claim (E).
6. Only then prepare and perform deployment (F).

Do not spend MVP time finishing alternative discovery, public-review inference or new UI/product features while these gates remain open. Every future change should have an observed problem, smallest correction and meaningful acceptance evidence; this audit authorizes none of those implementation changes itself.

## Non-browser continuation ? 19 December 2026

See [the continuation report](mvp-acceptance-continuation.md) for measured progress after the historical audit: positive live recommendation and low-sample controls passed, the full unchanged 1,000-row analysis completed with separately recovered HTTP exports, and versioned reuse/provenance/candidate-schema improvements passed regression checks. Cold-cache or diverse-text performance, independent adequately sampled sentiment acceptance, browser QA and deployment remain separate gates. Existing historical entries above are not blanket current failures or passes. No commit, push or deployment occurred.

## Permanent browser QA follow-up (20 December 2026)

The original G10 browser-runtime prerequisite is superseded for the explicitly authorized permanent Playwright framework: all six Chromium screens executed on verified disposable QA at desktop and narrow sizes. [Execution closeout](playwright-browser-qa-report.md): 30 passed, zero failed, two intentional duplicate-write skips. Wider manual accessibility/device/runtime and independent sentiment/deployment acceptance remain separate.

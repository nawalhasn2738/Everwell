# MVP acceptance continuation without browser QA

Later closeout, 21 December 2026: [final acceptance matrix and deployment blockers](final-mvp-acceptance.md), [browser execution ledger](final-mvp-browser-evidence.json) and [checkpoint inventory](final-mvp-checkpoint.md). This dated continuation and its frozen evidence remain intact; its browser-pending status has been superseded by actual Playwright execution. Sentiment limitations remain open.

Date: 19 December 2026, Asia/Karachi. Repository `D:/Documents/Projects/Everwell`, branch `main`. This report continues the previous phased evidence; it does not replace historical results or declare MVP acceptance complete.

## Boundaries and existing implementation

The Express/EJS app already implements upload/mapping, immutable questionnaire/analysis snapshots, local Qwen/Nomic analysis, deterministic statistics and recommendation rules, restricted native roles, tenant isolation, verification on publication/read/export, and HTTP acceptance tools. None was recreated. Prior unrelated uncommitted changes were preserved. No commit, push, deployment, Docker/WSL/browser installation, hosted migration/seed, credential or role change, paid inference, or production analysis was performed. Embedded regression fixtures use their own temporary databases.

The existing disposable QA endpoint was matched against current Neon CLI branch/compute metadata before writes: project `wandering-sky-60616421`, branch `everwell-qa-integration-20261218` / `br-quiet-lab-bifm2056`, database `neondb`. Both existing `everwell_app` and `everwell_worker` logged in with superuser=false and BYPASSRLS=false. Pending/running jobs were zero. Root `.env` and `.neon` selection were not rewritten. The CLI refreshed its ordinary host login session while reading metadata; database credentials were not changed. Connection strings and credentials are omitted from evidence.

## Actual improvements

1. **Versioned, opt-in exact-input classification reuse.** `CLASSIFICATION_EXACT_REUSE=true` / the QA runner's `--exact-reuse` snapshots `exact-source-candidates-v1`. Within one analysis only, identical submitted text and identical candidate IDs share validated classification content. Each respondent retains its own ID, classification, original-cell quote check, theme memberships and statistics. Different candidates are classified separately. Complete output coverage and the normal final publication verifier remain mandatory. Historical snapshots without the marker keep per-ID inference. Duplicate progress writes are coalesced to changed percentages or a thirty-second refresh; inference timeouts/lease fencing are unchanged.
2. **Execution-time provenance.** New analyses record provider/model names, configuration hash, prompt/policy versions, local server version and resolved chat/embedding digests where available. Provenance appears in saved results, the status page and JSON/CSV exports. Metadata uses the selected provider connection; an unavailable observation is explicit and does not mask missing-model/timeout errors. Prior snapshots are not backfilled. Runtime digests do not retrospectively attest cached-output origins, and evaluation status remains explicitly not-certified.
3. **Candidate schema correction.** A real local diagnostic returned an invented theme ID with no supplied candidates. Existing validation rejected all three attempts. New snapshots use `candidate-ids-v1`: generated theme IDs are constrained to supplied candidates, or themes must be empty when there are none. The existing per-response candidate/source verifier still runs. Historical snapshots retain their prior schema. No sentiment prompt, truth label, threshold, model option or security policy was relaxed.
4. **Reproducible quality/QA tooling.** Added strict sentiment scoring with confusion matrices, topic and sentiment class metrics, Wilson intervals, complete coverage rejection and explicit insufficient samples. Added a frozen reserve protocol, a read-only QA identity verifier and restricted analysis postchecks. Extended the existing live runner with source/accounting checks, HTTP CSV parsing, configurable bounded budgets, stage/model/DB timing and process memory/CPU observations. Existing test credentials are reused only with an explicit QA opt-in; no provisioning runs.

## Sentiment evidence

Historical saved analysis was re-scored without inference or changed labels. Exact analysis hash matches the user-reviewed snapshot. [Historical breakdown](../../evaluation/historical-sentiment-breakdown.json): **218/300 = 72.67%**, failing the unchanged 85% overall target.

Confusion matrix: rows expected, columns predicted.

| Expected | Positive | Negative | Neutral |
| --- | ---: | ---: | ---: |
| Positive | 3 | 0 | 0 |
| Negative | 25 | 207 | 57 |
| Neutral | 0 | 0 | 8 |

| Topic category | Correct / support | Sentiment accuracy | Sampling/status |
| --- | ---: | ---: | --- |
| Personalisation | 15 / 97 | 15.46% | Failed 80% |
| Pricing | 73 / 73 | 100% | Historical in-sample only |
| Support delay | 51 / 52 | 98.08% | Historical in-sample only |
| UI clutter | 117 / 117 | 100% | Historical in-sample only |
| Trust | 3 / 3 | 100% | Insufficient sample |

The 82 sentiment errors occur in the personalisation group. Saved source/error review shows request phrasing and polarity interpretation problems; output alone does not prove internal model causation. Truth was not relabelled. Theme precision/recall and exact quote verification are separate from sentiment meaning.

The first thirty-example frozen synthetic set failed on its first example because the model invented a non-candidate theme. Two actual attempts accepted zero classifications and produced **no full-dataset sentiment score**. That set became development-only after the schema correction; it is not independent validation of the corrected candidate. [Diagnostic evidence](mvp-acceptance-evidence/sentiment-development-diagnostic.json).

`examples/evaluation/heldout-sentiment-v2/` is a separate set constructed and hash-frozen after the correction, with thirty unique new sentences, ten per polarity and topic category. The exact configuration and expected model digests are frozen before inference. No labels/categories are sent to the model, no persistent classification cache is used, and no post-result tuning is permitted. Labels were authored by the coding assistant, not independently adjudicated humans. This tests classification with no candidate themes, not end-to-end discovery. It covers clear usability/service/value statements and does not adequately cover the historical personalisation-request failure, mixed sentiment, sarcasm or instruction-only inputs. The disclosed provisional per-category minimum is thirty and is not an approved power analysis: groups of ten cannot close the category gate. Dataset membership in model pretraining is unknown.

**Reserve evaluation completed: 30/30 correct (100%); 30 successful local Qwen calls; 1,068.627 seconds (17 min 48.627 sec).** [Frozen probe evidence](mvp-acceptance-evidence/heldout-sentiment.json). No prompt, configuration or labels were changed from its outputs. The original frozen configuration hash and expected model digests matched at execution.

| Expected sentiment | Predicted positive | Predicted negative | Predicted neutral | Class support/status |
| --- | ---: | ---: | ---: | --- |
| Positive | 10 | 0 | 0 | n=10; insufficient sample |
| Negative | 0 | 10 | 0 | n=10; insufficient sample |
| Neutral | 0 | 0 | 10 | n=10; insufficient sample |

Service, usability and value each scored 10/10, likewise insufficiently sampled. Overall descriptive Wilson 95% interval is 88.65?100%; each ten-example group is 72.25?100%. These intervals do not establish representative sampling or independent annotation quality. The **overall >=85% point target passes on this probe**, while the **adequately sampled category gate is unestablished**. The original overall 72.67% and personalisation 15.46% failures remain known; a different, easier distribution cannot erase them. No end-to-end discovery, relevance/mixed-flag accuracy or general production sentiment certification is claimed.

## Positive live recommendations

**Passed through actual restricted QA PostgreSQL, local models, Express HTTP, queue/worker, publication and retrieval.** [Evidence](mvp-acceptance-evidence/positive-live.json).

- Analysis `0592ee90-5095-40a4-92b0-695613afd4b7`; recommendation run `7f89ada6-13f6-4ba4-8f82-8d940d9bd0af`.
- Twelve unique synthetic source respondents, all twelve normalized classifications and memberships persisted. One unique sentence is deliberately repeated; this is a threshold/persistence fixture, not diverse language or independent human opinions.
- Actual Nomic embedding plus Qwen label and classification calls: three successful local calls, no failed calls. Eleven identical-input classifications reused and revalidated. The normal rules generated **one** hypothesis combining `ui_clutter` and `usability_difficulty`; each overall trigger used 12/12 respondents, share 1.0 and unchanged minimum sample ten. Five stored quotes link to original source response IDs; all evidence was checked against original mapped cells.
- Actual recommendation display and verified export succeeded; foreign-tenant access returned 404. The prior four-row completed result remained low-sample and produced zero recommendations. Its saved configuration hash still matches the original snapshot.
- Total harness elapsed 187.683 seconds, including preflight/login/uploads/analysis/recommendations/retrieval. Model HTTP time 115.506 seconds. Observed worker database time 36.429 seconds across 286 queries and 32 transactions. These sums are diagnostic subsets, not an exhaustive decomposition of wall time.
- Peak sampled Node RSS 123,179,008 bytes; summed Ollama/llama process working set 5,059,821,568 bytes. No browser interactions or downloads were performed.

## Full 1,000-row measurement

**The full analysis completed and its exports were independently verified; the original uninterrupted harness did not pass.** [Measurement and recovery evidence](mvp-acceptance-evidence/benchmark.json). Analysis `00f0fff9-9f78-49a0-b398-1bf2a238aad2`, job `ab4b8763-d42f-4080-97c2-48af0a7d2d3b`. It uses the existing unchanged 1,000-row/40-unique-text CSV and an explicit 7,200-second ceiling, single-response inference, Qwen/Nomic and the opt-in reuse policy. Earlier failed analysis/records/cache were retained. The prior 304.865-second attempt stopped at an operator budget, not a proven hardware limit.

This new run is warm application cache: forty embedding reads and cached labels were observed before sentiment processing. No cache was deleted to manufacture a cold run. Runtime metadata cannot prove historical cached values' model digests. The immutable benchmark snapshot predates the later candidate-schema correction; that correction is not retroactively applied to this run. Early local regression checks overlap part of measurement, so this is not a dedicated idle-machine benchmark.

Actual terminal measurements:

| Measurement | Observed result |
| --- | --- |
| Full source / normalized classifications / memberships | 1,000 / 1,000 / 1,000; four verified themes |
| Source identity | All original respondent IDs and original raw text matched the unchanged CSV hash `862e10c91a4aca9dcdff0680cde04c10dca9258a62a6908d9a7811ce86d05c0c` |
| Coverage | Zero skipped, truncated or overflow rows; 960 exact-input reuses revalidated per source |
| Analysis-run wall time through original harness exit | **3,226.542 seconds (53 min 46.542 sec)**; full publication completed before that exit |
| Nominal source throughput over that measurement | 0.30993 respondents/second; this excludes later successful HTTP export recovery |
| Model requests | 40 successful Qwen calls, zero failed calls; 40 warm embedding cache hits and one cached label resolution |
| Total model HTTP time | 2,984.940 seconds, 92.51% of measured wall time |
| Model load / prompt evaluation / generation | 0.423 / 1,489.350 / 1,492.542 seconds; 5,040 generated tokens |
| Observed worker DB work | 1,788 queries, 291 short transactions, 221.463 query seconds; 162 LLM-cache and 40 embedding-cache queries |
| Stage intervals | Embedding cache 30.570 s; clustering 6.582 s; cached labels 2.190 s; sentiment 3,157.233 s; statistics/publication/final boundary 9.526 s |
| Sampled peak Node RSS | 134,881,280 bytes (128.63 MiB) |
| Sampled peak summed Ollama/llama working sets | 4,913,582,080 bytes (4.58 GiB); four sampler failures |
| Sampled cumulative Ollama/llama CPU difference | 11,428.609 process CPU seconds; not system CPU utilization |
| Separate authenticated export recovery | Passed in 21.142 seconds, zero additional model calls; JSON and CSV each retained all 1,000 respondents |

The bottleneck is actual CPU inference: prompt evaluation and token generation each consumed roughly half the model time. Model loading was negligible in this warm run. Remote cache transactions remain measurable (embedding cache stage alone took 30.570 seconds), but total observed worker DB query time was much smaller than model HTTP time. Final publication used the existing atomic verifier and normalized storage; no verification was removed. This measures the opt-in optimization; there is no completed pre-optimization full run from which to claim a measured speedup factor.

The first harness exited failed **after completed publication**, before its final protected status/export checks. Its original authenticated agent had been idle for over fifty minutes while application expiry is thirty minutes. The exact underlying HTTP failure text was not retained by the earlier generic error handler, so expiry is the code/timing-supported explanation rather than a captured redirect assertion. A new authenticated read-only verifier then checked status, actual JSON/CSV exports, all source IDs/raw cells, foreign-tenant denial and Viewer write denial. No inference/job was rerun, no result was overwritten, and normal session duration was not extended. The durable runner now authenticates again through the normal login form after long worker processing. Raw original failure evidence remains unchanged. The completed full analysis and recovered exports are established; an uninterrupted harness pass and a cold-cache/diverse-text performance target are **not** claimed.

Hardware observed through Node OS APIs: Windows x64, Intel Core i7-8650U, eight logical processors, 17,046,265,856 physical memory bytes. `ollama ps` showed CPU execution. CIM hardware queries were denied; OS APIs supplied the stated observations instead. Process working-set sampling includes `ollama*` and `llama*` every two seconds, not just the small Ollama parent. CPU seconds are sampled cumulative differences, not whole-system utilization or energy use. Short unsampled peaks and other process restarts can affect these estimates.

The separate planted truth was not model input. No reviewed theme alignment or semantic quality score is claimed for this performance fixture.

Stage timings are intervals between observed persisted worker checkpoints; the final interval includes publication/retrieval until the harness ends. Database timing covers observed worker connection queries, not all web/login/inspector traffic. Model response timings include load, prompt evaluation and token generation where Ollama returned them. The nominal analysis throughput above is explicitly separated from later export recovery; it is not an uninterrupted end-to-end export throughput.

## Software verification

[Verification evidence](mvp-acceptance-evidence/verification.json). Latest checks after the long-run harness correction: **17 focused tests passed; full suite 433 total, 432 passed, zero failed, one native-only skip; build passed 134 JavaScript modules and 20 EJS templates plus policy/function types.** The earlier broader policy/provenance/offline-replay focus also passed 72 tests. Native-only skip does not replace existing historical native evidence. `git diff --check` passed with the pre-existing `.gitignore` line-ending warning only. Final report/evidence changes will receive another diff check.

Intermediate runs are retained under ignored `tmp/`. Two initial Ollama worker regressions caught the metadata-before-provider problem; it was fixed without weakening their assertions. A subsequent clean-copy regression lacked the newly added provenance module; the fixture's source-copy list now includes it, with all offline/scoring/no-private-cache assertions retained. The latest full run passed. The first local focused run also exposed aggregate validation incorrectly using a twenty-response request schema for 1,000 outputs; aggregate coverage is now checked separately and each bounded chunk reuses the normal verifier.

Focused/full regression dotenv loading pointed to an explicitly empty local file and inherited `TEST_DATABASE_URL` was removed. No hosted native suite, migration, seed or 1,000-row benchmark ran as part of `npm test`.

## Reproduction commands and evidence

Commands already executed for live metadata and QA (credentials remain private). The first two evaluator invocations used the then-default v1 dataset, before its schema correction; the current default is the separately frozen v2 protocol. Original diagnostic ledgers preserve the historical configuration; current defaults must not be used to relabel those old attempts:

```powershell
neon branches get br-quiet-lab-bifm2056 --project-id wandering-sky-60616421 -o json |
  Out-File tmp/qa-branch-current.private.json -Encoding utf8
neon postgres computes list --branch br-quiet-lab-bifm2056 --project-id wandering-sky-60616421 -o json |
  Out-File tmp/qa-compute-current.private.json -Encoding utf8
node tmp/mvp-preflight.mjs
node scripts/score-saved-sentiment.js
node scripts/evaluate-heldout-sentiment.js --live-local --max-seconds=3600
node tmp/run-mvp.mjs --allow-write --positive --max-seconds=1800 --output=tmp/ollama-positive-current.json
node scripts/inspect-qa-acceptance.js --reuse-existing-test-credentials --report=tmp/ollama-positive-current.json
# The first frozen evaluation was repeated with diagnostic logging, before its
# schema correction; both attempts are retained and unscored.
node scripts/evaluate-heldout-sentiment.js --live-local --max-seconds=3600
node tmp/mvp-preflight.mjs
node tmp/run-mvp.mjs --allow-write --benchmark --max-seconds=7200 --output=tmp/ollama-1000-current.json
node scripts/inspect-qa-acceptance.js --reuse-existing-test-credentials --report=tmp/ollama-1000-current.json
node scripts/verify-completed-qa-export.js --reuse-existing-test-credentials --report=tmp/ollama-1000-current.json
node scripts/verify-qa-target.js --reuse-existing-test-credentials
node scripts/evaluate-heldout-sentiment.js --live-local --dataset=heldout-sentiment-v2 --max-seconds=3600
```

The executed temporary wrapper loads existing QA test credentials privately and selects exact reuse; it never provisions roles. Durable equivalents for a future approved, exclusive QA session are `node scripts/verify-qa-target.js --reuse-existing-test-credentials` followed by `node scripts/verify-ollama.js --allow-write --reuse-existing-test-credentials --exact-reuse --positive` or `--benchmark --max-seconds=7200`, with a fresh unique output filename. Run neither while other QA jobs are pending/running. Always let any active run finish before a repeat.

Latest software commands:

```powershell
$env:DOTENV_CONFIG_PATH = Join-Path $env:TEMP 'everwell-browser-qa-empty.env'
Remove-Item Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
node --test --test-isolation=none --test-concurrency=1 tests/acceptance-improvements.test.js tests/classification-split.test.js tests/ollama.test.js tests/ollama-database.test.js tests/frontend.test.js tests/published-evaluation.test.js
# Later focused repeat after the long-run login correction:
node --test --test-isolation=none --test-concurrency=1 tests/frontend-http.test.js tests/acceptance-improvements.test.js
npm test
npm run build
git diff --check
```

The empty dotenv file was explicitly created before use. Latest logs: `tmp/mvp-closeout-focused.log`, `tmp/mvp-closeout-full.log`, `tmp/mvp-closeout-build.log`. The earlier 72-test focused log remains `tmp/mvp-improvements-focused-final.log`. Actual full live ledgers/exports remain in ignored `tmp/ollama-positive-current.json`, `tmp/ollama-1000-current.json` and timestamped `tmp/heldout-sentiment-*.json`; sanitized closeout evidence lives beside this report.

## Acceptance boundary

| Criterion | Current status |
| --- | --- |
| Positive live recommendation generated, persisted and evidence-linked | Verified on the disclosed synthetic QA fixture |
| Low-sample suppression and immutable historical configuration | Verified by actual QA retrieval/postcheck |
| New-run model/configuration provenance | Implemented and observed on actual persisted QA analysis; cached origins and independent certification remain explicit limitations |
| Full 1,000-row analysis, accounting and measurement | Full source pipeline completed and verified; warm-cache measurements available; initial harness failure and later HTTP recovery kept distinct |
| Sentiment >=85% overall and >=80% in adequately sampled categories | Frozen clear-language classifier probe 30/30, overall point target passed on that probe; all categories n=10 insufficient; historical personalisation/domain-quality and annotation/sampling gates remain open |
| Six-screen browser/visual/keyboard/responsive/download QA | Blocked for every screen; no browser actions attempted in this task |
| Deployment/runtime/HTTPS and other earlier provider/platform gates | Open/deferred; no deployment authorized or attempted |

The supported browser still requires host restoration: explicit `iab` selection previously returned unavailable and its inventory was empty. See [browser closeout](browser-qa-closeout-report.md). HTTP and embedded passes do not change any browser row. Managed Neon Auth/Realtime, older-target containment and PostgreSQL-version decisions remain as recorded in [Neon next steps](neon-integration-next-steps.md); they were not silently closed by local Ollama QA.


## Final closeout and remaining work

Verified: positive synthetic live recommendation persistence/source links; unchanged low-sample suppression; full 1,000-row source accounting and publication with separately recovered exports; new-run provenance; frozen thirty-example classifier probe and software checks. The initial benchmark harness failed, and its original failed ledger is preserved alongside independent completed-analysis/export evidence. No uninterrupted harness or cold-cache performance pass is asserted.

Open: representative sentiment validation that includes personalisation requests and other difficult inputs, independently reviewed labels and an agreed adequate sample policy; full browser/visual/keyboard/responsive/download acceptance after host restoration; deployment/runtime/HTTPS and the older provider/platform decisions. The new probe's high score is not a measured improvement over the differently distributed historical corpus. No numeric threshold was changed.

All code changes and the complete non-lock candidate diff were inspected, including pre-existing user changes; new source/evidence was reviewed separately. The package/lock changes predate this continuation and were preserved. Final exact-value credential scan and diff check results are retained in verification evidence. No hosted setup or role changes, commit, push or deployment occurred. **Everwell MVP acceptance remains incomplete.**

## Permanent browser QA follow-up (20 December 2026)

The separate permanent Playwright phase executed real Chromium interactions for all six screens: 30 passed, zero failed, two intentional duplicate-write skips across desktop/narrow widths. Actual screenshots, source/role checks and JSON/CSV downloads are in [the browser report](playwright-browser-qa-report.md). This supersedes the earlier browser-host prerequisite for the new repository framework; sentiment/domain and deployment gates remain open.

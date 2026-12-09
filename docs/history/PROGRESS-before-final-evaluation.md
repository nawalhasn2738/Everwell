# Everwell progress - 9 December 2026

**Step C complete for evaluation; mandatory Step D mapping-review STOP.** C01 mapping is explicitly confirmed; C02 additive candidate-review procedure is explicitly approved. The authorized experiment cap is C01 plus C02/C03 only. Baseline headline sentiment remains 72.67%. Experimental inference is partial, reusing saved live predictions outside the changed cohort.

| Step | Status | Evidence / remaining work |
| --- | --- | --- |
| A - classification | done | Adaptive retries and subdivision implemented; all 300 source rows completed. 3 recovered split nodes across 2 original batches; no singleton exhaustion. |
| B - alignment/scoring | done | User-confirmed mapping saved with reviewed=true; --score completed. Theme precision 100% throughout; support recall 88.46%, other recalls 100%; sentiment 72.67%; quote/numerical verification 100%. |
| C - discovery experiments | complete for evaluation | C01 stopped too slow after 10/52 (850.4 seconds at that checkpoint), no quality score; cache resumable. C02 candidate-scoped v2 recovered all six omissions: all theme precision/recall 100%, overall sentiment unchanged 72.67%; retained for evaluation only. C03 completed: 73.00% overall, +1 corrected respondent (r-146), no new errors; 81/97 personalisation still wrong. Both retained for evaluation only; production defaults unchanged. Maximum three trials total. Non-improving results will be excluded from subsequent trials; production defaults unchanged. |
| D - comparison/reproducibility | awaiting new alignment STOP | Twelve batches / 300 rows produced 24 source-grounded proposals; validated merge produced seven groups. All mappings null, reviewed=false. No alternative classification/scoring. Independent full N=3 is pending mapping, not replaced by cached replay. |
| E - public data/injection | waiting for dataset | Amazon-only TSV importer/tests complete; expected examples/public/amazon_cells_labelled.txt absent. Stable generated IDs, original labels separate, synthetic questionnaire, no demographics. No public inference or sentiment/verification score. Software-only no-age render check found segment view remains visible. |
| F - performance/RESULTS | partial | Durable template/trust/personalisation caveats added to report generator. N=3 cached 300/1000 backend timings and narrowly scoped 5000 linear estimate recorded; fresh full-pipeline timings remain unmeasured. |

## Current live execution (not a fresh performance benchmark)

- Provider Ollama 0.40.21; model qwen2.5:7b-instruct; embeddings nomic-embed-text, 768 dimensions.
- Prompt everwell-analysis-v3-classification; labels everwell-analysis-v2-labels; policy id-complete-v2-split; config classification-config-v2-split.
- Batch 5, temperature 0, seed 42, context 8192, output cap 4096, request timeout 240000 ms, checkpoint budget 14400 seconds. Clustering sentence-centroid-cosine-v1, cosine 0.78, minimum support 2, maximum themes 20. No parameters/thresholds changed during the run.
- Started 2026-12-08T15:06:53.600Z; resumed execution 7040.160 seconds (117.34 minutes). Tests ran concurrently during part of execution; this is not isolated/fresh pipeline timing.
- HTTP 52 total: 49 chat, 0 embeddings, 3 metadata; 0 transport failures. Existing embeddings and labels reused.
- 113 legacy model records revalidated read-only under id-complete-v1, never relabelled; 180 new accepted model records under v2; 7 existing short-response policy rows. Source sample size 300. No invented unclassified/failure path.
- 9 rejected model attempts retained in status/private trace; no rejected claims cached as accepted. Quote and candidate guard rejections recovered by splitting.
- 7 discovered clusters; 6 retained, one instruction-content cluster discarded. t4 and t5 share a support label; t4 assigned/candidate = 38/43, t5 = 9/10. These are candidate/assignment observations, not truth precision/recall or distinct category false negatives.
- Models/digests/hardware/request counts, verification checks and split lifecycle: [run status](../evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T150653600Z-status.json). CPU Intel(R) Core(TM) i7-8650U CPU @ 1.90GHz, 8 logical processors, 15.88 GiB RAM; loaded-model VRAM 0 bytes.

## Alignment gate

[Full review with original samples](../evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T150653600Z-alignment-review.md) and [unreviewed template](../evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T150653600Z-alignment.template.json). The separate reviewed alignment file and metrics file were created only after the explicit user confirmation. t7 has only three distinct source respondents; do not invent two extra samples. t6 is excluded/not scored. The baseline mappings are confirmed and reviewed=true; experimental mappings remain pending.

Scored baseline metrics and full FP/FN/error IDs are in RESULTS.md and the model-specific metrics/error-analysis JSON. Completed-output source/numerical verification passed; this does not prove semantic correctness or erase rejected attempts. User confirmation was received and --score was run. Do not rerun --live casually before scoring: a new run has its own analysis hash and review gate.

## Regression and safeguards

Latest complete regression suite: **390 passed / 0 failed / 0 skipped**, 46.520 seconds. Log tmp/continuation-delivery-regression.txt. Earlier suite totals below are historical checkpoints.

Coverage validator matches the committed implementation exactly (normalizing CRLF only). Quote ownership/source guards, truth labels, thresholds, RLS and queue code were not changed. Initial transient HTTP 503 orchestration regression was fixed; ordinary transient failures keep existing queue retry behavior. New split/recovery tests cover retries, recursive/singleton paths, combined coverage, fabricated cross-respondent quotes, corrupt caches, version isolation, read-only replay and atomic failure/publication. Timeout and singleton-exhaustion paths are software-tested; this live run exercised semantic guard recovery, not those failure paths.

Old OpenAI blocked status SHA-256 remains 1DCFDA1878111CD37F381E52BE99BBF1FF1A22FA8929047E1A83C2F35EAD2F37. OpenAI live evaluation remains unverified. Docker boot, visual browser QA, native PostgreSQL concurrency, public data and the live adversarial probe remain unverified/unrun.

## Commands

~~~powershell
# Reproduce/resume a NEW live run without --fresh (may take hours on cold cache):
$env:LLM_PROVIDER='ollama'
$env:CLASSIFICATION_BATCH_SIZE='5'
$env:OLLAMA_TIMEOUT_MS='240000'
npm run evaluate -- --live --max-seconds=14400
# Review current saved artifacts without rerunning the analysis:
Get-Content evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T150653600Z-alignment-review.md
node scripts/summarize-classification-experiments.js
node scripts/generate-results.js
node --test --test-concurrency=1 tests/*.test.js
# Only AFTER explicit mapping confirmation and reviewed alignment creation:
npm run evaluate -- --score
# Independent prepared tools (not executed live here):
node scripts/evaluate-live-injection.js
node scripts/import-public-reviews.js --input=examples/public/reviews.csv --output=examples/public-import.csv --text=content --limit=1000
~~~

[Diagnostic experiment history](CLASSIFICATION_EXPERIMENTS.md), [local evaluation protocol](LOCAL_EVALUATION.md), [public dataset options/mapping](PUBLIC_DATA.md), [scripted results and r-117 example](RESULTS.md). Private raw outputs remain ignored under evaluation/diagnostics/. No migrations or dependencies added in this request.

## Files changed in this approved continuation

- Core: src/analysis/classification.js, src/analysis/config.js, src/analysis/engine.js.
- Evaluation: scripts/lib/classification-resume.js, scripts/lib/live-local-evaluation.js, scripts/lib/results-report.js, scripts/generate-results.js, scripts/summarize-classification-experiments.js.
- Independent Step E tools: scripts/lib/public-review-import.js, scripts/import-public-reviews.js, scripts/lib/adversarial-probe.js, scripts/evaluate-live-injection.js.
- Tests: tests/classification-split.test.js, tests/local-evaluation.test.js, tests/results-report.test.js, tests/public-review-import.test.js, tests/adversarial-probe.test.js.
- Documentation: README.md; docs/PROGRESS.md, docs/DECISIONS.md, docs/LOCAL_EVALUATION.md, docs/CLASSIFICATION_EXPERIMENTS.md, docs/PUBLIC_DATA.md, docs/RESULTS.md.
- Saved evidence: evaluation/quote-guard-r117-example.json, evaluation/diagnostic-summary-ollama-qwen2.5_7b-instruct-classification.json, the provider/model-specific latest manifest and this run's status/analysis/alignment.template/alignment-review artifacts. Metrics and reviewed-alignment files are absent by design.

Earlier uncommitted work is preserved. No migrations/dependencies, frontend redesign, queue/RLS changes, commits or pushes were made in this continuation.

## Confirmed baseline score and Step C handoff

Step B reporting regression: **349 passed, 0 failed, 0 skipped**, 41.492 seconds (tmp/step-b-scored-regression.txt), before any algorithm edit. All theme categories exceed 80% precision/recall; only overall sentiment accuracy is below 80%. All six theme false negatives are Support: t4 r-036/r-071/r-106/r-246/r-281 and t5 r-291. Each secondary support clause was already present in another primary-theme evidence string, so this is classification omission, not an embedding discovery miss. All 82 sentiment errors have a personalisation assignment: expected negative -> positive 25, -> neutral 57. Only r-146 among these errors has a discovered support candidate; the remaining requests show annotation/polarity ambiguity. Truth labels remain unchanged.

## C01 experimental review checkpoint

Algorithm sentence-centroid-cosine-v2-label-merge; intended classification contract everwell-analysis-v4-label-merge; actual reused label prompt everwell-analysis-v2-labels; config classification-config-v3-label-merge. Qwen2.5:7b-instruct / nomic-embed-text 768d; batch 5, temperature 0, seed 42, context 8192, output 4096, timeout 240000 ms unchanged. Trusted classification wording is unchanged; the merged-candidate representation is versioned. This preview makes zero new model calls.

The rule merges only retained clusters with exactly identical label AND description, preserves source units/canonical IDs, keeps excluded clusters separate, and changes no similarity/minimum-support/playbook/sample thresholds. Existing label coverage is revalidated after merging; respondent coverage and quote guards are unchanged. Main analysisConfig still selects v1/v3; the new algorithm is opt-in only. It may reduce duplicate-ID ambiguity; the six baseline omissions are not proven to be caused solely by that ambiguity. Sentiment truth is not forced to negative to improve scores.

New candidates: t1=117, t2=97, t3=73, t4=52 (from t4+t5), t6=5 excluded, t7=3. Assigned counts are null/unmeasured. All new mappings are null, reviewed=false. Do not run new live classification or scoring until the user confirms/corrects this changed preview. After evaluation, retain only an improved micro F1 with no category precision/recall or sentiment regression; otherwise revert the active experiment. One trial is allocated; no benefit or promotion is claimed.

Preview: evaluation/experiments/C01-identical-label-merge/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-preview.json and corresponding -review.md. Ledger: docs/DISCOVERY_EXPERIMENTS.md and evaluation/discovery-experiments.json. The baseline latest manifest, confirmed alignment and score are preserved.

Reproduction commands (no new model calls):

~~~powershell
node scripts/analyse-scored-errors.js
node scripts/prepare-merge-experiment.js
node scripts/summarize-discovery-experiments.js
node scripts/generate-results.js
node --test --test-concurrency=1 tests/*.test.js
~~~

Files added/updated this continuation: scripts/lib/scored-errors.js, scripts/analyse-scored-errors.js, scripts/lib/results-report.js, scripts/generate-results.js; src/analysis/theme-merging.js, src/analysis/engine.js, scripts/lib/live-local-evaluation.js; scripts/lib/merge-preview.js, scripts/prepare-merge-experiment.js, scripts/lib/experiment-report.js, scripts/summarize-discovery-experiments.js; tests/scored-errors.test.js, tests/results-report.test.js, tests/theme-merging.test.js, tests/merge-preview.test.js, tests/experiment-report.test.js; README and updated/generated progress, decisions, local evaluation, results and discovery-experiment documentation; actual confirmed baseline score/error JSON and review-only C01 artifacts. No migrations/dependencies, truth/threshold/RLS/queue/validator edits, commits or pushes.

## Git publication authorization

The user requested committing and pushing the current project changes to GitHub. This supersedes the earlier no-commit/no-push restriction for publication only. It does not confirm C01 mappings, authorize experimental scoring, or promote the merge algorithm. Credentials, ignored private diagnostics, uploads and temporary caches remain excluded.

## README and cross-commit integration review

Reviewed 54e38d5 -> 3f5c81c and fetched origin/main; no intervening remote commits or merge conflicts. Corrected stale README claims that the already-reviewed local baseline was unscored/credit-blocked; separated optional OpenAI instructions and host-vs-container Ollama startup. Clarified cache-dependent diagnostics versus reproducible committed-artifact scoring, migration 007 and current defaults.

Confirmed code issue: live evaluation serialized its analysis request counters before the final /api/ps metadata request. Moved output serialization after that request so future analysis/status counts agree; regression assertion checks the persisted JSON. Existing historical artifacts remain as generated, with final status authoritative for whole-run counters; result predictions, timing records and reviewed hashes were not rewritten.

Added an isolated published-checkout test using tracked artifacts and committed CSV bytes, no .env/private cache, blank credentials and an unreachable model endpoint. It independently re-scores/reports the published baseline without model calls, with full category/error-ID checks. Latest suite: **361 passed, 0 failed, 0 skipped**, 46.341 seconds (tmp/readme-integration-final.txt). CRLF-aware diff check passes. No thresholds, guard implementations, truth, RLS, queue, model parameters or C01 mappings changed. Docker boot/native concurrency/browser checks remain unverified; C01 stays paused/unpromoted. User requested pushing this update.

## Environment retry and confirmed scoring - 9 December 2026

Retried the real local environment from the start: configured localhost:11434 responded with Ollama 0.40.21 and both installed model digests; nomic-embed-text produced one valid 768-dimensional embedding; qwen2.5:7b-instruct returned {"status":"ready"} through the real provider/schema path. No fixture fallback. This readiness check is new live inference; the 300-row quality results below are a fresh score of the saved 8 December live analysis, not a fresh 300-row inference run.

Verified the existing reviewed alignment exactly matches the user's explicit confirmation: t1 ui_clutter, t2 personalisation, t3 pricing, t4/t5 support_delay, t7 trust; t6 excluded. Ran npm run evaluate -- --score with LLM_PROVIDER=ollama successfully, then regenerated respondent-level error analysis and docs/RESULTS.md. All category precisions are 100%; recalls are 100% except support_delay 88.46%. Sentiment accuracy 218/300 (72.67%); accepted-output quote verification 365/365 and numerical match 256/256. No category is below 80%. Support losses: t4 r-036/r-071/r-106/r-246/r-281 (43 candidates -> 38 assignments), t5 r-291 (10 -> 9). All six support clauses survive in other-theme evidence. All 82 sentiment errors have personalisation assignments; request wording and planted negative sentiment disagree. These are evidence-based hypotheses, not changes to truth or algorithm.

Rebuilt the existing C01 preview and experiment table (one of at most five slots; zero experimental live measurements). Algorithm sentence-centroid-cosine-v2-label-merge, classification contract everwell-analysis-v4-label-merge and config classification-config-v3-label-merge remain opt-in. C01 merges t4+t5 into t4 with 52 unique candidates, changing alignment identity. STOPPED before new classification/scoring: all experimental mappings remain null and reviewed=false. User must review the new clusters; baseline mappings are not automatically reused. Baseline default and all guards/thresholds/truth/RLS/queue logic remain unchanged; no new algorithm code was edited this turn. Non-improving experiments must not be promoted.

Old OpenAI blocked status still hashes to 1DCFDA1878111CD37F381E52BE99BBF1FF1A22FA8929047E1A83C2F35EAD2F37. Refreshed artifacts: baseline metrics/status/error-analysis, C01 preview, and generated RESULTS/experiment table. Existing unrelated working-tree edits are preserved.

Validation for this retry: node --test --test-concurrency=1 tests/*.test.js completed with **361 passed, 0 failed, 0 skipped**, 45.189 seconds (tmp/step2-retry-regression.txt). Initial sandbox worker launch failed with spawn EPERM; rerunning with subprocess access passed. No new production behavior was added, so existing scoring/error-analysis/merge-preview tests were used. git diff --check passed.

## Current continuation protocol - 9 December 2026

C01 confirmation is saved separately against its cluster fingerprint. Its partial live attempt timed out twice, completed 10 of 52 affected respondents, and was stopped as too slow (projected 70?90 minutes). No subset quality score or claim of merge benefit is made. The user was offered continuing all 52 versus proceeding from the baseline; the safe default was to preserve the baseline and verified cache. Counts on the controlled-stop status are checkpoint counts and may exclude an in-flight request.

C02 was explicitly approved after inspecting all six multi-topic respondents. It selects every discovered-but-unassigned retained candidate, not a truth-selected list. Existing source/candidate/ID guards validate each additional membership; the existing statistics code recomputes counts over all 300 rows. Primary sentiment, existing memberships and evidence stay fixed. C03 uses a versioned few-shot request only for the 97 feature-request candidates, updating overall sentiment/mixed only while preserving existing relevance, memberships, evidence and theme sentiment. Strict target improvement and no per-category precision/recall or sentiment regression are required to retain a trial for further evaluation. Trials remain isolated from production defaults.

RESULTS.md now durably reports repeated synthetic templates, trust N=3, the baseline 82/97 personalisation sentiment errors, and the 72.67% overall headline. Secondary excluding-personalisation accuracy is explicitly labelled 203/203 (100%). Overlapping support sentiment is 51/52 (98.08%), because r-146 also belongs to personalisation; it is inaccurate to claim every other category is 100%. The original truth labels are unchanged.

D/F cached repeatability/scale diagnostic: three repeats each of 300 and explicitly expanded 1000 rows, plus three saved-output re-scores; identical fingerprints with zero model calls. Mean cached unit-construction/clustering times 0.0830 and 0.2850 seconds. The 5000-row linear estimate (1.4249 seconds) covers only these cached backend stages. It excludes embeddings, labeling, classification, HTTP, queue and database, and cannot be reported as end-to-end performance. Independent N=3 live generation and fresh full-pipeline timing remain unmeasured. Comparison approach details from the original checklist were requested; provisional comparison is saved baseline versus the authorized trials.

E preparation: official UCI Sentiment Labelled Sentences archive downloaded from archive.ics.uci.edu; CC BY 4.0, Kotzias (2015), DOI:10.24432/C57604. All 3000 original labelled rows are retained separately; model CSV contains only IDs/text. Domains are interleaved, preserving within-domain order. Import explicitly caps at 1000/3000 and records truncation; this conversion is not public evaluation. Public sentiment classifier and existing 12-case matched adversarial probe are separate from full-pipeline/theme evaluation. They do not establish whole-pipeline real-language performance or security.

## User-specified D/E scope and current live C02 evidence

D compares the existing production embedding/clustering discovery against 25-response LLM topic proposals plus a merge pass, using the unchanged v3 base classifier afterward for both approaches. C-trial comparisons remain in DISCOVERY_EXPERIMENTS.md. Alternative proposals/merge have additional source/ID/text validation using the original quote and theme-text guards; no guard is weakened. No truth labels enter extraction. Changed groups/IDs require explicit mapping review before any alternative classification/scoring or independent N=3 full runs. Extraction/merge-only timing is not full-pipeline timing. Expected first alternative discovery phase: 25?60 minutes on this CPU, announced before running.

C01 stop is now explicitly user-confirmed. C02 v1 was rejected by the original noncandidate guard; actual rejected ID was not retained, so UI/pricing attribution would be inference, not observed fact. The payload correction exposes only descriptors allowed by that second-pass batch, configuration classification-config-c02-v2-candidate-scope; prior rejected status is preserved. The successful v2 attempt made two model requests plus two metadata calls in 162.759 seconds; all six additions passed original validation. Result: TP342/FP0/FN0 across categories, support recall 52/52, overall sentiment still 218/300, quote/number pass rates 100%. This is a six-respondent partial re-inference plus 294 saved live classifications, not a fresh 300-row run. Existing memberships/evidence and overall sentiment are preserved. Production defaults remain unchanged.

E is Amazon-only, exactly 1000 original TSV rows. The earlier three-domain files were moved under ignored tmp/uci-sentiment/superseded, and no such public model run occurred. The requested source file is absent; the importer wrote waiting for dataset with null metrics. Tests cover exact row count/format/UTF-8, binary-label preservation, generated IDs, raw text, no invented demographics, and missing-source behavior. A separate SOFTWARE-FIXTURE-RENDER-NOT-LIVE-PUBLIC-DATA check rendered the existing EJS view with two all-Unknown rows: zero nonempty known-age segments, but segment table still rendered. Backend does not invent ages; UI does not meet segment-unavailable requirement. No UI/statistics/guard change was made.

## C03 measured result

C03 completed 97 new overall-sentiment judgments, reusing the other 203 live classifications and all original memberships/quotes/theme sentiment. Full 300-row score: 219/300 (73.00%), one more correct than baseline. Fixed ID: r-146; newly incorrect IDs: none; 46 overall labels changed (most changes remain wrong). The corrected respondent is multi-topic with support-delay sarcasm; 81 of 97 personalisation respondents remain wrong. No further C trials are permitted. This meets the literal strict-accuracy/no-other-category-regression criterion only marginally, so it is retained for evaluation, not promoted or described as a solved sentiment issue.

Duration 1047.267 seconds (17.45 minutes). 22 HTTP requests: 20 chat, two metadata, all successful. All five theme precision/recall values remain 100% after C02; quote and number checks pass 100%, with quote evidence unchanged by C03. Original headline 72.67% and 82/97 baseline limitation remain labelled baseline; C03 is a separate experimental row. Baseline source truth is unchanged. C03 differences and complete error IDs are in its model-specific JSON artifacts.

Final pre-comparison regression: **383 passed, 0 failed, 0 skipped**, 51.645 seconds. Source/model/classification identity checks passed and the first 300-row alternative-discovery extraction phase started at 2026-12-09T10:06:39.713Z (15:06:39 Asia/Karachi). This phase covers twelve 25-response batches plus a merge, then stops for new alignment. It does not classify or score alternative themes. Model and source identity are checked against the saved baseline; each run uses separate timestamped files, with validated proposal cache reuse and an explicit --fresh option for later independent generation runs.

## Step D extraction and merge execution history

All twelve 25-row batches produced 24 validated source-grounded proposals from the unchanged 300-row source. Initial batch 10 exhausted three identical source-proof failures; a versioned source-ownership-feedback-v1 request policy resumed the nine exact validated first-request cache entries, keeping accepted request identities unchanged and storing feedback requests under distinct keys. The captured resumed rejection quoted r-247 as `ok` plus an explanatory bracketed annotation not found in any source; actual r-247 text is only `ok`. Feedback corrected the model output; no backend quote repair, padding or respondent substitution occurred. Original source/label guards stayed unchanged.

The original nested merge format failed after a timeout and two coverage rejections: both complete JSON replies omitted b6-p1 and b6-p2, returning 22/24 IDs. No partial merge was accepted. Version proposal-checklist-v2 uses exactly 24 assignment rows and explicit required IDs, followed by the same complete-coverage acceptance check. All twelve extraction batches replay from exact validated request cache; no extraction re-inference is performed for merge-only corrections. Each attempt has separate timestamped status, and resumed status reports cumulative HTTP counts, total execution time and wall clock from the first attempt, including rejected attempts and repair intervals. Old failed-run files are preserved. No D classification or score has run.

## Current mandatory D review STOP

Validated merge completed with proposal-assignment-map-v3 on its second request. Earlier nested and array formats remain recorded as failures (source ownership, incomplete ID coverage, empty group, timeouts). New request schemas changed representation only; original source/label/coverage checks and classification policy were unchanged. All 24 proposal IDs are covered exactly once; no backend missing-ID fill or partial merge acceptance occurred. No further model calls were made after awaiting-new-alignment.

Elapsed wall clock since the first attempt: 3812.590 seconds (63.54 minutes), including repair intervals. Execution segments: 3375.332 seconds (56.26 minutes). Cumulative HTTP 32: 24 chat and eight metadata; 28 HTTP successes and four transport/timeouts. Seven additional structured replies were rejected by source/merge checks despite HTTP success. Counts include prior failed runs via resumedFrom links. These are extraction/merge-only timings, not full-pipeline timing or an independent fresh N=3 benchmark.

[Full quoted review](../evaluation/comparison-batched-llm/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261209T110342346Z-review.md) and [unset alignment template](../evaluation/comparison-batched-llm/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261209T110342346Z-alignment.template.json).

| ID | Raw model label | Distinct proposal-evidence respondents | Assigned size | Mapping |
| --- | --- | --- | --- | --- |
| d1 | UI Clutter | 4 | unavailable | unset |
| d2 | Slow Support | 4 | unavailable | unset |
| d3 | UI and Checkout Issues | 6 | unavailable | unset |
| d4 | Support Response Time | 12 | unavailable | unset |
| d5 | Tailored Recommendations | 8 | unavailable | unset |
| d6 | Slow Response Time | 8 | unavailable | unset |
| d7 | Subscription Cost | 6 | unavailable | unset |

Evidence support is not population prevalence or final membership. d1/d2 have only four distinct proposal-evidence respondents; no fifth sample was fabricated. Duplicate UI and support groups remain. No policies/human-support proposal or r-296/r-297/r-298 evidence was returned: batch 12 proposed only Subscription Cost and Support Response Time. A possible explanation is minority-topic omission in the final 25-row batch, not proven internal model causation. d4 contains r-087 as UI-only evidence, a semantic mismatch despite exact source provenance. Do not infer FP/FN or sentiment accuracy for D before user mapping and full classification.

Step E remains waiting for examples/public/amazon_cells_labelled.txt; no public live metrics, theme precision/recall, age inference or live injection result is claimed. F has only explicitly scoped cached backend diagnostics so far. Independent N=3 and fresh full-pipeline timings remain pending the mandated D alignment gate.

Final delivery regression: 390 passed, 0 failed, 0 skipped (46.520 seconds); no migrations/dependencies, truth, thresholds, original source guards, RLS or queue changes. Production defaults remain unchanged. C02/C03 results are isolated evaluation artifacts. New/updated work comprises targeted experiment runner/helpers, batched-discovery runner with validated feedback/checklist contracts, Amazon TSV importer, cached-replay and reporting helpers, focused tests, model-specific evidence and PROGRESS/RESULTS/PUBLIC_DATA/experiment documentation. Existing unrelated working-tree edits are preserved.

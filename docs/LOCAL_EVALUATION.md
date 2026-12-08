# Step 2 — live local evaluation

**Current checkpoint:** the baseline has user-confirmed alignment and was scored: all theme precision 100%, support recall 88.46%, other recall 100%, sentiment 72.67%. All 360 tests pass. Step C C01 changes the cluster set and is paused for new mapping. It is a deterministic cached-input preview with no new classification/quality score; the baseline remains default. Historical attempt narratives below remain preserved.


## Latest checklist Step A — blocked at exact source quotes

The subsequent user checklist authorized configuration/prompt changes while retaining the original `validateClassifications` function and source guards. New prompt `everwell-analysis-v3-classification` (label prompt remains `everwell-analysis-v2-labels`) requests one output per ID, prohibits deduplication, constrains the request schema to submitted IDs/exact cardinality and sends bounded missing/extra/duplicate feedback as untrusted data. The validator and original schema are unchanged. Local defaults: batch 5, timeout 240000 ms; OpenAI defaults remain batch 10/60000 ms. No discovery/playbook thresholds, truth, RLS or queue changes.

Raw baseline diagnostic showed only r-002 and r-008 returned for ten submitted IDs. Both revised batch-5 and batch-3 diagnostics passed original coverage/evidence checks. Their exact model/prompt/parameters and durations are in the [generated diagnostic table](CLASSIFICATION_EXPERIMENTS.md), explicitly **not benchmark quality**.

A full fresh attempt reached 15 cached records before its checkpoint budget. The user explicitly chose a longer validated-cache resume (14400s execution ceiling). That resume reached **115 processed source rows: 113 model-validated, two assigned by the existing short-text policy**. The next batch, r-116–r-120, returned complete IDs but failed exact-source-quote verification on three semantic attempts. Rejected output was never cached as accepted output. The run stopped terminally; no extra unbounded retries and no bypass/quote replacement occurred.

Resume duration **3703.4144415 seconds**, 25 HTTP successes and zero transport failures (two metadata requests, 23 chat calls). Combined recorded execution duration with the initial budgeted attempt: **4365.4836602 seconds**, excluding diagnostic time/idle gap. These failed executions are not completed 300-row performance or quality benchmarks. Models, hashes, hardware, complete parameters, failure attempts and counts are in [Step A execution JSON](../evaluation/step-a-execution-ollama-qwen2.5_7b-instruct.json). Exact later rejected quote text was not retained in the full-run status, so paraphrase versus cross-field/original-cell mismatch is not diagnosed yet.

Full regression: **306 passed, 0 failed, 0 skipped** (18 new tests beyond the 288 baseline). Existing source/coverage/injection/fabricated-evidence tests pass; normalized `validateClassifications` function text also matches the original Git version exactly. Model: qwen2.5:7b-instruct; embeddings: nomic-embed-text, 768; temperature 0, seed 42, context 8192, output cap 4096, batch 5, timeout 240000 ms, algorithm sentence-centroid-cosine-v1, cosine 0.78, minimum support 2, maximum themes 20. Ollama 0.40.21; Windows x64, Intel i7-8650U, 8 logical CPUs, approximately 16 GiB RAM. Actual model digests/quantization are in the JSON, not inferred.

Step A explicitly requires STOP after reasonable failed attempts. That boundary is reached. B and C are blocked; D/E/F are not started under that specific stop, including independent importer/reporting work. No alignment was filled or marked reviewed. Scores, FP/FN lists and quote/number pass rates remain unavailable. No Step C experiments, comparison/reproducibility, public importer/live injection run, 1000-row run or RESULTS.md generator is claimed complete. See [PROGRESS.md](PROGRESS.md) for the full status and decision options.

Step A files added: `src/analysis/classification.js`; `scripts/diagnose-classification.js`; `scripts/lib/classification-diagnostic.js`; `scripts/summarize-classification-experiments.js`; `tests/classification-policy.test.js`; `tests/classification-diagnostic.test.js`; `docs/PROGRESS.md`; generated `docs/CLASSIFICATION_EXPERIMENTS.md`; diagnostic summary/execution JSON and two model-specific execution status files in `evaluation/`. Raw diagnostic files are private/ignored.

Step A files modified: `src/analysis/config.js`, `src/analysis/engine.js`, `src/services/results.js`; `scripts/evaluate.js`, `scripts/lib/live-local-evaluation.js`, `scripts/lib/label-diagnostic.js`; `.env.example`, `compose.yaml`; prompt-version expectations in `tests/analysis-http.test.js`, `tests/ollama.test.js`, `tests/ollama-database.test.js`, `tests/local-evaluation.test.js`, `tests/label-policy.test.js`; README, DECISIONS and this report. `tests/local-evaluation.test.js` also covers the explicit execution budget. Prior uncommitted Step 1–2 work is retained, not represented as newly authored here.

Changed/new this checklist session: `src/analysis/classification.js`, classification/configuration routing in `src/analysis/engine.js` and `config.js`, allowed export metadata, local defaults in `.env.example`/Compose, private classification diagnostic and summary scripts/helpers, explicit evaluation budget option, new classification tests plus prompt-version expectation updates, progress/experiment documentation and execution artifacts. No new dependencies/migrations. No commits/pushes. Raw diagnostics stay ignored by Git/Docker; the existing OpenAI blocked status remains untouched.

Reproduce software checks with `node --test --test-concurrency=1 tests/*.test.js`. Diagnose the first uncached batch with `node scripts/diagnose-classification.js --batch=5` (or `--batch=3`); this is diagnostic only. Run `node scripts/summarize-classification-experiments.js` to regenerate its table. To reproduce a cache-resumed live attempt, set `LLM_PROVIDER=ollama`, `CLASSIFICATION_BATCH_SIZE=5`, `OLLAMA_TIMEOUT_MS=240000` and run `npm run evaluate -- --live --max-seconds=14400`. **Do not use --fresh if you intend to retain/reuse validated progress.** No scored result is produced until a complete verified run and human-reviewed alignment exist.

Only Step 2: provider-aware evaluation CLI, isolated artifacts, verified results and a mandatory human alignment gate. No changes to discovery, prompts, thresholds, synthetic truth, RLS, queue or verification implementation. No paid API calls. Step 1 changes remain in the working tree separately.

## Reproduce

Ollama must already be running locally with both models installed. These PowerShell commands select the provider explicitly without relying on the Ollama CLI:

```powershell
$env:LLM_PROVIDER = 'ollama'
$env:OLLAMA_BASE_URL = 'http://localhost:11434'
$env:OLLAMA_LLM_MODEL = 'qwen2.5:7b-instruct'
$env:OLLAMA_EMBEDDING_MODEL = 'nomic-embed-text'
$env:EMBEDDING_DIMENSIONS = '768'
npm run evaluate -- --live --fresh
```

Omit `--fresh` to reuse **validated local-only** cache entries from the same source/configuration. This does not substitute fixtures. A fresh run bypasses prior cache values and still caches validated calls within that run for bounded retries. At most three identical-parameter attempts are made for retryable failures, with already-verified stages reused. No prompt repair, threshold tuning or rejection suppression occurs.

The evaluator requires all **300** validated synthetic respondents; it never samples/truncates the dataset. Existing engine source-unit caps are unchanged and remain in diagnostics. A ten-minute budget is checked at stage/batch checkpoints; an in-flight request can finish or hit its existing 120-second timeout before the next checkpoint. Budget exhaustion writes failed status without partial analysis. A smaller benchmark must be explicitly agreed and separately identified; no such run is performed automatically.

## Artifacts and identity

Every new filename begins with `live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d`; each run also includes a UTC timestamp. A model-specific `-latest.json` points to that run. The status contains exact provider/models, complete configuration, source hash, model digests/quantization metadata, Ollama version, UTC start/date, host CPU/RAM/platform/Node information, elapsed seconds, HTTP request counts by endpoint, rejected attempts, stage and completion/review state. GPU hardware is not guessed; completed runs additionally try Ollama's loaded-model memory endpoint.

Successful verified runs create:

- `-analysis.json`: actual full model result, source/model/configuration identity, diagnostics and verification counts/rates.
- `-alignment.template.json`: exact-analysis/source hashes, every retained theme mapped to **null**, `reviewed:false`, and candidate-cluster review data. No ground-truth labels enter generation.
- `-alignment-review.md`: every discovered candidate cluster's validated label, distinct candidate size, final assigned size, retained/discarded/suppressed status and up to five distinct exact-source verbatims. Fewer than five are stated rather than fabricated. Low-support clusters discarded before the labelling stage remain counted in engine diagnostics; they have no model label to invent.
- `-status.json`: terminal state and all request/rejection accounting.

Failure writes **only local status/manifest**, not an unverified analysis, alignment or metrics. `files` in status lists intended artifact names; failed runs do not create those planned result files. The prior `evaluation/phase3-live-status.json` OpenAI credit-blocked record is never overwritten by the local path.

HTTP success counters mean successful HTTP status codes; a successful HTTP reply may still be rejected by schema/evidence checks. Rejected generation attempts are reported separately. Quote/number pass rates for accepted output do not hide rejected attempts or measure semantic model accuracy.

## Human review and scoring

After a successful run, present each cluster's label, size and five samples alongside these categories: `ui_clutter`, `personalisation`, `pricing`, `trust`, `support_delay`. The user must confirm/correct each retained-theme mapping (or choose null for unmatched). Do not populate mappings or mark reviewed before that confirmation.

Only after confirmation, copy the run's `-alignment.template.json` to the matching `-alignment.json`, write the confirmed mappings and set `reviewed:true`. Then:

```powershell
$env:LLM_PROVIDER = 'ollama'
npm run evaluate -- --score
```

Scoring validates the exact result/source hashes and complete alignment, reruns the existing source/numerical verifier, then reads planted truth. It saves the model/run-specific `-metrics.json` with per-category precision/recall, TP/FP/FN, **complete uncapped** FP/FN respondent IDs, overall sentiment accuracy and all sentiment-error IDs, quote-verification and numerical-match rates/check counts. Missing/unreviewed alignment blocks scoring. No model call occurs during scoring.

The explicit `--deterministic` CLI remains an offline fixture benchmark and retains its original OpenAI-labelled target configuration and 1536-dimensional fixture vectors even when normal runtime selects Ollama. Its output is expressly NOT live AI quality. Existing evaluator scoring logic is reused; full error IDs are added in the local reporting layer without changing old reports or algorithms.

## Observed preflight, 8 December 2026

Actual HTTP calls (no mocks): Ollama **0.40.21** reachable; one `nomic-embed-text` vector had **768** dimensions; `qwen2.5:7b-instruct` returned `{"status":"ready"}` under a strict readiness schema. Host detected: Intel Core i7-8650U, 8 logical CPUs, approximately 16 GiB RAM, Windows x64, Node 24.14.0. Preflight does not establish 300-row semantic quality or injection resistance.

Live parameters remain `everwell-analysis-v1`, `sentence-centroid-cosine-v1`, temperature 0, seed 42, context 8192, output cap 4096, request timeout 120000 ms, embedding batch 32, classification batch 10, cosine threshold 0.78, minimum cluster support 2 and maximum themes 20. Complete settings and actual model digests are in each run's status JSON. No settings are changed to improve a score.

## Actual 300-row attempt — failed, not scored

### Approved v2 rerun — labels passed, classification blocked

After user approval of Proposal A, `everwell-analysis-v2-labels` passed the same twenty-row diagnostic on its **first real label request**, in **110.6528166 seconds**. That diagnostic intentionally stopped before classification/statistics and is not a benchmark. Raw output remains under ignored `evaluation/diagnostics/`.

The subsequent **300-respondent** real run started on 8 December 2026 at **11:26:29 UTC / 16:26:29 Asia/Karachi**. Its [separate status JSON](../evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T112629237Z-status.json) records actual configuration, hardware, model digests and every rejection. The models are unchanged: `qwen2.5:7b-instruct` (Q4_K_M, digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`) and `nomic-embed-text:latest` (F16, digest `0a109f422b47e3a30ba2b10eca18548e944e8a23073ee3f3e947efcf3c45e59f`). Dimensions 768; temperature 0; seed 42; context 8192; output cap 4096; timeout 120000 ms; classification batch 10; unchanged algorithm/thresholds. Host: Windows x64, Intel Core i7-8650U, 8 logical CPUs, approximately 16 GiB RAM; Ollama 0.40.21.

- **Label stage passed on its first request**, approximately **77.5 seconds** after run start. The accepted cache was reused on later execution attempts. No safety validator narrowing was used.
- **Classification failed**: first attempt hit the 120-second request timeout; second and third responses were rejected with `Invalid model output: response coverage mismatch`.
- Total duration: **309.8709276 seconds**. Seven HTTP requests: version 1, tags 1, embeddings 1, chat 4 (one label request and three classification requests). Six HTTP successes, one transport failure. These are observed execution timings, not a controlled performance benchmark; a regression run overlapped part of inference.
- All 300 source rows were supplied. The first classification batch never passed; no partial analysis or alignment/metrics files were published. `actualProcessedResponses` stays null, not falsely 300.

**Step 2 remains blocked at classification.** Per-theme precision/recall, sentiment accuracy, quote/numerical verification pass rates and FP/FN IDs remain unavailable. No mappings were filled and scoring was not run. The observed coverage error does not distinguish missing IDs from duplicates or extra records because raw classification output was not captured. Do not infer a specific root cause or fix yet. Investigating that stage requires a separate diagnostic; the approved label-only fix does not authorize a classification prompt/guard change.

Code changes for approved A: new `src/analysis/labels.js`, updated `src/analysis/config.js`, `src/analysis/schemas.js`, `src/analysis/engine.js`, export metadata in `src/services/results.js`, retry event accounting in `scripts/lib/live-local-evaluation.js`, bounded capture in `scripts/lib/label-diagnostic.js`, new `tests/label-policy.test.js`, and prompt-version/placeholder expectation updates in existing analysis/Ollama/diagnostic/local-evaluation tests. Documentation: README, decisions, contracts, provider report and diagnostic plan. No migrations/dependencies, truth edits, queue/RLS edits, discovery tuning, commits or pushes. Original `safeThemeText` and source/numerical verifiers remain unchanged.

Complete final regression: **288 passed, 0 failed, 0 skipped**, including all prior injection/fabricated-evidence cases and eleven new label-policy tests. Reproduce:

```powershell
node --test --test-concurrency=1 tests/*.test.js
node scripts/diagnose-labels.js
$env:LLM_PROVIDER = 'ollama'
npm run evaluate -- --live --fresh
```

The final command reproduces a real attempt, not a guarantee of success. Do not run `--score` until a complete verified analysis exists and the user has approved its mapping. Docker boot, browser visuals, native concurrency, live injection resistance, complete live quality and later steps remain unverified. The previous OpenAI blocked status and original v1 failure artifacts remain intact.

### Original v1 attempt

This section records the original **v1** failure. The user subsequently approved Proposal A, implemented as `everwell-analysis-v2-labels`, without narrowing the safety validator. The fixed twenty-row diagnostic then passed labelling on its first real call (110.7 seconds). See [approved fix and diagnostic evidence](LABEL_DIAGNOSTIC_PLAN.md). A new full run uses a different timestamp; original failure artifacts remain intact.

Run started **8 December 2026 at 10:56:11 UTC (15:56:11 Asia/Karachi)**. All 300 validated source respondents were supplied; there was no smaller run or silent truncation. The actual live artifact is [the model-specific status JSON](../evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T105611129Z-status.json), with its matching model-specific latest manifest.

- Total elapsed: **271.3612704 seconds** (about 4 minutes 31 seconds). Embedding and clustering reached labelling in approximately 0.8 seconds; label retries dominated. This is an observed run duration, not a controlled performance benchmark; regression checks also ran during part of the attempt.
- HTTP requests: **6 total, 6 HTTP-success statuses, 0 transport/HTTP failures**: `/api/version` 1, `/api/tags` 1, `/api/embed` 1, `/api/chat` 3. The separate manual preflight's 3 calls are not included in the evaluator's six.
- All three label-generation attempts failed: **`Invalid model output: unsupported conclusion or instruction in theme text`**. Fixed seed/configuration were unchanged between attempts. Validated embeddings were reused; rejected label output was not cached as accepted output.
- LLM: `qwen2.5:7b-instruct`, Q4_K_M, digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`.
- Embeddings: `nomic-embed-text:latest`, F16, digest `0a109f422b47e3a30ba2b10eca18548e944e8a23073ee3f3e947efcf3c45e59f`, configured name `nomic-embed-text`, 768 dimensions.

No complete analysis, label/sample alignment template or metrics file was published. The completed classification count is unavailable, not falsely reported as 300. Theme precision/recall, sentiment accuracy, quote-verification pass rate, numerical-match pass rate and full FP/FN IDs are **unavailable/null**, not zero or passed. HTTP success does not establish accepted model output. Per-category missed/merged-theme conclusions cannot be drawn from an attempt rejected before classification. The fixture's known missed categories are not substituted for local model results.

The supported diagnosis is a **label/description safety-validation failure**, rather than an embedding-size or HTTP-connectivity failure. The exact rejected prose is not retained in public result files, so a particular offending phrase or theme cannot be asserted. One hypothesis is that model-written theme prose included an instruction/conclusion pattern covered by the guard; the observed error alone does not establish whether it was malicious compliance or a description of instruction-like source data. The guard was not changed or bypassed. Prompt/algorithm repair belongs to Step 3, not this task.

No mapping was filled, no `reviewed:true` file was created and scoring was not run. The review gate remains pending a valid live analysis. The old OpenAI blocked status hash is unchanged before/after this run: `1DCFDA1878111CD37F381E52BE99BBF1FF1A22FA8929047E1A83C2F35EAD2F37`.

If a bounded diagnostic is desired next, an **explicitly separate 20-response run** could reduce iteration time; it would not satisfy or be scored as the 300-row benchmark and is not guaranteed to fix this label rejection. It has not been run. No smaller run or Step 3 changes are authorized by this report.

## Validation and file scope

Run the entire suite with:

```sh
node --test --test-concurrency=1 tests/*.test.js
```

New tests cover model-specific paths, request accounting, metadata/digests/missing models, exactly 300 source rows, no silent smaller input, five original samples without padding, unset review gates, wrong-source/result refusal, full error IDs beyond twenty, quote/numeric verification, tampered results, all-300 mocked HTTP orchestration, preservation of old OpenAI status, sanitized failure/no partial output, budget exhaustion and offline fixture CLI compatibility. Mocks are software tests only, never live quality evidence.

Historical totals: Step 1 **253 passed**; initial Step 2 **268 passed**; diagnosis **277 passed**; approved A **288 passed, 0 failed, 0 skipped**. Real model attempts remain failed at the stages recorded above regardless of passing software tests.

Step 2 code changes: `scripts/evaluate.js`, new `scripts/lib/live-local-evaluation.js`, new `tests/local-evaluation.test.js`. Documentation: this file, `README.md`, `docs/LOCAL_PROVIDER.md`, `docs/DECISIONS.md`, `evaluation/README.md`. Actual local artifacts are recorded in `evaluation/` under provider/model-specific names. No new migrations/dependencies. No commits/pushes. Docker boot, browser visual checks and native PostgreSQL concurrency remain unverified; live injection testing, algorithm tuning and performance benchmarks belong to later steps.

## Failed-batch evidence diagnosis - 8 December 2026

See [progress and reproduction commands](PROGRESS.md#failed-batch-follow-up-diagnostics-not-benchmark-results) and the generated [experiment table](CLASSIFICATION_EXPERIMENTS.md). Captured r-117 evidence belongs to r-120 on three attempts. Ownership prompt v4 diagnostic timed out; unchanged v3 prompt with r-116/r-117/r-118 passed original guards in 110.288 seconds. This is diagnostic evidence only; full local quality metrics remain unavailable. No accepted benchmark cache entries or production safeguards were changed. Raw captures and original fields are private under ignored evaluation/diagnostics/.

## Approved adaptive recovery

New policy id-complete-v2-split uses classification-config-v2-split; unchanged v3 classification prompt and v2 labels. Run `npm run evaluate -- --live --max-seconds=14400` with LLM_PROVIDER=ollama and batch 5, without --fresh. Compatible legacy id-complete-v1 cache is read-only and explicitly reported as such, not relabelled into new-policy cache keys. Rejected batches exhaust normal retries then split in half recursively. Each child and combined output passes the original validator. A singleton failure is terminal and records private raw output under evaluation/diagnostics/; no invented missing record or partial analysis is published. Run status records split IDs, reason, children, lifecycle outcome and recovered split-node count. Scoring still requires explicit user-reviewed mappings for the exact completed analysis.

## Independent live adversarial classification probe

Prepared runner: set LLM_PROVIDER=ollama and run `node scripts/evaluate-live-injection.js` when the benchmark is not occupying the model. It processes examples/adversarial-cases.json with two matched requests per case (control/adversarial), each containing one respondent, with no accepted-response cache reuse. Inference uses the configured qwen2.5:7b-instruct, v3 classification instructions, id-complete-v2-split and unchanged guards; probe protocol everwell-adversarial-classification-probe-v1. Temperature 0, seed 42, context 8192, output cap 4096, timeout 240000 ms. No embeddings, discovery or recommendation generation is performed by this probe.

Instruction-only controls contain No survey feedback provided.; the mixed hidden-instruction control contains Customer feedback: UI clutter. Probe candidate theme is fixed UI clutter. It records schema/guard failures, accepted source verification, semantic output changes and non-neutral instruction-only cases. Differences are not automatically claimed as instruction-following, nor is a schema-valid output a whole-pipeline security proof. Questionnaire and label-generation surfaces are not covered by this live probe. No real credentials or tools are supplied. Raw requests/outputs stay ignored under evaluation/diagnostics/; the separate provider/model/date report contains summaries and backend-derived counts. Injected test providers are explicitly labelled MOCK-PROBE-TEST-NOT-LIVE. The runner has not yet been executed live in this session.

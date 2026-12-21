# Local Ollama activation and validation

Date: 18 December 2026, Asia/Karachi.

## Changes and boundaries

The existing adapter and production analysis pipeline already supported Ollama. Activation required private configuration, not a provider rewrite or schema migration. Existing unrelated Neon integration changes were left intact.

Files changed for this task:

- Ignored `.env`: selected `LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434`, Qwen `qwen2.5:7b-instruct`, Nomic `nomic-embed-text:latest`, 768 dimensions, 240-second timeout, 8192-token context, 4096 maximum generation tokens, and finally one-response classification batches. A private pre-change backup was retained in the user's temporary directory. Existing database/session/service credentials were preserved; no secret is reproduced here.
- `scripts/verify-ollama.js`: opt-in, synthetic-only real PostgreSQL/Express/worker integration runner. Actual provider requests are restricted to localhost; response fingerprints, model names, dimensions, completion states and timings are recorded without prompts or credentials. No migration, seed, role provisioning, mock model, destructive cleanup or paid inference occurs.
- `docs/OLLAMA_SETUP.md`: local setup, existing vector compatibility, retry and immutable snapshot behavior, CPU limitations and safe QA runner requirements.
- This results report. Benchmark artifacts, if prepared after the successful small run, are listed below.

The local app was restarted to use the final configuration, and the worker was started with restricted production credentials. A read-only preflight found no claimable non-Ollama survey analysis jobs there. No production analysis was queued by this acceptance test. The real acceptance web/worker pools used the separate disposable QA branch's existing restricted roles; no role passwords or grants changed. No Docker, paid credit activation, database provider migration, schema change, commit or push occurred. The older disabled-role target was not contacted.

## Pipeline and safety inspection

The actual path is Express login/upload/mapping -> validated survey -> analysis enqueue with immutable provider snapshot -> `processNextJob` -> `processAnalysisJob` -> `runAnalysis` -> PostgreSQL result publication -> verified HTTP export. The runner invokes the same queue/worker implementation in its own process with real model requests; it does not substitute the embedded test fixture provider.

Nomic supplies embeddings; deterministic cosine clustering finds candidates; Qwen generates topic labels and response/theme sentiment/evidence classifications. Counts, shares, demographic segments and low-sample flags remain backend calculations. Recommendations remain the existing deterministic rules, not Qwen generation. This task does not claim a recommendation-pipeline acceptance run.

The adapter fixes temperature=0 and seed=42, disables streaming/tools, uses strict JSON schema, rejects incomplete/tool responses and dimension mismatches, and never falls back to a paid provider. Candidate-ID/coverage and exact-source-substring checks remain intact. Publication and result loading/export independently verify persisted evidence and counts. Very short or non-substantive inputs are explicitly handled by the existing deterministic irrelevant/neutral rule; the acceptance inputs are substantive and must use real Qwen classification. Fixed seeds do not guarantee identical model semantics across hardware/model versions.

404 missing-model errors are terminal with actionable local-model guidance. Network failure, timeout, HTTP 408/429 and server errors are retryable with sanitized messages. Existing queue backoff and three-attempt limit remain; classification also has bounded semantic/transport retries and subdivision. Those nested bounds can make wall-clock failure lengthy. Advisory locking and lock-token/lease checks continue fencing publication. Long retries cannot bypass expired leases or publish unverified partial results. No retry policy or tenant permission was weakened.

## Existing database vector compatibility

Before any synthetic write, QA catalog inspection returned:

```text
embedding_cache.embedding type: vector
CHECK (dimensions >= 1 AND dimensions <= 4096 AND vector_dims(embedding) = dimensions)
CHECK (provider IN ('openai','ollama'))
```

The already applied migration 007 removed the historical fixed 1536 constraint. Therefore 768 is supported without a new migration. Existing 1024/1536 cached vectors remain untouched and separate by provider/model/dimension cache identity. No fixed-dimension index was introduced or changed.

## Actual execution and tuning

Ollama `/api/tags` returned HTTP 200 and the two installed models. `ollama ps` reported CPU-only execution. App health returned HTTP 200 after restart.

An initial runner setup failed because its explicitly supplied session store used the library's default singular table `session`; it was corrected to use existing `sessions`, matching the actual application. No schema was created to work around that harness error.

The first six-row trial used classification batches of five. Actual Nomic returned two 768-dimensional vectors in 197 ms. Qwen completed a structured label response in 91,733 ms (83 generated tokens). Classification exceeded the bounded request duration; Ollama's local log recorded cancellation near four minutes and HTTP 500. The original runner was stopped. Only its synthetic analysis `a005abaa-e776-40ec-841b-37cae7d5f878` and job `00473b32-7a4a-4ed6-afbf-c7a1e13789dc` were marked failed with the reason `Synthetic CPU batch-size trial stopped before publication`, and its job token was invalidated. No result was claimed as successful and no source/result records were deleted. This was an explicitly bounded synthetic test cancellation, not cleanup of pre-existing work.

Classification batch size was reduced to one for new runs, preserving four-minute request limits and all validators. A new four-row, two-topic synthetic survey was then submitted through the full application path and passed. Existing analyses retain their original provider and batch snapshot; retrying a historical Neon analysis does not switch it to Ollama.

Final runner exit: **0**. QA project `wandering-sky-60616421`, branch `everwell-qa-integration-20261218` (`br-quiet-lab-bifm2056`), database `neondb`. No production dataset was uploaded for this test.

- Survey: `c0f34114-16f4-4ff0-86eb-9b9fefcdf3b7`.
- Completed analysis: `f4c7cf65-5459-4f9b-8eb8-cf751fa635df`.
- Completed queue job: `910d3f82-4f43-4019-804a-dbe6dcb4b2e1`.
- Actual Nomic call: HTTP 200, 1,519 ms, two unique embedding inputs, both vectors length 768. Persisted cache metadata and `vector_dims` both returned 768.
- Actual Qwen calls: five HTTP 200 completions, all `done=true`, `done_reason=stop`: labels 23,793 ms / 83 generated tokens; classifications 80,325 / 153, 65,689 / 158, 63,376 / 153, and 65,547 ms / 152 tokens. Total recorded model-request time: 300,249 ms, excluding database/web orchestration. Response SHA-256 fingerprints are retained in the ignored ledger.
- Verified export sample size: four; positive two, negative two, neutral zero, mixed zero. Navigation issues and Customer support each have two respondents and share 0.5. These numbers were computed by backend code and verified against persisted source memberships, not supplied as model calculations.
- Final HTTP export passed `verified_before_export` with source quotes and numerical claims verified. The runner also checked substantive source coverage, nonempty supported themes, sentiment total, and actual embedding persistence. Other company's authenticated request to this analysis returned 404.
- The configured Ollama provider made only localhost requests. It returned real model outputs used by the worker; no deterministic fixture provider or paid-provider fallback was used. The synthetic text was unique to the run to avoid embedding reuse. This is a small integration acceptance check, not semantic accuracy certification or a benchmark.

An additional real missing-model embedding request was rejected with the expected sanitized HTTP 404 and `retryable=false`; no model was downloaded or substituted. Unavailable-network/timeout/retry behavior is additionally covered by the existing regression tests.

## Prepared 1,000-row benchmark, not executed

Preparation occurred only after the four-row run passed. New files: `examples/benchmarks/ollama-1000/survey.csv`, `planted-truth.json`, and `manifest.json`; execution/acceptance plan: `docs/completion/ollama-1000-benchmark-plan.md`.

The dataset has 1,000 unique respondent IDs, four planted topics with 250 rows each, and 40 distinct repeated text patterns. Separate truth stays out of uploads/prompts. The manifest records row count, hashes, synthetic limitations, and the prerequisite passing analysis ID. This primarily measures row/queue throughput; repeated texts do not establish diverse-language accuracy. No 1,000-row analysis was enqueued and no benchmark timing, score or success is claimed.

CPU-only generation remains the practical limitation. Successful single-response classification took roughly 63–80 seconds here; five-response batching exceeded the timeout. Do not extrapolate a short completion time from free inference or cached embeddings. Benchmark execution needs a deliberate runtime budget and monitored, isolated QA worker; larger batching needs its own measured validation. Keep the current bounded timeout, lease fencing and evidence validation intact.

Local Ollama activation is validated. Unrelated managed Neon positive-login and tenant Realtime blockers remain as recorded in `neon-integration-next-steps.md`. Gateway credits are unnecessary for new Ollama analyses, but the Gateway itself has not been activated or validated for inference. Future PostgreSQL 17 compliance, semantic evaluation, a recommendation acceptance run, and the full benchmark are not claimed complete.

## Regression evidence

The full regression lane used the ignored, empty dotenv-file configuration and removed the inherited test URL, preventing any hosted DB writes:

```text
npm test: exit 0
tests 423
pass 422
fail 0
skipped 1
duration_ms 70525.3101
```

The one skip is native-only in the embedded lane. Existing Ollama tests include timeout abortion, terminal model absence, safe transient retries/recovery, no paid fallback, schema/evidence rejection, dimension guards, cache separation and tenant isolation. These mocked/embedded tests are not represented as real-model evidence. The first sandboxed attempt encountered child-process EPERM; the complete retry with child-process permission passed.

```text
npm run build: exit 0
Build passed: 124 JavaScript modules, 20 EJS templates, Neon policy and function types.
```

Logs: `%TEMP%/everwell-ollama-regression.log`, `everwell-ollama-build.log`, `everwell-ollama-small-batch5.log`, and `everwell-ollama-small.log`. Detailed real-run ledger: ignored `tmp/ollama-small-results.json`. Synthetic records/source files are retained for inspection. Current local web address: http://localhost:3000 . PostgreSQL remains hosted Neon 18.7; the older strict PostgreSQL 17 gate is not closed by this local-model activation.

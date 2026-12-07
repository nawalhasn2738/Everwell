# Phase 3 completion report

8 December 2026. Implementation and offline verification are complete under the user's instruction to proceed with deterministic providers. **Live AI quality has not passed evaluation.** The OpenAI account has no credits; the user explicitly requested no further waiting or live attempts. Phase 4 has not started.

## Implemented functionality and workflow

1. Admin/Analyst starts a validated, tenant-owned survey. Enqueue locks/checks readiness, snapshots model/prompt/configuration and optional latest questionnaire version/context, and reuses identical submissions. Viewer can read own-company results but cannot start or retry runs.
2. The existing PostgreSQL queue claims `survey_analysis` jobs. A session advisory lock prevents concurrent execution of the same job. Five-minute ownership leases are renewed at checkpoints and fenced on every cache/progress/publication mutation. No SQL transaction stays open across network calls.
3. Cleaned response text becomes exact source sentence/chunk units. Empty/short text is safely neutral/unassigned. Truncation, skipped text, cluster overflow and suppressed themes are reported. Ages/generations are not supplied for model classification.
4. Unique texts receive batched, normalized 1,536-dimensional embeddings. Persistent caches are tenant-specific and keyed by model/dimensions/content. The approved default is `text-embedding-3-small`.
5. Deterministic cosine-threshold centroid clustering discovers candidate themes; sentence units support overlapping respondent memberships. Defaults: cosine 0.78, at least two distinct respondents, at most 20 themes. This is a bounded MVP algorithm, not a claim of optimal clustering.
6. `gpt-5.4-mini` labels candidate clusters using strict JSON Schema. The model may discard irrelevant/instruction-only clusters but may not invent IDs or statistical fields. Numeric claims in labels/descriptions are rejected. Responses/context remain untrusted data, with no tools or executable actions.
7. Batched classification returns overall and theme-specific positive/negative/neutral sentiment, mixed flags and exact evidence. IDs, candidate eligibility, response coverage, duplicate memberships and quote substrings are validated before caching or publication. Model counts are never requested or accepted. Themes with fewer than the required final respondents are suppressed rather than padding their quotes.
8. Backend code computes theme counts, overall respondent shares, sentiment totals, generation sample sizes, within-generation shares and low-sample flags. Overlapping theme shares may sum above 100%; mixed is a flag within the three sentiment buckets, not a fourth respondent count. Low-sample segments receive no interpretive segment narrative.
9. Results publish atomically into normalized theme/membership/response/segment tables. Transient failures retry with backoff for up to three executions; authentication, exhausted-credit and refusal failures are terminal. Failed runs support an authorized explicit retry. Abandoned leases recover and stale workers cannot publish. Provider calls are not claimed to be exactly-once across crashes.

Plain EJS pages expose start/status/progress/results/retry and verified source quotes. No authentication, CSV ingestion or earlier foundation was rebuilt. No gaps or recommendations were added.

## Files and migrations

Created:

```text
migrations/003_analysis.sql
src/analysis/config.js
src/analysis/util.js
src/analysis/units.js
src/analysis/clustering.js
src/analysis/schemas.js
src/analysis/provider.js
src/analysis/statistics.js
src/analysis/engine.js
src/analysis/evaluation.js
src/repositories/analyses.js
src/services/analyses.js
src/worker/analysis.js
src/routes/analyses.js
src/views/analyses.ejs
src/views/analysis.ejs
scripts/evaluate.js
tests/analysis.test.js
tests/analysis-http.test.js
tests/fixtures/analysis-provider.js
docs/ANALYSIS_CONTRACTS.md
docs/PHASE3_REPORT.md
evaluation/README.md
evaluation/phase3-deterministic-analysis.json
evaluation/phase3-deterministic-metrics.json
evaluation/phase3-live-status.json
```

Modified:

```text
src/app.js                        Mount analysis routes
src/config.js                     Analysis configuration
src/worker/queue.js                Dispatch analysis jobs; retain foundation handler
src/views/partials/header.ejs      Analysis navigation
src/views/home.ejs                 Current capabilities
src/views/validation.ejs           Background analysis start form
scripts/roles.js                  Restricted analysis/cache/result grants
tests/database.test.js            Expect three additive migrations
package.json, package-lock.json   Ajv, evaluation and Phase 3 test commands
.env.example                     Worker credential/model/batching/timeout variables
compose.yaml                     Shared non-secret configuration; worker-only API key
README.md                        Setup, endpoints, evaluation and limits
docs/DECISIONS.md                 Phase 3 implementation update
```

The local ignored `.env` contains the privately configured credential; it is excluded from Docker builds and Git. No key is included in the files above, result JSON, prompts or frontend pages.

`003_analysis.sql` preserves migrations 001/002 and their data. It adds `questionnaires` (optional versioned context storage), `analyses`, `embedding_cache`, `llm_cache`, `themes`, `analysis_responses`, `theme_responses`, and `segment_stats`, with forced tenant RLS and composite tenant foreign keys. Jobs gain the `survey_analysis` allowed type; the existing invalid-survey database gate remains active. Questionnaire editing is not part of this phase. API keys are never stored in analysis parameters.

## Tests and integration status

Final `npm test`: **93 passed, 0 failed, 0 skipped** — all 64 existing tests plus 29 Phase 3 tests. All 49 JavaScript files passed syntax checks. Compose YAML checks confirmed the API key is passed only to the worker, not the web container.

The new tests cover batching, deduplicated embeddings, cache reuse/context invalidation, dimensions/nonfinite vectors, deterministic clustering/overlap, empty/short/irrelevant text, final-support suppression, strict label/classification schemas, invented IDs/statistics/quotes, mixed sentiment, hand-computed statistics, mocked API wire formats/refusals/errors, complete 300-row offline evaluation, job publication, retry/backoff/exhaustion/manual recovery, expired/stale leases, optional questionnaire snapshots, tenant-separated caches and HTTP authorization/CSRF.

| Area | What actually ran |
| --- | --- |
| CSV -> units -> embeddings -> clusters -> labels -> sentiment -> statistics -> evaluation | Full 300-response run with explicit deterministic test provider; no API calls |
| PostgreSQL migrations/RLS/cache persistence/queue/results | Actual SQL in PGlite with pgvector and restricted roles; deterministic provider injected into the real worker |
| OpenAI request/response handling | Mocked HTTP tests for embeddings and structured Responses API, errors, refusals and schema validation |
| Live embedding request | Reached OpenAI; rejected with HTTP 429, `credit_balance_exhausted` / `insufficient_quota`; no vectors returned |
| Live labelling/sentiment and live quality | **Not run successfully; unverified** |
| Native PostgreSQL multi-session contention / Docker runtime | Not executed in this environment |

Live integration is implemented and configurable through `OPENAI_API_KEY`, `OPENAI_LLM_MODEL` (default `gpt-5.4-mini`) and `OPENAI_EMBEDDING_MODEL` (default `text-embedding-3-small`). Credentials stay server-side. Strict Responses JSON uses `store:false` and no tools. Model access, actual output quality, real latency and real cost remain unverified until a funded live run succeeds.

Official implementation references read: [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [embedding API](https://developers.openai.com/api/reference/resources/embeddings/methods/create), and [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini).

## Actual deterministic synthetic evaluation

This used the existing 300-respondent CSV, with ground truth read only **after** analysis. The canned fixture has three hand-written vector buckets, not learned semantic embeddings. Its label-to-truth alignment is predeclared in the evaluator. These numbers measure that fixture and pipeline, **not either approved OpenAI model**.

| Planted category | Truth support | TP | FP | FN | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Personalisation | 97 | 0 | 0 | 97 | undefined (no predictions) | 0.00% |
| Pricing | 73 | 73 | 0 | 0 | 100.00% | 100.00% |
| Support delay | 52 | 43 | 3 | 9 | 93.48% | 82.69% |
| Trust | 3 | 0 | 0 | 3 | undefined (no predictions) | 0.00% |
| UI clutter | 117 | 117 | 102 | 0 | 53.42% | 100.00% |
| **Micro overall** | **342 theme memberships** | **233** | **105** | **109** | **68.93%** | **68.13%** |

Sentiment accuracy: **194/300 = 64.67%**. This fixture does not implement nuanced or theme-specific semantic reasoning. The run generated 348 source units, nine unique embedding inputs, three published themes and 338 predicted theme memberships. Cold execution used one fixture embedding batch, one fixture label batch and 30 fixture classification batches; these are local function calls, not paid API calls. The final recorded engine time was approximately 0.15 seconds on this environment; it is not an estimate of live or native worker performance.

Weak cases:

- Personalisation collapses into the fixture's default UI vector bucket, causing zero personalisation recall and many UI false positives.
- The three trust responses land in the fixture's broad support bucket, producing false support-delay assignments and zero trust recall. The planted trust sample is also very small.
- Nine sarcastic support examples contain “waiting for a reply” rather than the fixture embedding's `support/staff` words and are missed. Their IDs are retained in the metrics artifact.
- Mixed sentiment and relevance from canned rules are intentionally coarse; an instruction-only remainder can be assigned by the fixture. This is an observed mock weakness, not evidence that the live model handles or fails injection. The pipeline still treats the text as inert data, validates IDs/evidence, and never executes it.

Inspect `evaluation/phase3-deterministic-metrics.json` for FP/FN IDs. Unmatched/missing categories are not silently excluded. `evaluation/phase3-live-status.json` keeps live precision/recall **null**, with the explicit credit blocker.

## Run and verify

From the project root, offline:

```sh
npm ci
npm test
npm run test:phase3
npm run evaluate -- --deterministic --fresh
```

With existing configured `.env` database/session secrets, apply migrations and start the web/worker containers:

```sh
docker compose up --build -d
docker compose logs app worker migrate
```

Open a ready survey validation report, start background analysis, and follow its status page. A missing/exhausted worker credential produces a sanitized failure with a retry option; it never substitutes mock results. Local Node setup and role-specific connection URLs remain documented in the root README.

When credits are available, live evaluation is an explicit separate action:

```sh
npm run evaluate -- --live
```

Review the generated alignment template as documented in README, then `npm run evaluate -- --score`. Deterministic and live caches/artifacts are separate. No further live calls were made after the user instructed offline continuation.

## Remaining limitations

- Live embedding quality, clustering threshold calibration, label/sentiment correctness, refusal behavior on the real model and live performance/cost are not validated by mocks.
- The deterministic provider is deliberately coarse, not a production fallback. Real AI scores must be measured separately. Do not interpret the fixture scores as passing semantic acceptance.
- Online centroid clustering is order-sensitive, bounded to 200 candidate clusters and 20 published themes by default. Overflow/discarded clusters, short text, length/unit caps and under-supported themes can lose information; diagnostics expose them. Threshold tuning needs real embeddings and an evaluation run.
- Quote substring validation proves provenance, not that the quote semantically supports the label. Structured output and untrusted-data separation reduce injection risk but do not prove semantic immunity; live injection evaluation remains pending.
- Optional questionnaire storage/snapshots are available, but a questionnaire editor is not implemented. Gap detection, recommendations, playbook execution, exports and richer verbatim drill-down remain later work.
- Native concurrent-worker advisory-lock behavior and container startup were not exercised here. SQL lease recovery/fencing and the real worker flow were tested with embedded PostgreSQL; no exactly-once guarantee is made for external calls during crashes.

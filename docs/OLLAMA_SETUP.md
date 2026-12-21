# Existing local Ollama models

Everwell's existing Ollama adapter supports embeddings, candidate-theme labels, and respondent/theme sentiment classification. Recommendations and survey statistics remain deterministic backend operations. A model response is not allowed to invent counts or evidence.

The private `.env` now selects:

```dotenv
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_LLM_MODEL=qwen2.5:7b-instruct
OLLAMA_EMBEDDING_MODEL=nomic-embed-text:latest
EMBEDDING_DIMENSIONS=768
OLLAMA_TIMEOUT_MS=240000
OLLAMA_CONTEXT_LENGTH=8192
OLLAMA_MAX_OUTPUT_TOKENS=4096
CLASSIFICATION_BATCH_SIZE=1
```

The web process snapshots these settings when creating a new analysis; the worker uses that snapshot. Restart the web process after configuration changes. Retrying an old analysis retains its original provider/model: create a new analysis to use Ollama. Existing Neon credentials/configuration are retained; `LLM_PROVIDER=ollama` selects the local adapter regardless of the unused `LLM_API_BACKEND=neon` setting. No paid fallback exists in this adapter.

New runs select `classification-config-v3-mixed-scope`, which explicitly separates whole-response mixed sentiment from candidate-theme sentiment. Historical v2 snapshots keep the old wording and cache namespace. This correction follows a failed live mixed-sentiment case; its current validation and remaining quality gates are recorded in [the phased progress report](completion/mvp-free-ollama-progress.md). It is not a new held-out accuracy claim.

Run `npm start` and `npm run worker` in separate terminals with Ollama available to both at localhost:11434. These are Windows host processes, not containers. An app launched elsewhere cannot reach this PC's localhost. Keep Ollama bound locally. No Docker, provider migration, or cloud inference is required.

The existing applied migration 007 already allows mixed provider dimensions in `embedding_cache`: its type is unconstrained `vector`, with a check that `vector_dims(embedding)=dimensions` and dimensions are between 1 and 4096. QA catalog inspection confirmed those constraints. Do not run migration 007 again or change schema just to select 768. Provider/model/dimensions participate in cache keys; existing vectors are preserved.

The adapter validates complete JSON envelopes, schema, finite nonzero vector dimensions, and source/candidate evidence. It uses temperature zero, seed 42, no tools, no streaming, and bounded request timeouts. Missing-model HTTP 404 is terminal and actionable; network failures/timeouts, HTTP 408/429 and server errors are retryable. Queue attempts are capped at three with backoff; classification also has bounded per-batch semantic/transport retries and subdivision. This is a retry count bound, not a short wall-clock bound. Statistics and evidence verification run before publication and again on result loading/export. Unavailable models must not be replaced with synthetic outputs.

CPU-only execution may be slow. If the measured batch latency exceeds the timeout, reduce `CLASSIFICATION_BATCH_SIZE` for new analyses before considering other resource tuning; preserve validators, context coverage, queue fencing, and complete input coverage. Increasing request timeouts beyond the five-minute lease needs a separate lease design review; the existing configuration caps Ollama requests at four minutes.

## Opt-in synthetic QA runner

`scripts/verify-ollama.js --allow-write` runs the real Express upload/mapping/login/analysis/export paths and `processNextJob`, backed by real PostgreSQL. It does not migrate, seed, provision roles, clean records, or request paid inference. It records real local HTTP response fingerprints and timings to ignored `tmp/ollama-small-results.json`.

It requires the existing disposable QA target in `TEST_DATABASE_URL`, `OLLAMA_QA_BRANCH_ID=br-quiet-lab-bifm2056`, and private QA-only `OLLAMA_QA_APP_PASSWORD` / `OLLAMA_QA_WORKER_PASSWORD`. Do not use production role passwords or point it at a persistent development database. Confirm branch identity externally before execution; a branch-ID environment assertion alone cannot establish the endpoint's remote identity. The runner refuses an endpoint equal to production and stops if unrelated work is already claimable. Run exclusively on QA to avoid concurrent claims. Synthetic data, session rows, cache rows and local source files are retained for inspection.

The acceptance run used QA's existing test credentials privately, without rotating roles or exposing them. No administrator connection is used by the web/worker pools; the setup connection is used only for a preflight queue count. Secrets are never included in generated evidence. Full regression tests should continue using the explicitly empty dotenv-file lane documented in `NEON_SETUP.md`, not the QA connection.

## Acceptance continuation

See [the current non-browser closeout](completion/mvp-acceptance-continuation.md) for actual quality and performance evidence. `CLASSIFICATION_EXACT_REUSE=true` is opt-in for new snapshots: identical submitted text/candidates may share validated content, while every respondent retains separate source verification, memberships and counts. Historical snapshots without the marker keep their previous behavior. New snapshots also select `candidate-ids-v1` request constraints and capture execution-time model identity where available; cached-output provenance and independent quality certification are not inferred.

For explicit QA checks, first fetch current branch/compute metadata and run `node scripts/verify-qa-target.js`. First supply the existing independent private `OLLAMA_QA_APP_PASSWORD` and `OLLAMA_QA_WORKER_PASSWORD` values and explicit `OLLAMA_QA_BRANCH_ID`. There is no test-source credential fallback. This reads the pre-existing disposable QA roles without provisioning or changing their passwords. The existing live runner accepts `--exact-reuse --positive` or `--benchmark --max-seconds=7200`, with `--allow-write` and a unique `--output=tmp/<name>.json`. Do not run a second inference/QA worker while a measurement is active. `node scripts/evaluate-heldout-sentiment.js --live-local --dataset=heldout-sentiment-v2 --max-seconds=3600` uses the frozen reserve protocol and local models only; do not tune against its results or treat undersampled synthetic categories as certification.

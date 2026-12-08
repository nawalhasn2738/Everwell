# Free local provider — step 1

Implemented 8 December 2026. Scope: Ollama adapter/configuration, additive vector-cache migration, worker integration, tests and setup. This report records step 1's historical state. Step 2 subsequently adds the provider-aware live evaluator; see [LOCAL_EVALUATION.md](LOCAL_EVALUATION.md). Existing deterministic metrics remain fixture-only.

Current new analyses use the user-approved **`everwell-analysis-v2-labels`** policy, with six-word/64-character labels, required 160-character factual descriptions, a neutral discard placeholder and bounded untrusted retry feedback. The historical table below records step 1; the original safety guard is unchanged. See [the approved fix](LABEL_DIAGNOSTIC_PLAN.md). Saved v1 analyses retain their original contract.

## Configuration and identity

New `.env.example` and Compose defaults select Ollama. The JavaScript configuration's absent-provider fallback remains OpenAI for compatibility with old integrations; **set `LLM_PROVIDER=ollama` explicitly** for local operation. Existing queued snapshots lacking a provider stay OpenAI and are not retargeted to different models. Do not resume such jobs expecting local inference; start a new analysis from the ready survey with the local settings. No provider switches after a failure and no runtime fixture fallback exists.

| Setting | Local default |
| --- | --- |
| `LLM_PROVIDER` | `ollama` in new environment example/Compose |
| `OLLAMA_BASE_URL` (native Node) | `http://localhost:11434` |
| `OLLAMA_DOCKER_BASE_URL` (Compose) | `http://ollama:11434` |
| `OLLAMA_LLM_MODEL` | `qwen2.5:7b-instruct` |
| `OLLAMA_EMBEDDING_MODEL` | `nomic-embed-text` |
| `EMBEDDING_DIMENSIONS` | 768 (OpenAI: 1536); valid configured range 1–4096 |
| `OLLAMA_TIMEOUT_MS` | 120000; configurable 1000–240000 |
| `OLLAMA_CONTEXT_LENGTH` | 8192; configurable 2048–32768 |
| `OLLAMA_MAX_OUTPUT_TOKENS` | 4096; configurable 256–12000 |
| Generation options | temperature 0, seed 42 (fixed in adapter) |
| Provider protocol version | `ollama-json-schema-v1` |
| Prompt version (unchanged) | `everwell-analysis-v1` |
| Discovery algorithm (unchanged) | `sentence-centroid-cosine-v1` |
| Batch sizes | embeddings 32, classifications 10 |
| Discovery parameters | cosine threshold 0.78, minimum distinct support 2, maximum themes 20, maximum candidate clusters 200 |
| Source limits | 8 units/response, 1500 chars/unit, 6000 chars/response, 8 label samples/cluster |
| Verification/security versions | `verification-v1`, `untrusted-json-v2` |

Settings are snapshotted in analysis `params`. Original context version, actual selected model names and prompt identity remain on the analysis record. Exports include provider/generation/discovery parameters but exclude the local endpoint. Temperature/seed help repeatability; no guarantee of identical live model results is made. Full reproducibility/digest/hardware reporting belongs to later steps.

## Native host setup

Install Ollama from its [official download](https://ollama.com/download). Model downloads are free but require several GB of disk space; local inference needs sufficient RAM/VRAM and CPU/GPU time. No paid API account is needed. Use the local models below, not cloud variants.

On Windows, quit any existing Ollama tray instance, then start a server from PowerShell with cloud features disabled:

```powershell
$env:OLLAMA_NO_CLOUD = '1'
ollama serve
```

Leave it running. For a tray/system service, set this variable in that service's environment and restart Ollama instead; adding it only to Everwell's `.env` does not configure a separate Ollama server. Linux/macOS users can start `OLLAMA_NO_CLOUD=1 ollama serve` or configure their existing service similarly.

In a second terminal:

```sh
ollama pull qwen2.5:7b-instruct
ollama pull nomic-embed-text
ollama list
```

PowerShell connectivity check (no inference):

```powershell
Invoke-RestMethod http://localhost:11434/api/version
```

Keep existing Everwell database/session secrets. Add/update these nonsecret values privately in `.env`:

```dotenv
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_LLM_MODEL=qwen2.5:7b-instruct
OLLAMA_EMBEDDING_MODEL=nomic-embed-text
EMBEDDING_DIMENSIONS=768
OLLAMA_TIMEOUT_MS=120000
OLLAMA_CONTEXT_LENGTH=8192
OLLAMA_MAX_OUTPUT_TOKENS=4096
```

An OpenAI key can remain unset. Apply the migration using the existing owner connection, then use restricted runtime URLs as documented in README:

```sh
npm ci
npm run db:setup
npm start
```

In a separate terminal with the worker-role database URL:

```sh
npm run worker
```

Login → upload/map/validate a survey → start a **new** analysis. Existing run identity includes configuration, so the local provider creates its own run without overwriting prior output. Semantic/source verification may reject local output; errors are not replaced with fabricated results.

## Optional Compose service

The CPU-compatible optional `ollama` profile adds a persistent `ollama_data` volume, binds port 11434 to host loopback and sets `OLLAMA_NO_CLOUD=1`. It does not request GPU access, download models automatically or reset PostgreSQL/upload volumes.

Set `LLM_PROVIDER=ollama` and `OLLAMA_DOCKER_BASE_URL=http://ollama:11434` in `.env`, retaining existing secrets. Then:

```sh
docker compose --profile ollama up -d ollama
docker compose exec ollama ollama pull qwen2.5:7b-instruct
docker compose exec ollama ollama pull nomic-embed-text
docker compose --profile ollama up --build -d
docker compose logs app worker migrate ollama
```

Only for a first-time database: `docker compose --profile tools run --rm seed`. Do not remove persistent volumes to apply the migration.

For Docker Desktop with Ollama installed on the host instead, omit the profile and set `OLLAMA_DOCKER_BASE_URL=http://host.docker.internal:11434`. Host Ollama must be reachable from Docker; platform-specific binding/firewall settings may be necessary. Prefer the isolated Compose service when host forwarding is unavailable. The adapter accepts only local loopback, `ollama` and Docker-host origins, with no URL credentials/path/query/redirects. Remote/cloud endpoints are rejected. Model tags containing a cloud marker are rejected as an additional check; the Ollama server's cloud-disable setting remains necessary.

Compose currently uses the upstream `ollama/ollama:latest` image. Docker boot/GPU behavior is unverified here. Record/pin the actual runtime version and model digests for later reproducibility experiments; this report does not imply a tested Ollama build.

## Implementation and compatibility

- `createAnalysisProvider` selects the adapter using the persisted analysis configuration. `embed(texts)` batches through `/api/embed` with explicit dimensions and `truncate:false`; vectors must have exact length, finite values and a nonzero norm. No padding, truncating vectors or OpenAI fallback.
- `json(purpose,schema,instructions,data)` uses `/api/chat`, `stream:false`, schema `format`, fixed generation options, no tools, fixed system instructions and the existing escaped untrusted-data block. The provider validates JSON/schema. Existing engine checks still reject invented IDs, unsupported claims and quotes not present in source data before cache/publication.
- Missing models return a terminal actionable error; refused connections/timeouts and transient HTTP failures use the existing bounded queue retry policy. Only exact allowlisted missing-model/unavailable strings can appear in persisted public errors; raw local-server bodies are never displayed/logged.
- Embedding keys include provider/model/dimensions/content; LLM keys include provider/model/dimensions, wrapper version/options, prompt/schema/instructions/context/input. Model/configuration changes cannot reuse incompatible vectors or cross-provider LLM results. Old LLM cache entries remain stored but regenerate under the new namespace. Tenant isolation is unchanged.
- Migration `007_embedding_dimensions.sql` removes the embedding cache's fixed typmod and adds an exact vector-length/dimension constraint plus provider metadata. Existing 1536-dimensional vectors remain, with legacy provider `openai`. Document-chunk vectors, RLS, policies, queue fencing/publication, synthetic truth and playbook thresholds are unchanged.

## Tests and current evidence

Before changes, the requested exact command passed **215 tests**. After step 1, it passes **253 tests, 0 failed, 0 skipped**:

```sh
node --test --test-concurrency=1 tests/*.test.js
```

New coverage: **38 tests** (31 adapter/configuration/cache tests; seven database/migration/worker tests including the parent). Focused command:

```sh
node --test --test-concurrency=1 tests/ollama.test.js tests/ollama-database.test.js
```

Tests cover schema request success, exact dimensions, bad/nonfinite vectors, untrusted boundaries, malformed HTTP/model JSON, extra-schema fields, tool calls, truncated/incomplete output, missing models, actual abort-signal timeout, transient failures, provider/model/dimension/option cache separation, fabricated quote rejection before caching, migration preservation, restricted-worker completion and cache reuse, tenant RLS, terminal failure without partial output, and queue retry recovery. HTTP replies are mocked; the worker and PGlite SQL are real. Fixture model `testProvider(768)` is test-only; these results are **not** qwen2.5 or nomic live quality.

Environment check: no Ollama executable found on PATH and no reachable `/api/version` at localhost:11434. Therefore live inference, model download/availability, quality/alignment, injection robustness and performance remain unverified. Docker boot, visual browser checks and native PostgreSQL concurrency also remain unverified. Neither paid nor local model inference was run in this step.

Step 2 now makes `scripts/evaluate.js --live` provider-aware and produces model-named live-local files. Cluster mapping must still be shown with five source quotes per cluster and confirmed by the user before scoring. See [LOCAL_EVALUATION.md](LOCAL_EVALUATION.md); no `RESULTS.md` scores were generated in step 1.

Changed/new files: `.env.example`, `compose.yaml`, `README.md`, this guide, `docs/DECISIONS.md`, `docs/ANALYSIS_CONTRACTS.md`, `migrations/007_embedding_dimensions.sql`, `src/analysis/config.js`, `src/analysis/provider.js`, `src/analysis/ollama.js`, `src/analysis/engine.js`, `src/repositories/analyses.js`, `src/worker/analysis.js`, `src/security/errors.js`, `src/services/results.js`, `src/views/analysis.ejs`, `tests/database.test.js`, `tests/ollama.test.js`, `tests/ollama-database.test.js`. No dependency additions, commits or pushes.

API references checked for this implementation: [Ollama chat](https://docs.ollama.com/api/chat), [embeddings](https://docs.ollama.com/api/embed), [structured outputs](https://docs.ollama.com/capabilities/structured-outputs), [cloud-disable/server setup](https://docs.ollama.com/faq). The adapter uses those documented request shapes; successful mocked requests do not validate an installed server version.

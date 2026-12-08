# Evaluation outputs

Local Ollama Step 2 artifacts use `live-local-ollama-<llm>-<embedding-model>-<dimensions>d-<UTC-run-id>-*` names. A model-specific latest manifest links to status and intended files. Failed runs have no analysis/alignment/metrics files. Successful runs expose every labelled candidate cluster and up to five exact-source samples; mapping remains null/unreviewed until the user confirms. See [LOCAL_EVALUATION.md](../docs/LOCAL_EVALUATION.md) for commands and interpretation. These files never overwrite the old OpenAI blocked status below.

- `phase3-deterministic-analysis.json`: actual output of the full 300-response synthetic run using the explicit canned provider in `tests/fixtures/analysis-provider.js`. This includes discovered clusters, verified source evidence, memberships and backend-computed statistics.
- `phase3-deterministic-metrics.json`: measured per-category TP/FP/FN, precision/recall, sentiment accuracy and weak cases for that run. It is **not** GPT-5.4 mini or text-embedding-3-small quality.
- `phase3-live-status.json`: the live attempt was blocked at the first embedding request by exhausted API credits (HTTP 429). Live precision/recall is null, not zero and not passed. The user instructed development to continue offline.

The fixture maps text to just three hand-written vector buckets and returns canned labels/classification. Its deliberately crude vocabulary merges personalisation into UI and positive human support into support-delay candidates. This makes it useful for checking error reporting and overlap mechanics, not for judging semantic model quality. No ground truth is supplied to the production engine or provider. Ground truth is read only afterward by the scorer, with a predeclared fixture-label alignment. The deterministic and live caches are stored separately under ignored `tmp/` paths; production caches live in tenant-isolated PostgreSQL tables.

Reproduce without API calls:

```sh
npm ci
npm run evaluate -- --deterministic --fresh
```

Live generation/scoring commands and alignment review are documented in the root README. Do not rename deterministic results as live results. The worker never selects the deterministic provider automatically.

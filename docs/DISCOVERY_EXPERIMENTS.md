# Step C discovery experiment ledger

Generated from evaluation/discovery-experiments.json. Models: qwen2.5:7b-instruct; embeddings nomic-embed-text (768 dimensions). Label prompt everwell-analysis-v2-labels. Baseline parameters: `{"provider":"ollama","model":"qwen2.5:7b-instruct","embeddingModel":"nomic-embed-text","dimensions":768,"ollamaBaseUrl":"http://localhost:11434","providerProtocolVersion":"ollama-json-schema-v1","ollamaOptions":{"temperature":0,"seed":42,"num_ctx":8192,"num_predict":4096},"verificationVersion":"verification-v1","securityVersion":"untrusted-json-v2","promptVersion":"everwell-analysis-v3-classification","labelPromptVersion":"everwell-analysis-v2-labels","classificationPolicyVersion":"id-complete-v2-split","classificationConfigVersion":"classification-config-v2-split","classificationMaxAttempts":3,"labelPolicyVersion":"noun-phrase-v1","labelMaxAttempts":3,"embeddingBatchSize":32,"classificationBatchSize":5,"similarityThreshold":0.78,"minClusterRespondents":2,"maxThemes":20,"maxUnitsPerResponse":8,"maxUnitChars":1500,"maxResponseChars":6000,"maxDiscoveryClusters":200,"sampleUnitsPerCluster":8,"requestTimeoutMs":240000,"algorithm":"sentence-centroid-cosine-v1"}`.

Precision/recall here are **micro-averaged theme metrics**, not overall sentiment or the macro average. Full per-theme baseline metrics remain in RESULTS.md and the referenced scored JSON. 3/3 trial slots allocated; 2 experimental live runs measured. Unexecuted previews have no assigned counts or scores. Executed trials explicitly reuse saved classifications outside the changed cohort.

| Trial | Algorithm version | Classification contract/prompt | Micro precision | Micro recall | Sentiment accuracy | State |
| --- | --- | --- | --- | --- | --- | --- |
| baseline | sentence-centroid-cosine-v1 | everwell-analysis-v3-classification | 100.00% | 98.25% | 72.67% | User-confirmed live baseline |
| C01 | sentence-centroid-cosine-v2-label-merge | everwell-analysis-v4-label-merge | not measured | not measured | not measured | stopped-too-slow-unmeasured; not promoted |
| C02 | sentence-centroid-cosine-v1 | everwell-analysis-v5-candidate-review | 100.00% | 100.00% | 72.67% | retained-evaluation-only; not promoted |
| C03 | sentence-centroid-cosine-v1 | everwell-analysis-v6-feature-sentiment | 100.00% | 100.00% | 73.00% | retained-evaluation-only; not promoted |

## C01

Merge retained clusters with exactly identical label AND description; excluded clusters stay separate.

Intended exact parameters: `{"provider":"ollama","model":"qwen2.5:7b-instruct","embeddingModel":"nomic-embed-text","dimensions":768,"ollamaBaseUrl":"http://localhost:11434","providerProtocolVersion":"ollama-json-schema-v1","ollamaOptions":{"temperature":0,"seed":42,"num_ctx":8192,"num_predict":4096},"verificationVersion":"verification-v1","securityVersion":"untrusted-json-v2","promptVersion":"everwell-analysis-v4-label-merge","labelPromptVersion":"everwell-analysis-v2-labels","classificationPolicyVersion":"id-complete-v2-split","classificationConfigVersion":"classification-config-v3-label-merge","classificationMaxAttempts":3,"labelPolicyVersion":"noun-phrase-v1","labelMaxAttempts":3,"embeddingBatchSize":32,"classificationBatchSize":5,"similarityThreshold":0.78,"minClusterRespondents":2,"maxThemes":20,"maxUnitsPerResponse":8,"maxUnitChars":1500,"maxResponseChars":6000,"maxDiscoveryClusters":200,"sampleUnitsPerCluster":8,"requestTimeoutMs":240000,"algorithm":"sentence-centroid-cosine-v2-label-merge"}`.

After a full live run and confirmed alignment: improve micro F1 without reducing any category precision/recall or overall sentiment accuracy; otherwise revert the active experimental change. No threshold tuning.

Preview: evaluation/experiments/C01-identical-label-merge/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-preview.json. Changed clusters require explicit mapping confirmation before execution/scoring; unchanged clusters retain their reviewed mapping. The baseline remains default and unchanged. No threshold, truth, RLS, queue or existing validator changes.

## C02

Approved candidate-omission second pass; add only source-verified missing memberships.

Intended exact parameters: `{"provider":"ollama","model":"qwen2.5:7b-instruct","embeddingModel":"nomic-embed-text","dimensions":768,"ollamaBaseUrl":"http://localhost:11434","providerProtocolVersion":"ollama-json-schema-v1","ollamaOptions":{"temperature":0,"seed":42,"num_ctx":8192,"num_predict":4096},"verificationVersion":"verification-v1","securityVersion":"untrusted-json-v2","promptVersion":"everwell-analysis-v5-candidate-review","labelPromptVersion":"everwell-analysis-v2-labels","classificationPolicyVersion":"id-complete-v2-split","classificationConfigVersion":"classification-config-c02-v2-candidate-scope","classificationMaxAttempts":3,"labelPolicyVersion":"noun-phrase-v1","labelMaxAttempts":3,"embeddingBatchSize":32,"classificationBatchSize":5,"similarityThreshold":0.78,"minClusterRespondents":2,"maxThemes":20,"maxUnitsPerResponse":8,"maxUnitChars":1500,"maxResponseChars":6000,"maxDiscoveryClusters":200,"sampleUnitsPerCluster":8,"requestTimeoutMs":240000,"algorithm":"sentence-centroid-cosine-v1"}`.

Strict target improvement without any category precision/recall or per-category sentiment regression. Otherwise discard trial output from subsequent trials; production defaults unchanged.

Preview: evaluation/experiments/C02/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-analysis.json. Changed clusters require explicit mapping confirmation before execution/scoring; unchanged clusters retain their reviewed mapping. The baseline remains default and unchanged. No threshold, truth, RLS, queue or existing validator changes.

## C03

Feature-request few-shot sentiment prompt; preserve all memberships/evidence.

Intended exact parameters: `{"provider":"ollama","model":"qwen2.5:7b-instruct","embeddingModel":"nomic-embed-text","dimensions":768,"ollamaBaseUrl":"http://localhost:11434","providerProtocolVersion":"ollama-json-schema-v1","ollamaOptions":{"temperature":0,"seed":42,"num_ctx":8192,"num_predict":4096},"verificationVersion":"verification-v1","securityVersion":"untrusted-json-v2","promptVersion":"everwell-analysis-v6-feature-sentiment","labelPromptVersion":"everwell-analysis-v2-labels","classificationPolicyVersion":"id-complete-v2-split","classificationConfigVersion":"classification-config-c03-v1","classificationMaxAttempts":3,"labelPolicyVersion":"noun-phrase-v1","labelMaxAttempts":3,"embeddingBatchSize":32,"classificationBatchSize":5,"similarityThreshold":0.78,"minClusterRespondents":2,"maxThemes":20,"maxUnitsPerResponse":8,"maxUnitChars":1500,"maxResponseChars":6000,"maxDiscoveryClusters":200,"sampleUnitsPerCluster":8,"requestTimeoutMs":240000,"algorithm":"sentence-centroid-cosine-v1"}`.

Strict target improvement without any category precision/recall or per-category sentiment regression. Otherwise discard trial output from subsequent trials; production defaults unchanged.

Preview: evaluation/experiments/C03/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-analysis.json. Changed clusters require explicit mapping confirmation before execution/scoring; unchanged clusters retain their reviewed mapping. The baseline remains default and unchanged. No threshold, truth, RLS, queue or existing validator changes.

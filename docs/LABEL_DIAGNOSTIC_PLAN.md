# Step 2 label diagnostic and approval proposal

This records a private-output diagnosis, **not a benchmark**, followed by the user's approval of Proposal A. The diagnosis below used the original prompt; Proposal A is now implemented as `everwell-analysis-v2-labels`. Alternative B is **not approved or applied**. Truth, thresholds, clustering, RLS, queue, the `safeThemeText` safety check and source/publication verification are unchanged. Steps 3–8 remain outside scope.

## Fixed twenty-row selection

The diagnostic uses these original CSV-order IDs, frozen before inference:

```text
r-001 r-002 r-003 r-008 r-015 r-074 r-121 r-122 r-127 r-147
r-220 r-221 r-222 r-225 r-293 r-296 r-297 r-298 r-299 r-300
```

Selection rationale: initial pure/mixed UI, personalisation and pricing examples; all three planted Trust examples; both pure Support examples; all five planted instruction-like rows; an additional mixed UI/Support response. Offline coverage is UI 5, personalisation 5, pricing 4, Trust 3, Support 6; counts overlap. These are selection checks, **not predictions, evaluation scores or a representative sample**. Ground truth is read only to check selection coverage, never sent to the model. Source text is never edited.

The diagnostic runs the existing unit builder, embeddings and clustering with the original configuration. It calls the actual Ollama provider three times, with LLM cache disabled. Only validated embeddings are reused. Every run stops intentionally before classification/statistics if labels pass. It never publishes analysis/recommendations or creates alignment/metrics files.

Configuration: Ollama `qwen2.5:7b-instruct` + `nomic-embed-text`, dimensions 768; prompt `everwell-analysis-v1`; protocol `ollama-json-schema-v1`; algorithm `sentence-centroid-cosine-v1`; temperature 0, seed 42, context 8192, output cap 4096, timeout 120000 ms; embedding batch 32/classification batch 10; cosine 0.78, minimum support 2, maximum themes 20. The private file retains full configuration, actual model digests and hardware.

## Private capture

```powershell
node scripts/diagnose-labels.js
```

Captures go under `evaluation/diagnostics/DIAGNOSTIC-ONLY-ollama-<model>-20-<UTC>.json`. This directory is excluded from **both Git and Docker build context**. It is never served by application routes or included in results/exports. Stdout contains status/path only, not raw model output. The file contains each attempt's raw HTTP response, original model JSON, every label/description/keep flag, exact prompt/instructions/schema, active validator pattern/match text/offset/field, first production rejection, model/version and duration.

The diagnostic calls the actual `validateLabels` and introspects the actual `safeThemeText` regex instead of using a changed verifier. A check fails if its trace disagrees with the active function. Schema/coverage/numerical failures remain distinct from lexical rejections. Raw text stays in the ignored diagnostic file; the requested rejected-output table is a user-facing diagnostic review, not an app result or benchmark artifact.

## Proposal A — approved and implemented

Observed diagnostic, 8 December 2026: three real local-model attempts completed in **262.1049556 seconds**. Six successful HTTP responses (version, model metadata, one embedding batch, three label chats), no HTTP failures. Every attempt rejected the same candidate `t2`, marked `keep:false`; the first blocked match was the instruction-topic phrase in its label at offset zero. Attempt one also had an independently blocked phrase in its description at offset 24; production short-circuits on the label first. Other returned candidate rows had no theme-text violations. Human diagnostic verdict for all three: **(b) neutral descriptive text flagged lexically**, rather than a direct instruction or unsupported business conclusion. No claim of general live-model injection resistance is made.

The active `validateLabels` checks theme text for every row before the engine filters `keep:false`. This explains why marking the candidate for exclusion did not prevent the whole batch from failing. Exact raw labels/descriptions, offsets and differing second/third attempt prose remain in the ignored diagnostic JSON, not a benchmark report. The raw-output file is `evaluation/diagnostics/DIAGNOSTIC-ONLY-ollama-qwen2.5_7b-instruct-20-20261208T111020681Z.json`.

This diagnoses the twenty-row case. It strongly suggests a failure mechanism for the earlier 300-row attempt, but that attempt did not retain raw label text, so identical offending prose cannot be asserted retrospectively. No scores, alignment, production results, validator edits or fixes were generated.

The safety validator and all publication/evidence safeguards remain intact. New prompt version: **`everwell-analysis-v2-labels`**. No changes to clustering/thresholds or supplied source data. New style constraints strengthen the label contract; they do not exempt discarded text from the existing safety check.

1. Require labels to be short noun phrases of at most six words and 64 characters. No digits/percentages, imperatives, should/recommend wording, causal claims or invented company facts. Add corresponding label-schema length and label-validation checks after approval.
2. Require a short factual topic description of at most 160 characters. Keep it required in this minimal patch: currently optional/empty descriptions would require changing downstream verification contracts, which is unnecessary for this failure.
3. For instruction-only/junk/irrelevant clusters, require the fixed safe pair **label `Excluded content`, description `Non-survey content.`, `keep:false`**. Do not restate protected instruction phrases in output text. IDs must still match the original candidate set exactly.
4. Add three explicitly illustrative, non-ground-truth examples: `Navigation friction` / `Feedback about navigation effort.`; `Feature requests` / `Requests concerning product capabilities.`; and the excluded-content pair above. Examples must not supply planted category names or respondent IDs, and must never appear as invented source evidence.
5. On label rejection, give bounded retry feedback identifying the rejected field/rule/theme and previous text. Place raw rejected text inside the existing escaped untrusted-data block; only fixed backend error codes/instructions belong in the system prompt. Keep temperature 0/seed 42 and at most three label attempts, without changing queue policy or creating nested unbounded retries. Include feedback in cache identity and recorded diagnostic metadata.
6. New tests must enforce word/length limits, excluded placeholders, exact IDs, nonnumeric/noncausal output, untrusted retry feedback, bounded retries and unchanged quote/injection rejection. Run all existing tests, rerun this exact twenty-row diagnostic, then the complete 300-row live run only if labels pass.

The implementation adds `src/analysis/labels.js`, a 64-character/six-word label cap, required 160-character factual descriptions, fixed discard wording, three illustrative examples and field/rule-specific feedback. Previous output stays in the escaped untrusted-data block. Successful feedback requests have distinct cache identities plus a validated-resolution index for reuse; rejected claims are never cached as accepted labels. Three exhausted semantic attempts fail terminally to prevent an evaluator/worker loop multiplying those retries. Existing transport/job retry behavior is unchanged.

The diagnostic runs one bounded v2 label stage (one to three real calls), rather than nesting three outer diagnostic loops around it. Accepted labels intentionally stop before classification/statistics. Legacy v1 jobs keep their original schema/prompt contract; old analyses/results are preserved. This aims to avoid restating a rejected phrase while preserving the guard, not to guarantee model quality. No example source quotes, numerical model claims or planted labels are introduced.

Approved live diagnostic rerun, 8 December 2026: **labels passed on the first real model call**, elapsed **110.6528166 seconds**, four HTTP requests (version, tags, one embedding batch, one label chat). It used the identical fixed twenty-row subset. Six candidate rows were returned, including the excluded candidate with exactly the approved neutral placeholder and `keep:false`. Classification/statistics were intentionally not run; there are no diagnostic precision/recall or sentiment scores. Raw output remains ignored/private in `evaluation/diagnostics/DIAGNOSTIC-ONLY-ollama-qwen2.5_7b-instruct-20-20261208T112421951Z.json`.

The approved 300-row rerun then started at 11:26:29 UTC (16:26:29 Asia/Karachi), using unchanged inference/clustering/classification parameters except the approved v2 label prompt/schema/policy. Status: `evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-20261208T112629237Z-status.json`. The label stage accepted its first response after approximately 77.5 seconds. Final completion and any alignment gate are reported in the local-evaluation report; label acceptance alone is not a completed benchmark.

Final result: the label fix passed, but classification blocked the full run. One classification request timed out; two responses failed exact respondent-coverage validation. Elapsed **309.8709276 seconds**, seven HTTP requests (six successes, one transport failure). No analysis/alignment/metrics published; scoring remains unavailable. No classification or validator fix was applied. See [LOCAL_EVALUATION.md](LOCAL_EVALUATION.md) for the complete result and changed-file summary.

## Alternative B — not recommended as the first change

If false positives remain after the prompt-only approach and the user explicitly approves a validator change, a specific alternative is to scope the **label-stage** `safeThemeText` check to entries with `keep:true`, while still applying schema, full/exact IDs and nonnumerical checks to every entry. `safeThemeText` itself, source/quote/classification verification and publication checks remain unchanged. Discarded raw text could remain in the private tenant LLM cache, but must never reach final theme results, UI or exports. This broadens acceptance of discarded text and needs separate approval; it is not bundled into Proposal A.

Required positive case: a neutral instruction-topic label with `keep:false` is accepted for discard and absent from final results. Negative cases: identical text with `keep:true` still fails; retained instructions/business claims/demographic claims still fail; malformed schema, duplicate/invented IDs and numerical claims fail even on discarded entries; fabricated/mismatched quotes and source references still fail. All existing adversarial and fabricated-evidence regressions must continue to pass. An integration test must prove discarded text cannot leak into results or exports.

No alternative is applied automatically. Approval for Proposal A does **not** authorize Alternative B.

## File scope and verification

New: `scripts/diagnose-labels.js`, `scripts/lib/label-diagnostic.js`, `tests/label-diagnostic.test.js`, this document. Updated: `.gitignore`, `.dockerignore` to protect private captures. No production code edited during diagnosis. Existing working-tree changes from steps 1–2 remain untouched. No commits or pushes.

Focused tests: nine added cases cover fixed subset/coverage, exact validator trace, neutral versus genuine-claim examples, first-failure ordering, raw attempt capture, no classification/statistics, and Git/Docker exclusion. Run all tests using `node --test --test-concurrency=1 tests/*.test.js`. Live diagnostic observations are separate from mocked software-test outcomes. Docker boot, browser visuals, native PostgreSQL concurrency and benchmark quality remain unverified.

Full regression after diagnosis: **277 passed, 0 failed, 0 skipped**. After approved Proposal A: **288 passed, 0 failed, 0 skipped**, including existing injection/fabricated-evidence suites and eleven added label-policy tests. Focused policy/diagnostic/analysis/provider run: **70 passed**. Live reruns are recorded separately; passing software tests do not imply a passed model benchmark.

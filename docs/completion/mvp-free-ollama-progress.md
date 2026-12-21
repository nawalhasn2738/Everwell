# Free Ollama MVP phased execution

Updated: 19 December 2026, Asia/Karachi. Work continues in the existing Express/EJS/PostgreSQL architecture. **MVP acceptance is not complete.** Historical records are preserved. No paid API/credits, provider migration, external deployment, Docker installation, commit or push occurred. No hosted migration, role change, credential rotation, destructive reset or cleanup was performed; older-target logins were not contacted or re-enabled. Embedded test suites create/migrate their own temporary databases; those are not hosted migrations.

## Phase 1: local activation

Already passed in `ollama-activation-results.md`; repeated inference/setup was unnecessary. Presence-only inspection confirmed the private configuration still selects Qwen `qwen2.5:7b-instruct`, Nomic `nomic-embed-text:latest`, 768 dimensions, and classification batch one. Existing migration 007 already supports these vectors. Web/worker use restricted roles, and historical analysis snapshots retain their providers. No paid fallback was introduced. The actual-model run, strict provenance/count verification and native RLS/queue checks remain distinct evidence.

## Phase 2: additional actual application checks

New runner `scripts/mvp-local-qa.js` uses the real Express app, PostgreSQL sessions, disposable QA branch `br-quiet-lab-bifm2056` / database `neondb`, and separate existing app/worker roles. It reuses the verified four-row live analysis `f4c7cf65-5459-4f9b-8eb8-cf751fa635df`; no model fixture was substituted for that analysis. Nine saved checks passed:

1. Completed live Ollama results render.
2. Identical analysis submission reuses its immutable run.
3. Duplicate recommendation submission reuses its run.
4. Actual recommendation queue processing, persistence and display complete.
5. Four-row low sample suppresses recommendations with existing thresholds unchanged.
6. Verified JSON and CSV exports pass.
7. Foreign-company results, exports and recommendations deny access.
8. Viewer recommendation writes are denied.
9. A CSV containing an empty required response cannot enqueue analysis.

Recommendation run `67b40287-64a7-4d5a-9fa3-174ed62b2cd6` completed all 36 rule evaluations and correctly produced **zero** recommendations. This does not prove live positive recommendation generation above the ten-respondent threshold. Existing embedded fixtures exercise positive evidence-backed recommendations; that is separate from live-model evidence. One progress message counted ten checks; the saved ledger contains nine.

Evidence: ignored `tmp/mvp-phase2-results.json`, temporary `everwell-mvp-phase2.log`. Malformed output, exact source evidence rejection, unavailable models, bounded timeout/retry recovery and atomic publication remain covered by existing Ollama/worker regressions. The prior actual missing-model HTTP 404 check is preserved. No fault injection was performed against a persistent production job.

### Mixed-sentiment discovery and proposed correction

A new two-row real-model case supplied negative navigation and positive support feedback in each response. The original policy completed a verified analysis but returned negative / `mixed=false` for both. The test correctly failed its semantic assertion. Structural/source/count verification passing is not semantic correctness. Before-fix analysis: `6a4c65bd-27a7-48f3-96dd-e81776ac5a93`; ledger preserved in ignored `tmp/ollama-mixed-before-fix.json`.

The correction explicitly separates whole-response sentiment from candidate-theme sentiment. It does not invent a missing support theme or change evidence/count validators. `classification-config-v3-mixed-scope` selects new wording; historical v2 snapshots keep original instructions. New instructions and policy identity separate cache keys. `tests/ollama.test.js` checks both new and historical routing. The same case is rerun with actual Ollama; its outcome is recorded in the closeout below. A passing repeated case is in-sample recovery, not a held-out sentiment acceptance pass.

**Live correction passed:** analysis `2bea4e3a-1856-449d-86b3-50dbf886c62a`, 181.15 seconds, four actual local model calls. Both respondents were classified neutral with `mixed=true` (mixed count two), with verified source evidence/counts and 768-dimensional persistence. Prior failed semantic output was preserved rather than overwritten. Regression uncovered that the evaluation CLI's legacy compatibility helper stripped policy version even after interpretation semantics changed; it now permits v1 replay only into the historical orchestration-only v2 policy. Historical replay tests explicitly retain v2, and a new test rejects v3 replay. This prevents silently re-labelling older accepted classifications as the new correction.

The first mixed-case harness upload failed safely with HTTP 400 because its generated CSV did not quote a comma. The runner was corrected to quote/escape text cells; no application parser relaxation was made.

## Phase 3: approved 1,000-row attempt and quality review

`scripts/verify-ollama.js --allow-write --benchmark` submitted the prepared full 1,000-row synthetic input through actual upload, mapping, queue and worker. It preserved all respondents; 40 distinct text inputs were embedded, reflecting the disclosed repeated-text workload. A five-minute **operator-selected measurement budget**, not a hardware crash or user-approved smaller dataset, bounded this attempt. It is not a successful full benchmark and is not a proven maximum feasible runtime.

- Survey: `2e6d00b5-6112-4829-b2e6-aea63e7db42b`.
- Analysis: `c76d9b83-c7b3-45c7-83a9-33e588e7bbe0`.
- Job: `724d16fd-4679-4c74-8a9b-d15a70018d16`.
- Terminal elapsed time: **304.865 seconds**; analysis failed at sentiment stage, progress 55, no completed analysis/export published.
- Actual model calls: four attempts, three successful and one aborted at the remaining time budget.
- Embeddings: 32 + 8 vectors, all 768 dimensions; model HTTP time 3.961 seconds; **10.10 distinct embedding vectors/second** excluding DB/cache overhead. This is not 1,000-respondent end-to-end throughput.
- Qwen theme labels: completed in 136.279 seconds, 183 generated tokens. The subsequent classification request was aborted after 65.811 seconds when the total budget expired.
- Node sampled peak RSS: 143,695,872 bytes (about 137 MiB).
- Original sampler measured only `ollama*` processes, peaking at 95,129,600 bytes. It omitted `llama-server`, so **model/total peak memory was not measured**. The sampler now includes both patterns for future benchmark runs; do not reinterpret the old metric as model memory. A later mixed-run point-in-time sample showed about 5.45 GiB across model runners and Ollama processes, not a benchmark peak.

The failure ledger's original `timedOut=false` referred to the provider's own signal, not the additional total-budget signal. Actual recorded duration and budget establish the bounded stop. There was no successful classification on this benchmark attempt and no partial score. Raw-source/fixture data and cache rows were retained, not deleted. Results: ignored `tmp/ollama-1000-results.json`; temporary `everwell-mvp-benchmark.log`.

Bottlenecks observed: CPU-only Qwen generation and sequential per-stage SQL/cache transactions, not embedding generation. Batch five had already exceeded the four-minute request bound in the earlier small trial; batch one is the measured safe sequential setting. Worker concurrency was not increased on 16 GB RAM. No model/threshold change or respondent omission was used to fake throughput. A complete measurement still requires a longer bounded run or a separately validated batching/cache optimization with complete respondent/evidence checks. The current five-minute stop leaves that gate open.

The existing reviewed 300-row Ollama artifact was independently re-scored without new inference. Saved analysis hash matched its reviewed alignment. Historical results: **72.67% sentiment accuracy**; theme precision **100%**, recall **98.2456%** (336 TP, zero FP, six FN). Negative sentiment: 207/289 correct (71.63%); neutral 8/8 and positive 3/3 are tiny samples. These are repetitive in-sample results, not current-policy held-out scores. The approved overall >=85% target is failed by this historical result; >=80% per adequately sampled category remains unestablished. Sample adequacy is not operationally agreed, and no threshold was changed. Re-scoring evidence: ignored `tmp/mvp-quality-review.json`.

## Phase 4: targeted functional corrections

Changes preserve schema, RLS, core statistics, queue fencing and evidence validators:

- `src/ingestion/config.js`: rejects reserved `overall` / `Unknown` scope names, case variants, and whitespace-padded names. Existing immutable survey settings are not rewritten. Configuration regressions cover the collision.
- `src/repositories/analyses.js`, `src/routes/analyses.js`, `src/views/analyses.ejs`: tenant-scoped latest **completed per survey** navigation, ordered by created timestamp then ID; newer queued/failed runs do not replace completed results. Missing/foreign surveys return 404. HTTP integration covers incomplete, completed, newer queued/failed and foreign cases. Tie-break order is explicit SQL; a dedicated same-timestamp live fixture was not created.
- `src/views/partials/recommendation-results.ejs`: separate Evidence-backed gap comparisons from Coverage and uncertainty. Substantive display requires supported certainty, context and evidence. Each gap links the saved source context and original responses. Existing backend gap objects/thresholds remain unchanged. Template tests cover grouping and escaped untrusted context.
- `src/views/analysis.ejs`: immutable saved questionnaire/context and allowlisted run settings are visible from source links. No credentials or arbitrary config are rendered. Historical missing model digests/server versions are explicitly disclosed, not invented or backfilled. Capturing model digests at enqueue and verifying worker identity remain reproducibility work.
- `src/routes/application.js`, `src/views/partials/header.ejs`: enforce the already approved Viewer boundary. Foundation Documents/Jobs reads now return 403 for Viewer and links are absent, while result/verbatim/export navigation stays available. Permission tests now assert this accepted contract rather than historical broader reads.
- `scripts/verify-mvp-http.js`: actual HTTP screen/route acceptance against current-code QA server. `scripts/mvp-local-qa.js --serve-only` starts that QA server without repeating setup or passed checks.

Actual HTTP checks passed across questionnaire, upload, mapping, validation, analysis, results, verbatims and recommendations; latest-completed redirect passed, Viewer restricted reads returned 403, and foreign latest results returned 404. This is eleven HTTP check entries, not browser/visual evidence. Ledger: ignored `tmp/mvp-http-results.json`.

Browser automation could not start: two runtime readiness attempts returned `failed to write kernel assets: The system cannot find the path specified. (os error 3)`. No page was driven, screenshot taken or browser download validated. The [Browser SKILL.md](C:/Users/khapl/.codex/plugins/cache/openai-bundled/browser/26.825.41651/skills/control-in-app-browser/SKILL.md) instructs “Do not use external MCP browser-control tools, separate browser automation servers, or other browser skills for this surface.” Its troubleshooting instructions require reporting the unavailable browser rather than a control workaround. Therefore HTTP tests are not promoted to browser passes. A refreshed/repaired browser session is required for the six-screen browser gate.

## Tests and current acceptance boundary

Before the mixed-scope correction: focused tests **44/44 passed**; full isolated regression **423 passed, one skipped, zero failed (424 total)**; build passed. The native-only skip is expected in the empty-dotenv regression lane. Existing native 21/21 evidence was not pointlessly rerun. The full suite/build are repeated after the actual prompt correction; final values appear below once complete.

Remaining release gates: completed full 1,000-row measurement; measured total peak model memory; held-out sentiment acceptance and adequate category samples; positive live recommendation coverage above thresholds; browser/visual/download/accessibility QA; full deployment/runtime/HTTPS validation; and complete model identity metadata. The small integration and new functional fixes do not close those gates. Vercel remains the final phase and was not initiated.

Documentation updates: README now prioritizes the existing no-Docker Windows/Neon/Ollama setup, warns against plain hosted `npm test`, and records incomplete acceptance. QA criteria matrix, roadmap, testing record and active setup link to this current delta while preserving older history.

## Final candidate checks and handoff

After the mixed-scope policy and legacy replay correction, final isolated `npm test` exited **0**: **426 total, 425 passed, zero failed, one native-only skip**, duration 31,503.4436 ms. Final `npm run build` exited **0**: **126 JavaScript modules, 20 EJS templates, Neon policy/function types**. `git diff --check` passed (only Git's existing line-ending warning for `.gitignore`). Intermediate regression had one failing legacy-replay test; that exposed the compatibility defect described above and was fixed without relaxing source/coverage assertions. Policy-focused tests then passed 52/52 before the final full run. The fixture correction and integrity/hash guard remain unchanged.

The updated local web/worker and QA-only HTTP server were restarted after final checks. Production queue preflight found zero claimable jobs and zero non-local analysis jobs. Main local app is http://localhost:3000 ; isolated QA app is http://127.0.0.1:3001 . These are local services, not a Vercel deployment. Existing root configuration remains Ollama/batch-one; new analyses snapshot the v3 mixed-scope policy, whereas retries preserve historical configuration.

Task-specific implementation inventory (earlier unrelated Neon edits in the working tree were preserved):

- Analysis/policy: `src/analysis/config.js`, `classification.js`, `classify-responses.js`, `scripts/lib/classification-resume.js`.
- Functional/permission fixes: `src/ingestion/config.js`, `src/repositories/analyses.js`, `src/routes/analyses.js`, `src/routes/application.js`, `src/views/analyses.ejs`, `analysis.ejs`, `partials/header.ejs`, `partials/recommendation-results.ejs`.
- Execution tools: extended `scripts/verify-ollama.js`; new `scripts/mvp-local-qa.js` and `scripts/verify-mvp-http.js`.
- Regression changes: `tests/ingestion.test.js`, `frontend-http.test.js`, `frontend.test.js`, `permissions.test.js`, `ollama.test.js`, `local-evaluation.test.js`, `classification-split.test.js`. Replay-specific tests now explicitly exercise their historical v2 configuration; new tests reject v3 legacy replay.
- Documentation: README, `docs/OLLAMA_SETUP.md`, `docs/TESTING.md`, completion QA matrix/roadmap, and this report. Generated runtime evidence remains ignored under `tmp`; benchmark input fixtures were preserved.

Next focused actions: restore the supported browser runtime and execute the six-screen visual/keyboard/download cases; validate an optimization or longer explicit runtime allocation for the complete unchanged 1,000-row workload with full process-tree peak memory; obtain adequately sampled held-out sentiment evidence without tuning its labels/thresholds; and exercise positive live recommendations above existing thresholds. Capture model digests for future snapshots before claiming full reproducibility. Until those close, keep MVP/release status incomplete and do not deploy.

## Continuation without browser QA ? 19 December 2026

Further implementation and live QA are tracked in [mvp-acceptance-continuation.md](mvp-acceptance-continuation.md). A positive live recommendation and low-sample control passed on restricted disposable QA. New opt-in exact-input reuse, model provenance and a versioned candidate-schema constraint have regression coverage. Full benchmark and reserve sentiment evaluation status must be read from that report; no browser gate is closed. Earlier dated results above remain historical.

Final continuation outcomes: the full 1,000-row analysis completed in 3,226.542 seconds with 1,000 original respondent IDs/raw texts verified; initial harness post-publication failure and later fresh-login JSON/CSV recovery are distinguished in the linked report. The untouched reserve classifier protocol completed 30/30 in 1,068.627 seconds, but category groups of ten and unresolved personalisation/domain-label limits do not close sentiment acceptance. Full software suite: 432 passed, one native-only skip; build 134 modules/20 templates. Browser and deployment gates remain open.

## Permanent browser QA follow-up (20 December 2026)

Permanent repository Playwright/Chromium browser QA now has genuine six-screen evidence at both viewport sizes: 30 passed, zero failed, two deliberate duplicate-write skips. [Browser report and artifacts](playwright-browser-qa-report.md). No expensive inference, hosted setup, account/role change, commit, push or deployment occurred in that phase; the existing model-quality caveats remain.

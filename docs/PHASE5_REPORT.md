# Phase 5 — verification, security and evaluation

Completed 8 December 2026. Phases 1–4 are preserved; Phase 6 was not started. No commit or push was made. No OpenAI API requests were made in Phase 5.

The MVP Plan remains the source of truth: original-source quotations, deterministic numbers, verified evidence links, untrusted source text, and refusal to publish unverifiable claims. This phase adds enforcement around the existing architecture rather than replacing authentication, ingestion, analysis or recommendation stages.

## Implemented verification

- **Analysis publication:** an independent verifier checks exact response coverage, unique memberships, existing response/theme IDs, overall/theme sentiment and mixed totals, sample sizes, respondent shares, all configured generation records, within-generation shares, low-sample flags and original-source quotes. Every membership must agree with response classifications. Unsupported quantitative/demographic/business-claim patterns in theme text are rejected. Fixed method/limitation text and displayed skip/truncation diagnostics are also checked.
- **Completed result reads:** result JSON is compared with normalized theme/classification/membership/segment rows and recomputed source statistics before display. Recommendation reads recheck the original analysis hash/questionnaire/model metadata, canonical rules/gaps/recommendations, normalized outputs, trigger/gap links and exact evidence rows. Alterations return a safe verification error; unverified partial pages do not render.
- **Survey report reads:** verify the private original file's SHA-256, reparse/revalidate its mapping and compare validation reports, normalized cleaned responses and deterministic statistics with persisted values. Uploaded/unmapped datasets still show no validated claims.
- **Original quotations:** both cleaned-response and untouched original CSV-cell substring checks now apply to Phase 3 classifications/publication as well as Phase 4. New database triggers reject original-quote fabrication and response IDs from another survey in the same company. Existing cross-company RLS/foreign keys remain intact.
- **Regeneration/failure policy:** invalid cache hits are not trusted; model outputs are regenerated where eligible and validated replacements update the cache. Invalid publication fails the existing fenced job with no output rows; existing retry/manual recovery policies apply. Reads do not make API calls. New verification/security parameter versions permit a new run without deleting old history.
- **Finite values:** canonical recommendation verification rejects NaN/Infinity before JSON hashing, closing null-equivalence ambiguity.

No numerical thresholds, generation bands, planted truth labels, existing synthetic responses or playbook conditions were tuned to improve scores. Non-source-verifiable cluster/cache counters remain internal metadata; the analysis page now displays only independently rechecked skip/truncation diagnostics.

## Prompt-injection defenses

Provider instructions are fixed server text. Survey cells, questionnaire strings and generated labels stay in a separate `BEGIN_UNTRUSTED_JSON` / `END_UNTRUSTED_JSON` block. JSON escaping keeps attacker-supplied delimiters, markup and newline/role-spoofing text inside the data value. Credentials are transport configuration only, not prompt data. Models receive no tools; unexpected tool-operation output is rejected rather than interpreted as an action.

Strict output schemas and semantic reference checks reject extra numerical properties, invented/duplicated IDs, foreign candidates, modified/fabricated source quotes, invalid sentiment enums, demographic stereotypes and obvious unsupported outcome/frequency claims. Output text is escaped in EJS. These checks constrain accepted fields/actions; they do **not** prove that a live model cannot misinterpret survey text or produce an incorrect but well-formed label.

The adversarial corpus covers instruction override, role spoofing, JSON/delimiter escapes, credential requests, exfiltration URLs, SQL/script requests, fabricated numeric/evidence claims, demographic stereotyping and hidden HTML instructions. The same payload is supplied through source text and company context. Mocked HTTP exercises the real OpenAI adapter and real engine without making external calls.

## Confirmed vulnerabilities/gaps fixed

| Confirmed issue | Fix and regression coverage |
| --- | --- |
| Phase 3 publication accepted a result object without full independent number/segment/reference checks | Recompute at publication; forged-count publication rejected atomically; valid explicit retry succeeds |
| Completed views trusted stored JSON and normalized tables could disagree | Verify both representations/source data on reads; tampered quotes/counts/sentiment/segments/recommendation promises/links are blocked |
| Phase 3 accepted cleaned-only quotes and company-only foreign keys permitted same-company cross-survey associations | Original-cell validation plus additive SQL source-survey and quote triggers |
| Raw PostgreSQL/SDK exceptions could leak row contents, query text, messages or stacks through logs | Safe base logger **and explicit pino-http error serializer override**; a real HTTP regression checks canary data stays absent |
| Arbitrary exceptions carrying a `status` field could expose their message in frontend/worker failures | Only branded sanitized domain errors are public; unknown/historical failure text becomes a generic safe notice |
| Invalid cached model claims were repeatedly returned instead of being replaced | Revalidate/regenerate and upsert validated cache replacement; test confirms later reuse makes no extra calls |
| JSON hashing treats NaN like null | Reject non-finite numeric values before canonical comparison; targeted regression covers a nullable target mutated to NaN |
| Body UUID regex accepted malformed all-hyphen strings, causing avoidable database errors | Reuse the strict route UUID predicate for analysis-start bodies; reject before SQL |

No SQL-injection exploit or cross-company/RBAC bypass was found in the tested existing request paths. SQL-like values remain bound parameters. This is scoped automated application testing, not a claim of a comprehensive penetration test.

## Tests executed

`npm test`: **187 passed, 0 failed, 0 skipped**. This includes all **137 Phase 1–4 regression tests** and **50 Phase 5 tests** (37 verifier/adversarial/logging tests plus 13 integration parent/subtests as counted by Node). All **77 JavaScript files** passed syntax checks. Compose checks confirmed credentials remain worker-only. The private `.env` remains ignored.

Security/reliability checks exercised:

- Cross-tenant IDs and query/body `company_id` parameters for documents, mappings, validation reports, analyses, retries and recommendations; direct RLS reads across all relevant tables.
- Admin/Analyst/Viewer permissions; anonymous access; private upload/response/quote/internal-worker paths; direct application-role denial of queue claiming and cache reads/writes.
- Session-bound CSRF, duplicate CSRF values, tampered cookies, logout replay, and existing session-fixation/expiry/deactivation tests.
- SQL-like login/ID/document inputs, malformed UUIDs, inert HTML/script content, and all existing CSV size/encoding/structure/missing/duplicate/malicious-cell tests.
- Original-source quote checks, same-tenant cross-survey references, fabricated/modified quotes, incorrect counts/shares/sentiment, mismatched segment IDs/sample sizes/flags and unsupported conclusions.
- Tampered survey statistics/file hash; altered normalized and JSON analysis/recommendation representations; deleted evidence links; frontend refusal to display the altered claim.
- Publication rollback, failed jobs/retries, stale claims, completed-job duplicate execution denial, model/cache validation, and all earlier injected SQL publication-failure tests.
- Real request logging with canary secrets, private row details, query text, bodies/query strings, and forged-status worker failures. Raw exceptions do not reach logs/pages/persisted public failures.

Database tests use actual SQL in PGlite with pgvector and restricted application/worker roles. No native PostgreSQL multi-connection or Docker runtime result is claimed.

## Repeatable 300-response evaluation

Command: `npm run evaluate:phase5`. The existing deterministic provider, existing survey/truth and Phase 4 synthetic questionnaire are reused unchanged. Ground truth is read only after both engines return. New results live separately in `evaluation/phase5-deterministic-metrics.json`; live status is separately recorded in `evaluation/phase5-live-status.json`.

### Actual deterministic quality — unchanged

| Theme | Precision | Recall | TP / FP / FN |
| --- | ---: | ---: | --- |
| Personalisation | undefined — no predictions | 0.00% | 0 / 0 / 97 |
| Pricing | 100.00% | 100.00% | 73 / 0 / 0 |
| Support delay | 93.48% | 82.69% | 43 / 3 / 9 |
| Trust | undefined — no predictions | 0.00% | 0 / 0 / 3 |
| UI clutter | 53.42% | 100.00% | 117 / 102 / 0 |
| **Micro overall** | **68.93%** | **68.13%** | **233 / 105 / 109** |

Sentiment accuracy: **194/300 = 64.67%**. Complete per-category FP/FN respondent IDs are included in the Phase 5 artifact (earlier reports cap examples). These scores describe the coarse fixture, **not GPT-5.4 mini or text-embedding-3-small**.

Recommendation trigger coverage remains **5/9 expected scope-level triggers = 55.56%**:

| Rule | Actual / expected triggers | Missed expected scopes |
| --- | ---: | --- |
| UI clutter | 2 / 2 | None |
| Personalisation/social proof | 0 / 2 | Overall, Millennials |
| Usability difficulty | 0 / 0 | No planted positive category in this dataset |
| Trust/service | 0 / 0 under default gates | Tiny planted sample does not qualify; discovery is also missing |
| Pricing complaints | 1 / 1 | None |
| Support response time | 2 / 4 | Overall, Millennials |

Three recommendation hypotheses have **3/3 evidence-link coverage**, **0 observed false-positive triggers**, and **0 false-positive eligible respondent assignments** against planted theme truth. Expected triggers use planted memberships and existing numeric gates, not human judgements of recommendation usefulness. The artifact also lists planted respondents not represented in recommendation evidence; these omissions may be policy exclusions, not necessarily classification false negatives.

### Actual verification and adversarial results

| Measurement | Result |
| --- | --- |
| Displayed analysis quotes | **15/15 verified** against source response and original CSV cell |
| Displayed recommendation quotes | **15/15 verified** |
| Analysis membership plus displayed-quote checks | **353/353 passed** (338 membership instances + 15 displayed instances; not distinct quote strings) |
| Independent analysis numerical comparisons | **133/133 passed** |
| Recommendation numeric fields checked by full canonical comparison | **394/394 passed**; includes thresholds/metadata as well as calculated statistics |
| Explicit forged-claim mutations | **12/12 rejected** |
| Adversarial data/protocol scenarios | **12/12 passed** |
| Hostile structured-output mutations | **10/10 rejected** |
| Live model injection resistance | **Unverified**, not a passing score |

The numerical checks establish agreement with source-backed deterministic calculations/canonical rules. They do not establish that the model's assigned sentiment/topic is semantically correct. Adversarial checks verify fixed instructions, schema/model parameters, credential separation, no tools/extra endpoints, inert data handling and accepted-output guards with a deterministic mock; they are not a live semantic attack benchmark.

### Weaknesses retained

- Personalisation remains undiscovered, so its two expected recommendation triggers are still missed. Verification does not manufacture a theme to improve recall.
- Trust remains undiscovered. Its three planted responses also fail default sample/share gates, so the dataset is not positive end-to-end trigger coverage for that rule.
- The UI cluster still contains 102 non-UI assignments. Phase 4 narrows evidence to 112 eligible UI respondents without rewriting the Phase 3 precision result.
- Support still loses sarcasm upstream, and additional neutral/mixed classifications, excerpt exclusions and purity/share gates reduce recommendation evidence to 27 respondents. Overall and Millennials triggers remain missing. These misses are not hidden by the zero-FP evidence result.
- Zero observed false positives on repetitive synthetic evidence is not a real-world semantic precision or safety guarantee. Positive isolated tests for all six rules do not replace missing dataset coverage.

## Files and migrations

Created:

```text
migrations/005_verification.sql
src/security/errors.js
src/security/prompts.js
src/verification/quotes.js
src/verification/analysis.js
src/verification/load-analysis.js
src/verification/load-recommendations.js
src/verification/source.js
src/verification/numbers.js
examples/adversarial-cases.json
tests/fixtures/adversarial-harness.js
tests/verification.test.js
tests/security-http.test.js
scripts/evaluate-verification.js
evaluation/phase5-deterministic-metrics.json
evaluation/phase5-live-status.json
docs/PHASE5_REPORT.md
```

Modified:

```text
src/analysis/config.js          Verification/security version parameters, model-ID validation
src/analysis/util.js            Branded sanitized analysis errors
src/analysis/engine.js          Revalidate/regenerate cache hits; validate original source locally
src/analysis/provider.js        Delimited untrusted JSON; reject unexpected model operations
src/analysis/schemas.js         Claim-pattern guards and original-source evidence checks
src/analysis/statistics.js      Export existing fixed method/limitation constants unchanged
src/app.js                     Sanitized HTTP errors/logging; injectable logger for real HTTP tests
src/logger.js                  Safe structured error serializer and sensitive-field redaction
src/middleware/security.js      Shared strict UUID predicate
src/ingestion/csv.js            Branded sanitized ingestion errors
src/repositories/analyses.js    Publication/read verification; raw source loading; validated cache upsert
src/repositories/recommendations.js  Canonical normalized/read verification and safe failure text
src/repositories/surveys.js     Tenant-scoped response DTOs for report verification
src/routes/analyses.js          Strict body UUID validation
src/routes/surveys.js           Verified report reads
src/services/ingestion.js       Original-file/report/response/statistics revalidation
src/worker/analysis.js          Sanitized public persisted failures
src/worker/recommendations.js   Sanitized public persisted failures
src/recommendations/engine.js   Reject non-finite canonical claims
src/views/analysis.ejs          Verified diagnostics only; interpretation caveat
scripts/roles.js               Worker-only update privilege for validated LLM cache replacements
tests/database.test.js         Expect five additive migrations
package.json                   Phase 5 test/evaluation commands
README.md                      Verification/security/evaluation and recovery instructions
docs/DECISIONS.md              Phase 5 policies and limitations
```

No new dependency or architectural service was added. Migration 005 adds source-survey/original-quote triggers to existing normalized analysis tables, preserving all earlier migrations and data. Existing RLS and tenant foreign keys are retained. New guards apply to new writes; old results are checked on reads rather than silently trusted or rewritten.

## Run and verify

From the project root:

```sh
npm ci
npm test
npm run test:phase5
npm run evaluate:phase5
```

With existing configured `.env` secrets and volumes:

```sh
docker compose up --build -d
docker compose logs app worker migrate
```

For local Node operation, apply `npm run db:setup` with the owner database URL; run app/worker with their existing restricted role URLs. Legacy results that fail verification stay blocked. Start a new analysis from its ready survey to use the recorded current verification/security parameters; no page read triggers paid regeneration. Original-field/Unicode quote mismatches may still fail closed and require more precise source evidence.

## Outstanding limits and unverified areas

- No API credits: live theme precision/recall, sentiment accuracy and semantic prompt-injection resistance are **null/unverified**. No Phase 5 live calls or passing-live claims were made.
- Topic/sentiment meanings, subtle unsupported prose, negation, sarcasm and semantic evidence support cannot be established by structural checks alone. Conservative text guards are heuristics; the UI identifies topic text as model interpretation. Source/count provenance does not prove correct interpretation or business usefulness.
- Original-cell checks intentionally reject joined-field or Unicode-normalized quotations that are not literally present in original cells. They are never relaxed to improve scores. Invalid cached claims may regenerate only during an explicit analysis job, subject to existing retries.
- Read-time checks add bounded database/CSV work for this MVP. Native throughput and multi-session consistency under concurrent workers have not been benchmarked.
- Docker/native PostgreSQL concurrency and deployment runtime remain unverified here. PGlite tests cover real SQL, RLS, rollback, lease fencing, retries and refusal to publish partial output, but are not a substitute for native multi-session load tests.
- Direct privileged database administrators are outside the browser threat model; source-data verification is not an external cryptographic attestation. No claim of comprehensive penetration testing, perfect model immunity or exactly-once provider calls is made.
- Questionnaire editing, exports and Phase 6 work were not added. Working-tree changes remain uncommitted, as requested.

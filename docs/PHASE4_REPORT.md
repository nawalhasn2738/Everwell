# Phase 4 — gap detection and recommendation engine

Completed 8 December 2026 using deterministic providers and synthetic data. Phases 1–3 are preserved. Phase 5 was not started. No commit or push was performed.

Source of truth: the existing 11-page **Everwell MVP Plan (2-Week Technical-Depth Build)**, particularly page 5's six playbook patterns, evidence thresholds and instruction to label recommendations as hypotheses. The existing phase contracts and versioned questionnaire snapshots remain in use.

## Implemented

- A separate PostgreSQL `recommendation_analysis` job runs against an already completed Phase 3 analysis. It never reruns embeddings/LLM analysis, modifies earlier results, or requires API credits.
- Six explicit configurable rules in `config/playbook.v1.json`: UI clutter, personalisation/social proof, usability difficulty, trust/service, pricing complaints and support response time. Rules are JSON data, snapshotted per run, not model decisions.
- Deterministic overall/generation eligibility checks: discovered topic, matching verified quote, eligible sentiment, sample/count/share/quote thresholds, topic purity and optional unique-top-complaint condition for pricing. Unknown gets no demographic conclusion. Audits retain both triggers and blocked-rule reasons.
- Context comparisons use the source analysis's original questionnaire/version, never the company's newer questionnaire. Supported comparisons distinguish weak concerns, conflicts with declared strengths, exceeded declared complaint targets and needs relating to explicitly unavailable areas. Missing context/observations are coverage or comparison hypotheses, not invented company facts.
- Positive trust/service aligned with a declared strength is not called a deficiency. Every recommendation remains a **hypothesis for leadership to validate**, even where its supporting survey gap is evidence-backed.
- A separate deterministic wording provider renders actionable, rule-specific suggestions. It cannot generate company facts, statistics, unsupported benefits or a generic fallback. This phase has no live LLM wording integration.
- Recommendations retain contributing rule/trigger/gap/theme/source-response references, sample statistics, affected scopes and verified quotes. Shared UI/usability actions and duplicate scopes are merged. Configured conflicts are resolved by stable evidence/context-based priority; rationale components are visible.
- Publication rechecks the completed source hash, original CSV-cell quotes and canonical deterministic output. All rule audits/gaps/recommendations/evidence/status changes publish in one fenced transaction. RLS, composite tenant foreign keys and a database original-quote trigger provide additional safeguards.
- Plain EJS start/status/results/retry flows reuse existing authentication, CSRF and role middleware. Admin/Analyst can generate/retry; Viewer can read their company's published results. Partial or failed output is not displayed.

## Rule and gap policies

Each rule defaults to sample >= **max(10, survey low-sample threshold)**, at least **3 eligible distinct respondents**, share >= **10% of all respondents in the evaluated scope**, at least **2 distinct quote-bearing respondents**, and eligible-topic purity >= **50% of members in each matching theme/scope**. Boundaries are inclusive. All are editable in the versioned JSON. These are unvalidated MVP policies, not statistical significance or impact guarantees.

Complaint patterns require negative theme sentiment. Personalisation needs accept negative/neutral; trust/service values accept positive/neutral. A matching label alone cannot trigger a rule: topic phrases must also occur in eligible source-linked quotes, with explicit negation/instruction exclusions. Shares/counts are recomputed for the narrower eligible evidence and are never copied from a merged cluster total. Pricing must uniquely exceed every other discovered negative theme in the same scope; a tie does not pass.

Structured questionnaire fields are optional:

```json
{
  "areas": {
    "ui_clutter": {
      "expectation": "strong",
      "statement": "The UI is a declared strength.",
      "targetComplaintShare": 0.1
    }
  }
}
```

Use the six rule IDs as area keys; `expectation` is `strong`, `improve` or `not_offered`. Targets are fractions. Context references use exact JSON pointers/values. Free text may be cited when it mentions a topic, but no strength, absence, performance target or causal fact is inferred from it. Comparisons describe **declared** company context and observed survey patterns, not independently verified company facts. No supported theme for an area creates an `unassessed` coverage hypothesis only.

Priority = configured rule weight + rounded eligible-share percentage points + distinct support capped at 50 + 10 points for an explicit context expectation/target. Stable rule/scope tie breaks apply. This is an explainable ordering, not predicted financial value. Duplicate action groups retain all supporting triggers and evidence; configured contradictions retain the higher-priority compatible action.

## Changed files

Created:

```text
config/playbook.v1.json
migrations/004_recommendations.sql
src/recommendations/playbook.js
src/recommendations/evidence.js
src/recommendations/rules.js
src/recommendations/gaps.js
src/recommendations/wording.js
src/recommendations/recommend.js
src/recommendations/engine.js
src/recommendations/evaluation.js
src/repositories/recommendations.js
src/services/recommendations.js
src/worker/recommendations.js
src/routes/recommendations.js
src/views/recommendations.ejs
scripts/evaluate-recommendations.js
examples/company-context.synthetic.json
tests/fixtures/recommendations.js
tests/recommendations.test.js
tests/recommendations-http.test.js
evaluation/phase4-deterministic-result.json
evaluation/phase4-deterministic-metrics.json
docs/PHASE4_CONTRACTS.md
docs/PHASE4_REPORT.md
```

Modified:

```text
src/app.js                    Mount recommendation routes/service
src/config.js                 Load validated playbook configuration
src/worker/queue.js            Add recommendation-job dispatch
src/views/analysis.ejs         Add completed-analysis generation form
scripts/roles.js              Restricted grants for new tenant tables
tests/database.test.js        Expect four additive migrations
package.json                  Phase 4 test/evaluation commands
.env.example                  Optional PLAYBOOK_PATH
compose.yaml                  In-image playbook path
README.md                     Setup, context contract, routes and limits
docs/DECISIONS.md              Phase 4 policies and rationale
```

No new package dependency was needed. Authentication/session, ingestion, segmentation, Phase 3 provider/clustering/classification and previous migrations were not rebuilt.

## Database changes

Additive `004_recommendations.sql` adds:

- `recommendation_runs`: source analysis/job, source hash/model/prompt/configuration/context metadata, original questionnaire version, full playbook snapshot, progress and publication result.
- `rule_evaluations`: rule/scope trigger decisions, calculated statistics and explicit reasons for non-triggers.
- `gaps`: supported findings versus hypotheses, context references, trigger and source-analysis links.
- `recommendations`: mandatory hypothesis status, explained priority and complete supported content.
- `recommendation_triggers`, `recommendation_gaps`, `recommendation_evidence`: normalized provenance, including exact theme/response membership references and original source quotes.
- Forced tenant RLS on all seven tables; composite company/run/analysis/theme/response foreign keys; a quote-verification trigger checks both cleaned text and an untouched original CSV cell.
- Optional `jobs.analysis_id`, a recommendation job type and a completed-analysis queue-entry guard. Existing survey-validation and analysis job checks remain intact.

Run idempotency includes the completed source hash, engine version and complete playbook. Rules, source context and metadata are immutable snapshots for that run. Retry does not silently adopt a changed questionnaire or rule set.

## Tests executed

Full regression command: `npm test`.

**137 passed, 0 failed, 0 skipped**: all 93 Phase 1–3 tests plus 44 Phase 4 tests (34 module/evaluation tests and 10 integration parent/subtests as counted by Node). All **65 JavaScript files** passed syntax checks. Compose YAML/playbook configuration checks passed.

Coverage includes all six positive and negative rule cases; exact threshold boundaries; low samples/Unknown; pricing ties; topic purity; distinct quote requirements; negation; declared strengths/absence/targets; free-text and missing-context uncertainty; missed-theme coverage hypotheses; trust strengths; duplicate actions/scopes; configured conflicts; priority reproducibility; wrong/foreign/duplicated memberships; invented statistics, facts and quotes; instruction text; playbook configuration; and the full 300-row benchmark.

The PGlite + pgvector integration tests execute real migrations, SQL/RLS/foreign keys and the existing worker with restricted roles. They cover Admin/Analyst/Viewer permissions, CSRF and ID tampering; original questionnaire version preservation despite a newer company version; run reuse; source-change rejection; failed/incomplete source gates; stale leases; retry exhaustion/manual recovery; canonical publication rejection; and a deliberately injected SQL failure **after gaps are inserted**. That failure rolls back every output table; a subsequent retry completes without duplicates. The database quote trigger rejects forged source linkage directly.

## Actual deterministic 300-response evaluation

Command: `npm run evaluate:phase4`.

The evaluator uses the existing CSV, the unchanged coarse Phase 3 deterministic provider and an explicitly **synthetic** versioned questionnaire (`examples/company-context.synthetic.json`). It creates a separate fresh offline source-analysis result so questionnaire provenance is truthful; it does not retrofit context into the previous saved Phase 3 artifact. No API calls occur. Ground truth is read only after both engine stages finish.

| Rule | Triggered scopes | Expected from planted memberships and numeric gates | Eligible respondents represented in triggered scopes | False-positive triggers |
| --- | ---: | ---: | ---: | ---: |
| UI clutter | 2 — overall, Gen Z | 2 | 112 | 0 |
| Personalisation/social proof | 0 | 2 — overall, Millennials | 0 | 0 |
| Usability difficulty | 0 | 0 | 0 | 0 |
| Trust/service | 0 | 0 under default gates | 0 | 0 |
| Pricing complaints | 1 — Gen X | 1 | 69 | 0 |
| Support response time | 2 — Gen Z, Gen X | 4 — also overall, Millennials | 27 | 0 |

Five triggered rule/scope pairs collapse to **three recommendation hypotheses**. There are **four missed expected triggers**, not zero: two Personalisation and two Support scopes. The source fixture still produces the same broad UI theme (219 respondents), Pricing (73) and Support (46). Their Phase 3 precision/recall results are not replaced or inflated by Phase 4's narrower evidence checks.

Evidence results:

- **3/3 recommendations** have rule/trigger/theme/source-response links and at least two verified quote-bearing respondents: **100% evidence-link coverage**.
- **15/15 displayed quotes** occur in both stored cleaned responses and untouched original source cells: **100% quote provenance pass rate**.
- **0 observed false-positive rule triggers** and **0 false-positive eligible respondent assignments** against planted theme truth. This is a repetitive synthetic fixture check, not a real-world semantic precision claim or human validation of recommendation usefulness.
- Eight gap/coverage records: **3 underperforming**, **2 conflicting**, **3 unassessed hypotheses**. No inferred missing company capability is reported from absent themes.
- Concrete potential false positives rejected: **102** non-UI respondents in the merged UI cluster (examples `r-121`, `r-122`, `r-123`), and the **3** positively valued trust/human-service responses in the coarse Support cluster (`r-296`, `r-297`, `r-298`). The metrics artifact retains examples and every scope decision.

The evaluator's expected-trigger oracle uses planted membership counts and the declared numeric gates, not human judgements of commercial usefulness. It does not feed truth back into discovery or recommendation generation. All-six-rule positive cases exist in isolated tests; this dataset does **not** provide positive end-to-end coverage for every pattern.

### Weaknesses retained and exposed

- Phase 3 missed Personalisation, so Phase 4 produces no such recommendation despite 97 planted responses and two otherwise eligible scopes. It reports a coverage hypothesis rather than discovering that theme from ground truth/raw text.
- Phase 3 also missed Trust. Additionally, the dataset has only three trust respondents in a tiny generation, and overall share is below the default threshold. Even perfect discovery would not justify a default trust trigger here. Trust rule positives are tested separately; this dataset cannot prove end-to-end trust recall.
- The broad UI cluster mixes 117 planted UI responses with unrelated data. Quote/sentiment filters narrow it to 112 eligible UI respondents instead of pretending all 219 are clutter complaints. Neutral/mixed fixture classifications exclude some real complaints; these remain limitations.
- Pricing evidence narrows from 73 to 69 eligible respondents. The fixture's neutral/mixed classifications and exclusions cost evidence; no missing responses are manufactured to improve counts.
- Support narrows from 52 planted cases / 46 upstream assignments to 27 eligible respondents represented in triggers. Existing missed sarcasm, the canned sentiment policy, first-excerpt evidence/quote exclusions and per-scope purity gates lose signal. Overall 27/300 is below 10%; Millennials is blocked for weak topic purity. Both missed scopes are reported explicitly, not hidden by the zero-FP result.
- There is no separately planted usability-difficulty category. Zero triggers there is not evidence of positive-case discovery quality; unit tests cover the rule in isolation.

## Run and review

From the project root:

```sh
npm ci
npm test
npm run test:phase4
npm run evaluate:phase4
```

With the existing configured database/session `.env` secrets and volumes:

```sh
docker compose up --build -d
docker compose logs app worker migrate
```

The migration service applies the new schema and restricted grants. On a completed analysis page, Admin/Analyst selects **Generate gaps and recommendation hypotheses**. Refresh its linked run page. Results are visible only when publication completes. The routes are `POST /analyses/:id/recommendations`, `GET /recommendations/:id`, and `POST /recommendations/:id/retry`, using existing CSRF/session behavior. Viewer reads results but cannot generate/retry.

Adjust the six-rule JSON and bump its version for new policy runs. Existing runs keep their snapshots. JSON is validated; there is no new playbook editor or questionnaire editor. No OpenAI credits are required by Phase 4 or its evaluation. Existing Phase 3 analysis generation still requires its approved live provider in normal runtime; deterministic providers are explicit test/evaluation dependencies, never a silent production fallback.

## Outstanding limitations

- No live AI evaluation is claimed. Phase 4 is deterministic; upstream semantic correctness and injection robustness remain constrained by Phase 3's unverified live model behavior.
- Literal topic/quote matching is conservative, English-only, and not a comprehensive parser of negation, sarcasm or synonymy. Thresholds/priority weights are curated but unvalidated; no commercial impact or causal claim is established.
- The stricter original-cell substring requirement can reject a legitimate Phase 3 quote spanning joined fields or Unicode-normalized source text. It fails closed rather than displaying a quotation not literally present in the original cells. This may require a new source analysis with more precise evidence, not a silent relaxation.
- Optional questionnaire storage/versioning exists, but no questionnaire editor was added. Free-form context gets cautious citations, not inferred structured facts. Synthetic questionnaire declarations are fixtures only.
- Native PostgreSQL multi-session concurrency and Docker startup remain unverified in this environment. Embedded SQL tests cover transaction rollback, RLS, ownership fencing and retries; no exactly-once external-call guarantee is claimed.
- Reports/exports, broader result UX and other Phase 5 work were not started. The working tree remains uncommitted, as requested.

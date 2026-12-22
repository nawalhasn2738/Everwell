# Everwell implementation checkpoint — 22 December 2026

The user excluded Vercel deployment and infrastructure provisioning. This report
assesses a GitHub implementation checkpoint, not a finished-product certificate.
No staging, commit, push, deployment, hosted database connection, role change or
credential rotation was performed during this completion pass.

## Implementation completed

Private direct CSV uploads support the existing 10 MiB contract. Authentication,
Admin/Analyst authorization, CSRF and shared limits precede a five-minute signed
POST policy binding the tenant key, exact size, CSV MIME and digest. Completion
locks the owned intent, verifies actual bytes and UTF-8 CSV, and publishes an
immutable approved copy. Signed temporary uploads cannot overwrite accepted
survey sources. Mapping and the validated queue gate remain mandatory. Recovery
accepts an already-written copy only when its exact digest and size match.

Migration 009 adds FORCE-RLS upload intents and bounded, token-fenced cleanup
functions. Expired unpublished copies and pending objects are removed; completed
survey sources are retained. An indexed daily revisit handles late temporary
transfers. Both new migrations are deployment prerequisites, never startup SQL.

The supervised worker implementation checks local model availability, renews
leases every 30 seconds, serializes whole transactions on its advisory-lock
session, cancels inference after lost ownership, and cooperatively requeues a
shutdown-interrupted job without charging an attempt. Restart recovery uses the
durable queue/cache and existing publication fences. Health is generic and
loopback-only. SQL, connection, storage and inference operations have timeouts.
The uninstalled systemd templates keep Ollama on the worker's loopback interface.

Production remains fail closed behind an explicitly verified source endpoint
pin. QA and production identities cannot be interchanged. Web and worker use
separate restricted connections; startup rejects elevated/member-bearing roles
and incomplete private-upload grants. No production configuration was supplied
or modified.

## AI defects investigated and corrected

The versioned sentiment policy distinguishes neutral wishes, experienced
friction, whole-response mixed sentiment and sarcasm. The earlier D03/D08
polarity errors and D12 mixed-flag omission were corrected on this diagnostic.

The new 32-row/31-distinct-text cold diagnostic exposed two incorrect navigation
memberships. Authentic quotations and valid arithmetic had not established
topic correctness. A separate versioned topic review now checks every proposed
association, requires exact decision coverage and records a source-checked
publication ledger. It can reject associations but cannot add themes, change
polarity or invent quotes. Criticism and praise are both eligible for a topic.
Malformed, missing, duplicate, foreign or forged decisions fail closed.

The accepted machine-review candidate removed D18 and N02 from navigation while
retaining its seven genuine navigation comments and all four support comments.
It conservatively rejected N07 from recommendation relevance; that topic-choice
request remains in the original responses with neutral polarity. Five themes
remain: Navigation experience (7), Support responsiveness (4), Report management
(2), Recommendation relevance (2), Dashboard customization (2). Candidate
discovery still cannot recover a topic it did not propose; rejection does not
silently assign another theme.

Earlier review prototypes were rejected: one removed valid topic evidence and
exposed a cache-reference mutation; another confused criticism with contradicting
a topic. Raw partial attempts are preserved with explicit aborted dispositions.
Review now operates on copied classifications, and regression tests prove that
rejected associations do not mutate cached model output. Large repeated inputs
reuse only exact source/quote decisions for the same topic and policy, retaining
an independently source-checked ledger entry for every respondent.

## Actual AI results and limits

The full in-process CSV validation → discovery/classification → topic review →
recommendation generation → publication-verification path completed against
local Ollama. This is not deployed HTTP or current native PostgreSQL acceptance.
Source quotes and arithmetic passed the final verifier (217 numerical checks,
32 quote checks). Hostile instruction-only sources contributed no memberships or
recommendation evidence. No recommendation was published on this varied small
set; the unchanged playbook gates were not forced. Earlier paired live positive
recommendation controls remain preserved as historical evidence.

Against provisional assistant labels, sentiment matches **30/32** (26/28 excluding
the historical hostile/insufficient controls), and mixed flags match **32/32**.
D12 and N04 remain neutral-versus-negative polarity disagreements on mixed
fair-price/slow-support comments. The policy permits dominant negative polarity;
an independent reviewer must adjudicate rather than rewriting expected labels.
Service-category agreement is 3/5, below the nominal 80% target. Every category is
below the unchanged minimum sample size; none is independently certified.

The original application-cache-cold precursor took **1651.586 seconds**, with
zero embedding/LLM cache hits, 28 inference HTTP calls and one exact-source
classification reuse. It was not a cold model-process start. Sampled peaks were
74,215,424 Node RSS bytes and 5,862,166,528 Ollama working-set bytes; six memory
samples failed and the observed maximum may understate the real peak. No HTTP or
structural classification rejection occurred, but semantic membership defects
were found afterward.

The final review run explicitly resumed those validated source caches: **255.700
seconds**, five new local inference calls, 26 embedding and 27 LLM cache hits.
It reviewed 20 proposed memberships and rejected three. Sampled peaks were
77,840,384 Node RSS bytes and 5,100,789,760 Ollama working-set bytes, with zero
sample failures. Exact warm replay took **0.173 seconds**, zero HTTP calls and
preserved respondent output. These are observed stages, **not a fresh monolithic
cold run of the final policy**. No current diverse 1,000- or 10,000-row capacity
claim is made. Prior repeated-text warm benchmarks are not substituted for it.

The blinded human packet is
`examples/diagnostics/completion-v1/independent-review.csv`, with instructions in
that directory's README. Source and provisional-label hashes were recorded
before inference. No human labels or approval were fabricated. Frozen evaluation
fixtures, thresholds and historical reports remain preserved.

## Software verification and preservation

The final full suite passed **486 tests**, with zero failures/cancellations and
one existing native-concurrency skip (487 total, 86.520 seconds). The final
Playwright run passed **32**, with the same two intentional narrow-project
duplicate-write skips and no failures/flaky tests (160.992 seconds). Desktop and
narrow-browser checks each upload, verify and map a full 10 MiB source through a
loopback private-storage emulator, with zero multipart file-proxy requests.
These browser tests use a software inference fixture and disposable PGlite.

Local SQL checks cover fresh migration, seven-migration upgrade, failed-migration
transaction rollback, repeat ledger execution, preservation of existing rows and
counters, app/worker compatibility, RLS and tenant isolation. They do not claim
native concurrency or managed-provider interoperability. The earlier ten native
checks remain historical evidence for the seven-migration baseline only.

The initial full run found the missing two-route abuse inventory; it was expanded
without weakening assertions. Review integration then exposed omitted module
copying and unextended HTTP fixtures; those were corrected while preserving
frozen published results. `final-completion-evidence/software-checks.json` records
the exact final build, packaging, audit and log hashes. `safety.json` records the
final secret/preservation scan; `checkpoint-inventory.json` contains every proposed
changed/new path and the exact counts. Nothing in the index was changed.

## Commit-readiness decision

Suitable for a reviewed **implementation checkpoint commit**, after explicit
approval of the inventory. It must not be labelled an independently accepted,
fully completed product or a production-ready release.

The precise remaining acceptance blockers are independent adjudication of the
two polarity disagreements and adequate category coverage, plus a representative
cold performance run of the final policy at the intended workload. Production
storage policy/CORS/interoperability, native verification of migrations 008/009,
and actual worker-host operation remain unverified external acceptance work.
Deployment and provisioning are excluded by the user's current instruction.
Those limitations do not justify altering frozen fixtures, restoring exposed
credentials, connecting to an unauthorized database or claiming unexecuted work.

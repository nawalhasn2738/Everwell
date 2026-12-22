# Everwell
### Evidence-Driven Survey Analytics Platform

Everwell is a multi-tenant survey analytics platform that transforms raw customer feedback into structured insights. It allows organizations to upload survey responses, analyze customer sentiment, identify recurring themes, compare demographic segments, and generate evidence-backed recommendations.

The platform combines a server-rendered web application, PostgreSQL-based data storage, background processing, and locally hosted language models to provide an end-to-end survey analysis workflow without requiring paid AI APIs.

> **Project status:** Core implementation and major software verification are complete. Independent AI-quality validation and production deployment remain outstanding. Everwell is currently an implementation checkpoint, not a production-certified SaaS product.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Application Workflow](#application-workflow)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Security and Multi-Tenancy](#security-and-multi-tenancy)
- [AI and Analysis Pipeline](#ai-and-analysis-pipeline)
- [Getting Started](#getting-started)
- [Running the Application](#running-the-application)
- [Testing and Verification](#testing-and-verification)
- [Project Structure](#project-structure)
- [Current Limitations](#current-limitations)
- [Documentation](#documentation)

---

## Overview

Organizations collect large amounts of customer feedback through surveys, but turning that information into reliable business decisions can be difficult.

Everwell addresses this problem by providing a structured workflow for:

1. Collecting survey responses through CSV uploads.
2. Validating and mapping incoming data.
3. Segmenting respondents into demographic groups.
4. Identifying recurring feedback themes.
5. Classifying sentiment and preserving original customer responses.
6. Detecting potential experience gaps.
7. Generating recommendation hypotheses backed by supporting evidence.
8. Exporting verified analytical results.

Rather than treating AI-generated output as automatically trustworthy, Everwell uses deterministic validation, source references, sample-size checks, and publication safeguards to reduce unsupported analytical claims.

## Key Features

### Survey Management and Data Ingestion

- CSV-based survey uploads with a configurable 10 MiB file limit.
- User-confirmed column mapping.
- Respondent ID and duplicate validation.
- Required and optional field validation.
- UTF-8 content support.
- Generation segmentation using configurable birth-year boundaries.
- Explicit handling of missing age information through an Unknown segment.
- Low-sample warnings to prevent misleading segment-level interpretations.

### AI-Powered Survey Analysis

- Automated theme discovery and classification.
- Customer sentiment analysis.
- Response-level theme associations.
- Original-source quote extraction.
- Demographic segmentation and comparison.
- Versioned analysis prompts and model configurations.
- Local inference through Ollama.

### Evidence-Backed Recommendations

- Identification of potential customer experience gaps.
- Rule-based recommendation eligibility.
- Minimum sample and evidence requirements.
- Source-linked supporting quotations.
- Explicit reasons for blocked recommendation rules.
- Separation of verified survey findings from recommendation hypotheses.

Recommendations are presented as hypotheses, not established business facts.

### Results and Reporting

- Combined survey analysis dashboard.
- Theme and sentiment summaries.
- Generation-level comparisons.
- Original customer verbatims with filters.
- Recommendation and gap reporting.
- Verified JSON and CSV exports.
- Analysis status tracking and background job recovery.

### Multi-Tenant User Management

Three application roles are supported:

| Role | Capabilities |
|---|---|
| Admin | Manage company questionnaire, upload surveys, run analyses, view and export results |
| Analyst | Upload surveys, run analyses, view and export results |
| Viewer | Read and export their company's completed results |

Each company's data is isolated from other tenants.

---

## Application Workflow

The main application workflow follows a sequence from raw survey data to verified analytical output.

1. **Upload:** An Admin or Analyst uploads a survey CSV file.
2. **Map:** The user maps the uploaded columns to Everwell's expected fields.
3. **Validate:** The application checks the dataset, duplicate respondents, required fields, and sample sizes.
4. **Analyze:** A background worker processes the validated survey using the configured language model.
5. **Review:** The application presents themes, sentiment, demographic comparisons, and original responses.
6. **Generate recommendations:** Eligible findings are evaluated against the configured recommendation rules.
7. **Export:** Authorized users download completed verified results.

The analysis pipeline runs independently of the web request lifecycle, allowing longer-running analysis jobs to be processed in the background.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Backend | Node.js 24, Express 5 |
| Frontend | EJS, HTML, CSS, JavaScript |
| Database | PostgreSQL |
| Vector Search | pgvector |
| AI Inference | Ollama |
| Language Model | Qwen 2.5 7B Instruct |
| Embeddings | Nomic Embed Text |
| Authentication | Express sessions, bcrypt |
| Authorization | Role-based access control |
| Database Security | PostgreSQL Row-Level Security |
| Background Processing | PostgreSQL-backed job queue |
| Testing | Node.js Test Runner, Supertest, PGlite, Playwright |
| Browser Testing | Playwright with Chromium |
| Deployment Target | Vercel (planned; not deployed) |

### Why Local AI?

Everwell uses Ollama through a provider abstraction, allowing AI inference to run locally without depending on paid API credits.

The configured models are:

- `qwen2.5:7b-instruct` — language-model analysis.
- `nomic-embed-text` — text embeddings.

The configured embedding dimension is 768.

This approach keeps inference costs under the user's control, although performance depends on available hardware and local model execution can be time-consuming.

---

## Architecture

Everwell follows a modular monolith architecture.

The web application, business logic, repositories, database, and background worker are separated into distinct responsibilities while remaining within one application repository.

```text
                  ┌─────────────────────────┐
                  │       Web Browser       │
                  └────────────┬────────────┘
                               │
                               ▼
                  ┌─────────────────────────┐
                  │     Express + EJS       │
                  │     Web Application     │
                  └────────────┬────────────┘
                               │
              ┌────────────────┼────────────────┐
              │                │                │
              ▼                ▼                ▼
       Authentication    Survey Services   Analysis Routes
              │                │                │
              └────────────────┼────────────────┘
                               │
                               ▼
                  ┌─────────────────────────┐
                  │       PostgreSQL        │
                  │       + pgvector        │
                  │                         │
                  │  Tenant Data            │
                  │  Sessions               │
                  │  Analysis Results       │
                  │  Background Jobs        │
                  └────────────┬────────────┘
                               │
                               ▼
                  ┌─────────────────────────┐
                  │    Background Worker    │
                  │                         │
                  │  Job Processing         │
                  │  Analysis Pipeline      │
                  │  Result Verification   │
                  └────────────┬────────────┘
                               │
                               ▼
                  ┌─────────────────────────┐
                  │       Ollama            │
                  │                         │
                  │  Qwen 2.5 7B             │
                  │  Nomic Embeddings        │
                  └─────────────────────────┘
```

### Main architectural components

- **Routes:** Handle HTTP requests, validation, and application navigation.
- **Services:** Coordinate application workflows and business rules.
- **Repositories:** Encapsulate database access and tenant-scoped queries.
- **Ingestion:** Handles CSV parsing, mapping, validation, segmentation, and statistics.
- **Analysis:** Handles embeddings, classification, clustering, sentiment, and evaluation.
- **Worker:** Claims and executes background jobs.
- **Migrations:** Maintain the database schema and access-control policies.
- **Views:** Provide server-rendered EJS interfaces.

---

## Security and Multi-Tenancy

Security is a core part of Everwell's architecture.

The application implements multiple layers of protection:

- Company-scoped data access.
- Role-based authorization.
- PostgreSQL Row-Level Security.
- Forced RLS on tenant-owned tables.
- Composite foreign keys for tenant-safe relationships.
- Parameterized SQL queries.
- Session-based authentication.
- Bcrypt password hashing.
- Session rotation and expiration.
- CSRF protection for state-changing requests.
- Login rate limiting.
- Secure HTTP response headers through Helmet.
- Restricted application and worker database roles.
- Private survey file storage.
- Signed upload authorization and file verification.
- Sanitized structured logging.

The application derives tenant identity from the authenticated session rather than trusting company identifiers supplied by clients.

Runtime application and worker connections are restricted and cannot use superuser or RLS-bypass privileges.

---

## AI and Analysis Pipeline

Everwell uses AI for language understanding while keeping critical calculations and publication checks within application-controlled logic.

The pipeline includes:

1. Text preparation and sentence extraction.
2. Embedding generation.
3. Theme discovery and clustering.
4. Response-level theme classification.
5. Sentiment classification.
6. Source-linked evidence extraction.
7. Statistical aggregation.
8. Recommendation-rule evaluation.
9. Final result verification and publication.

### Validation principles

- Numerical statistics are calculated by backend code.
- Evidence quotations must match original source text.
- Unsupported numerical claims are rejected.
- Classification results must reference valid respondents and candidate themes.
- Low-sample segments are flagged.
- Invalid or incomplete results are not published.
- Recommendation rules retain their supporting evidence and reasons for rejection.

**Important:** These safeguards establish data provenance and structural validity. They do not independently prove that an AI model has interpreted every response correctly. Semantic accuracy remains subject to further independent evaluation.

---

## Getting Started

### Prerequisites

For the configured local development workflow:

- Node.js 24
- npm
- PostgreSQL with pgvector, or Docker with Docker Compose
- Ollama
- Sufficient memory and disk space for the configured local models

### 1. Clone the repository

```bash
git clone https://github.com/nawalhasn2738/Everwell.git
cd Everwell
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment variables

Create a private environment file:

```powershell
Copy-Item .env.example .env
```

Generate strong random secrets for the database roles, session, and seed account. Configure the resulting values in `.env`.

Never commit `.env` or expose database credentials in source control.

For an already configured database, preserve its existing configuration and follow the documented connection procedure. Do not rerun migrations or seed operations against an existing database without verifying the target.

### 4. Configure Ollama

Install Ollama from:

https://ollama.com/download

Pull the required models:

```bash
ollama pull qwen2.5:7b-instruct
ollama pull nomic-embed-text
```

Configure the local provider:

```dotenv
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
```

The application and worker must be able to reach the configured Ollama endpoint.

### 5. Configure the database

Follow the database setup instructions in:

- `docs/NEON_SETUP.md`
- `docs/DECISIONS.md`

For a new, dedicated local development database, use the documented database setup and seed procedures. Existing configured databases must not be reset or reprovisioned.

---

## Running the Application

For an existing configured local installation, use the appropriate restricted application and worker database connections.

Start the web application:

```bash
npm run dev
```

Start the background worker in a separate terminal:

```bash
npm run worker
```

Open:

```text
http://localhost:3000
```

The exact setup and environment requirements are documented in `docs/OLLAMA_SETUP.md` and `docs/NEON_SETUP.md`.

### Demo accounts

The seed profile supports two demo companies:

- `everwell-demo`
- `second-demo`

Each company has an Admin, Analyst, and Viewer account. The seeded email addresses are:

| Role | Email |
|---|---|
| Admin | `admin@everwell.local` |
| Analyst | `analyst@everwell.local` |
| Viewer | `viewer@everwell.local` |

The seed password is configured through `SEED_PASSWORD`. These accounts are intended for local evaluation, not public deployment.

---

## Testing and Verification

Everwell includes automated tests across its application, database, security, analysis, and browser workflows.

Run the main test suite:

```bash
npm test
```

Run the browser suite:

```bash
npm run test:e2e
```

The browser suite requires the explicitly configured and verified disposable QA environment.

### Latest implementation checkpoint

The latest recorded software verification includes:

| Verification | Result |
|---|---:|
| Automated test suite | 486 passed, 0 failed |
| Existing native-only concurrency test | 1 skipped |
| Playwright browser tests | 32 passed, 0 failed |
| Intentional duplicate-write browser skips | 2 |
| Dependency audit | 0 advisories |
| Final secret scan | 0 findings across 477 files |
| Build and packaging checks | Passed |
| Git whitespace checks | Passed |

These results establish substantial software-level verification. They should not be interpreted as proof of production readiness or independent AI semantic accuracy.

Some database integration tests use PGlite. Native PostgreSQL, managed-storage interoperability, and production worker operation require their own environment-specific verification.

See `docs/completion/completion-review-20261222.md` for the detailed implementation and acceptance evidence.

---

## Current Limitations

The following work remains before Everwell can be described as a fully accepted and production-deployed product:

1. **Independent AI evaluation:** Review remaining sentiment disagreements and establish adequate category-level validation.
2. **Cold performance testing:** Run a representative cold evaluation using the final analysis policy.
3. **Native PostgreSQL verification:** Validate the latest upload-related migrations and behavior against native PostgreSQL.
4. **Managed storage verification:** Confirm interoperability with the intended managed storage provider.
5. **Worker hosting:** Establish and verify an independently supervised worker environment.
6. **Production configuration:** Complete production-specific configuration and security checks.
7. **Deployment:** Complete the Vercel deployment workflow and its associated infrastructure requirements.

Vercel deployment and infrastructure provisioning have not been performed.

The project should therefore be described as a substantial, tested implementation checkpoint rather than a production-certified SaaS application.

---

## Project Structure

```text
Everwell/
│
├── src/
│   ├── routes/          # HTTP routes and navigation
│   ├── services/        # Application workflows and business logic
│   ├── repositories/    # Database access and tenant-scoped queries
│   ├── ingestion/       # CSV parsing and validation
│   ├── analysis/        # AI analysis and evaluation pipeline
│   ├── middleware/      # Authentication, RBAC and CSRF
│   ├── views/           # EJS templates
│   └── worker/          # Background job processing
│
├── migrations/          # Database schema migrations
├── scripts/             # Database and evaluation utilities
├── tests/               # Automated test suites
├── examples/            # Synthetic survey datasets
├── evaluation/          # Evaluation results and metrics
├── config/              # Analysis and recommendation policies
├── docs/                # Technical and project documentation
│
├── .env.example
├── docker-compose.yml
├── package.json
└── README.md
```

---

## Documentation

Additional technical documentation is available in the `docs/` directory.

| Document | Description |
|---|---|
| `docs/DECISIONS.md` | Approved architecture and product decisions |
| `docs/OLLAMA_SETUP.md` | Local AI setup |
| `docs/LOCAL_PROVIDER.md` | Local inference configuration |
| `docs/NEON_SETUP.md` | Database connection architecture |
| `docs/BROWSER_QA.md` | Browser testing setup and safety |
| `docs/ANALYSIS_CONTRACTS.md` | Analysis and validation contracts |
| `docs/PHASE4_CONTRACTS.md` | Recommendation and evidence contracts |
| `docs/PROGRESS.md` | Development progress |
| `docs/DISCOVERY_EXPERIMENTS.md` | AI experimentation history |
| `docs/completion/completion-review-20261222.md` | Latest implementation and acceptance review |

---

## Project Philosophy

Everwell is built around an important principle:

**AI-generated insights should be supported by evidence, validated by application logic, and presented with their limitations clearly communicated.**

The goal is not simply to generate summaries from customer feedback. It is to build a reliable workflow that connects original survey responses to analytical findings and potential business decisions.

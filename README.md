# DocIntel: Document Intelligence App

Upload PDFs (contracts, invoices, CVs). DocIntel extracts the text, finds **people, organizations, dates and amounts**
with spaCy, **classifies** each document, pulls out **invoice fields** (number, total, due date), and puts everything in
a searchable dashboard with highlighted entities.

![Dashboard](docs/img/dashboard.png)

> **Synthetic data only.** Every sample document in this repo is generated with Faker. Never upload real personal or
> client data to a public demo.

| Document detail | Evaluation |
|---|---|
| ![Detail](docs/img/document-detail.png) | ![Evaluation](docs/img/evaluation.png) |

## Run it locally

Requires Docker.

```bash
cp .env.example .env
make up            # builds and starts Postgres, LocalStack S3, the NLP service and the web app, then seeds samples/
open http://localhost:3000
```

`make down` stops everything. Postgres is published on host port **5433**, so it doesn't clash with a local Postgres.

<details>
<summary>Developing with hot reload (apps on the host, infra in Docker)</summary>

```bash
make setup         # docker compose up postgres+localstack, Python venv + spaCy model, migrations, npm ci
make dev-nlp       # FastAPI on :8000 (terminal 1)
make dev-web       # Next.js on :3000 (terminal 2)
make seed          # upload samples/*.pdf through the real upload flow
```
</details>

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js UI] -- 1 POST /api/uploads --> W[Next.js route handlers]
  W -- insert row: uploaded --> PG[(Postgres<br/>documents · entities · fields<br/>tsvector + GIN)]
  W -- presigned POST policy --> B
  B -- 2 upload PDF directly --> S3[(S3 / LocalStack<br/>private bucket)]
  B -- 3 POST /api/documents/:id/process --> W
  W -- verify size and %PDF magic bytes --> S3
  W -- 4 POST /process/:id --> N[FastAPI NLP service]
  N -- download --> S3
  N -- PyMuPDF → spaCy NER + EntityRuler + Matcher → textcat --> N
  N -- 5 entities, fields, type, search_vector: processed --> PG
  B -. TanStack Query polls until processed .-> W
```

1. The browser asks the backend for a presigned upload and sends the file **straight to S3**. File bytes never pass
   through the web server.
2. The backend creates a `documents` row (`uploaded`), checks the stored object (size, `%PDF-` signature), and triggers
   the NLP service.
3. The NLP service downloads the file, extracts text, runs the spaCy pipeline, and writes entities, fields, the class and
   the full-text vector in one transaction. Status moves to `processed` or `failed` with the error message.
4. The dashboard and detail page poll only while something is pending.

## Tech stack

| Layer | Choice |
|---|---|
| NLP service | Python 3.12, FastAPI, spaCy 3.8 (`en_core_web_sm` + `EntityRuler` + `Matcher` + trained `textcat`), PyMuPDF |
| Frontend | Next.js 16 (App Router, Cache Components / Partial Prerendering), React 19, TypeScript, Tailwind CSS 4, TanStack Query, react-dropzone |
| Database | PostgreSQL 16, full-text search with `tsvector` + GIN, `websearch_to_tsquery`, `ts_headline` snippets |
| Migrations | SQLAlchemy 2 + Alembic (Python owns the schema; the web app uses plain `pg` queries) |
| Storage | S3 with presigned POST and GET; LocalStack locally |
| Testing | pytest (unit + integration against Postgres and LocalStack), Vitest + Testing Library, Playwright |
| Infra | Docker, docker compose, GitHub Actions |

## Features

- Multi-file drag-and-drop upload with per-file progress (3 uploads at a time)
- Entities: `PERSON`, `ORG`, `DATE`, `MONEY` (model) plus `INVOICE_NO`, `IBAN`, `EMAIL` (rules)
- Classification: `invoice` / `contract` / `cv` / `other` with confidence. A trained textcat model is used when present,
  with a keyword baseline as fallback.
- Invoice fields: invoice number, total, due date
- Dashboard: filter by type and status, full-text search (`"quoted phrases"`, `or`, `-exclude`) with highlighted
  snippets, pagination, CSV/JSON export of the current filter
- Detail page: text with colour-coded entities (toggle per label), entity list grouped by label (click to jump to it in
  the text), fields, confidence, download original, retry/re-run, delete
- `/evaluation` page with classifier confusion matrices and NER/field metrics
- Failure handling: scanned or encrypted or non-PDF files are marked `failed` with a reason, retries are idempotent, and
  jobs interrupted by a restart are released on startup

## Evaluation (held-out synthetic set, 100 docs)

| | Metric | Result |
|---|---|---|
| Classification: keyword baseline | accuracy | 100% |
| Classification: spaCy textcat | accuracy | 100% |
| NER `PERSON` (exact span) | P / R / F1 | 32.9% / 76.0% / 46.0% |
| NER `ORG` (exact span) | P / R / F1 | 37.3% / 38.5% / 37.9% |
| Invoice number / total / due date | exact match | 100% / 100% / 100% |

The perfect classification scores reflect templated synthetic data, not real-world accuracy.
[docs/evaluation.md](docs/evaluation.md) covers the method, the error analysis, and how a rule filter raised NER F1 by
7–10 points. Reproduce with `make train eval`.

## Design decisions

- **Separate NLP service.** spaCy models are large, CPU-bound and Python-only. Running them in their own container
  means they load once at startup, scale separately from the UI, and can move to a queue worker (SQS) without touching
  the frontend.
- **Direct-to-S3 uploads with a presigned POST policy.** Large files never pass through the web tier. A POST policy,
  unlike a plain presigned PUT, lets S3 itself enforce the size limit and content type. The server still checks the
  stored object's magic bytes before processing.
- **Postgres full-text search instead of Elasticsearch.** One less system to run. `tsvector` + GIN with weighted
  filename/body, ranking and `ts_headline` snippets is plenty for thousands of documents.
- **Rules plus a model.** Statistical NER handles open-ended names. Rules handle what has a format (invoice numbers,
  IBANs, emails, "Total due: …") more reliably and transparently. Rules also clean up model output: a small stoplist
  and span normaliser fixed most of `en_core_web_sm`'s worst false positives.
- **Baseline first.** The keyword classifier is the fallback and the benchmark the trained textcat model has to beat.
- **One owner for the schema.** Alembic, on the Python side, owns migrations. The web app only runs queries.
- **A shared token between web and NLP service** (`X-Internal-Token`), so `/process` isn't an open endpoint.

## Project layout

```
apps/
  nlp-service/        FastAPI + spaCy
    app/pipeline/     extract_text · nlp · rules · classify · fields · process
    app/routes/       /process/{id} · /health · /model/info
    alembic/          schema migrations
    training/         generate_samples · train_textcat · evaluate · model/model-best
    tests/            unit + integration (pytest)
  web/                Next.js
    app/              dashboard · documents/[id] · evaluation · api/*
    components/ lib/  UI + data access, S3, validation, highlighting
    tests/            unit (Vitest) · e2e (Playwright)
docs/                 evaluation.md, screenshots
samples/              20 synthetic PDFs + labels.json
infra/localstack/     bucket bootstrap (private, CORS, 30-day lifecycle)
```

## Tests

```bash
make test        # pytest (needs `make infra` for integration tests) + eslint + tsc + vitest
make e2e         # Playwright: upload a PDF in a real browser, wait for processing, check entities and fields
```

## Security and privacy

- Private bucket with public access blocked. Presigned URLs expire after 5 minutes. Uploads are limited to PDF and
  15 MB by the S3 policy, and checked again on the server (`%PDF-` signature, size).
- Uploaded files expire after 30 days (S3 lifecycle rule).
- `.env` is git-ignored, and the CSV export neutralises spreadsheet formula injection.
- No authentication yet (see below). Don't expose this demo to the internet with real documents.

## Limitations and next steps

- **No OCR.** Scanned PDFs are detected (fewer than 50 characters per page) and marked failed with a clear message. Next: `ocrmypdf`/Tesseract.
- **Synthetic evaluation only.** Add a real public test set. Expect lower classification numbers.
- **`en_core_web_sm` is small.** Try `en_core_web_trf`, or train a domain NER (`CONTRACT_PARTY`, `GOVERNING_LAW`, `PAYMENT_TERMS`).
- **Processing runs in FastAPI background tasks.** Fine for a demo. For large batches, move to SQS plus a worker.
- **No auth or multi-tenancy.** Add Auth.js or Supabase Auth and scope documents per user.
- **English only.**
- Stretch ideas: RAG Q&A panel ("What are the payment terms?"), LLM vs spaCy comparison, human review mode that feeds
  corrections back into training.

## Deployment

The two Dockerfiles are production-ready (non-root, standalone Next.js output). A simple route: frontend on Vercel,
NLP container on Render/Fly.io or AWS App Runner/ECS Fargate, Postgres on Neon/Supabase/RDS, and an S3 bucket with the
CORS rule from `infra/localstack/init-s3.sh` (with your real origin). Set the variables from `.env.example`, leaving
`S3_ENDPOINT_URL` empty for real AWS.

# REPOINTEL AI

REPOINTEL AI is a full-stack repository intelligence platform that helps developers explore, query, debug, and track GitHub repositories with verified code citations instead of guesswork.

Connect any public GitHub URL (including branch links like `https://github.com/owner/repo/tree/branch`) or a local directory, inspect commit history and contributors, ask questions against the indexed codebase, visualize module dependencies in 3D, trace bugs, and run explainable defect-risk scoring.

---

## Key Features

- **Grounded AI Assistant (`/app/assistant`)**
  - Controlled LangGraph workflow: intent classification, query expansion, hybrid retrieval, untrusted-code isolation, specialist context (dependencies, security findings, repository structure, and recent commits), LLM synthesis, and `file_path:Lstart-Lend` line-span citation validation.
  - Auto-indexes newly connected repositories when you ask your first question so you do not get empty responses on unindexed repos.
  - Streams tokens over Server-Sent Events (SSE) and supports `vercel_gateway`, `openai`, `anthropic`, `gemini`, `ollama`, and a built-in `local_synthesizer` fallback when no external key is active.

- **GitHub Commits & Change History (`/app/commits`)**
  - Syncs recent commits automatically upon repository connection.
  - Switch across connected repositories or connect another GitHub URL directly from the Commits view to inspect its history right away.
  - Charts commits per contributor, daily commit/bug-fix activity, line churn (`+additions` / `-deletions`), most-changed files, and expanded file-level diffs.
  - One-click **Ask AI** shortcut on every commit opens the assistant pre-loaded with that commit's context.

- **Code Explorer & 3D Architecture (`/app/code-explorer`, `/app/architecture`, `/app/dependencies`)**
  - Parses `Python`, `TypeScript`, `TSX`, and `JavaScript` files with Tree-sitter to extract functions, classes, methods, interfaces, complexity scores, and import relationships.
  - Visualizes internal module coupling in an interactive 3D topology graph alongside detected architectural layers and entry points, with `.md` architecture export.

- **Bug Investigation, Security, PR Review & ML Risk (`/app/bug-investigation`, `/app/security`, `/app/pull-requests`, `/app/risk-analytics`)**
  - Matches stack traces and error descriptions to indexed modules and dependency neighbors, with one-click Markdown report download.
  - Runs static security checks, pull-request blast-radius analysis, and temporal-split Scikit-learn Random Forest + Logistic Regression defect-risk scoring (using exact per-file commit churn when available and transparently falling back to structural complexity baseline when commit history is limited).

- **RAG Evaluation Center (`/app/evaluation`)**
  - Benchmarks retrieval Recall@K, MRR, citation accuracy, faithfulness, correctness, and latency per repository.

---

## Architecture & RAG Pipeline

```text
User Question / Repo Action
        │
        ▼
React + Vite Frontend (:5173, /api proxy)
        │  JWT Bearer Auth + SSE / REST
        ▼
FastAPI Backend (:8000, /api/v1)
  ├── Ingestion & Code Intelligence ──► Tree-sitter AST + Security Scan + Imports
  ├── Hybrid RAG Retriever          ──► 384-d Embeddings + BM25 + Symbol + Dependency Boost
  ├── Prompt Injection Guard        ──► Escapes XML delimiters & strips override attempts
  ├── LangGraph Agent & Provider    ──► Grounded Synthesis + Line-Span Citation Verifier
  ├── Explainable ML Risk Engine    ──► Temporal-Split Random Forest + Logistic Regression
  └── MongoDB Atlas (pymongo/motor) ──► Users, Repos, Commits, Chunks, Symbols, Edges, Runs
```

---

## Project Structure

```text
repointel-ai/
├── backend/
│   ├── app/
│   │   ├── agents/             # LangGraph workflow & specialist DB context
│   │   ├── api/v1/             # Auth, repositories, commits, assistant, explorer, PRs, analytics
│   │   ├── code_intelligence/  # Tree-sitter parser, semantic chunker, security & dependency scanners
│   │   ├── core/               # Pydantic settings, JWT/Argon2/Fernet security, middleware, logging
│   │   ├── db/                 # MongoDB Atlas async client, indexes, atomic counters
│   │   ├── ingestion/          # Repo clone/scan, commit sync, batched MongoDB indexing
│   │   ├── integrations/       # GitHub REST client & HMAC webhook support
│   │   ├── llm/                # Provider adapters (Gateway, OpenAI, Anthropic, Gemini, Ollama, Local)
│   │   ├── ml/                 # Explainable file defect-risk predictor
│   │   ├── rag/                # Hybrid retriever, embeddings, sanitization, citation verification
│   │   ├── schemas/            # Pydantic v2 request/response contracts
│   │   ├── services/           # Auth session management & RAG evaluation suite
│   │   └── tasks/              # Optional Celery task entrypoint
│   └── tests/                  # Integration, security & ML unit tests
├── frontend/
│   ├── src/
│   │   ├── app/                # Router & React Query / Motion providers
│   │   ├── components/         # App shell, command palette, Markdown renderer, UI primitives, 3D graph
│   │   ├── features/           # Overview, Repositories, Commits, Assistant, Explorer, Risk, Settings
│   │   ├── services/           # API client, SSE streaming client, typed endpoints
│   │   ├── stores/             # Auth session & active repository state
│   │   ├── types/              # TypeScript interfaces aligned with backend Pydantic schemas
│   │   └── utils/              # Shared Markdown export helper
│   └── tests/                  # Vitest + React Testing Library specs
├── .env.example                # Backend + frontend environment template
├── docker-compose.yml          # Redis, FastAPI, Celery worker & Nginx frontend containers
└── start-dev.ps1               # Windows local dev launcher
```

---

## Getting Started

### Prerequisites

- Python `3.12`
- Node.js `18+` and `npm`
- Git
- MongoDB Atlas cluster URI (or local MongoDB server)

### 1. Configure Environment Variables

Copy the templates and add your MongoDB URI and secrets:

```bash
cp .env.example backend/.env
cp frontend/.env.example frontend/.env
```

Important `backend/.env` keys:

- `MONGODB_URI` — MongoDB Atlas connection string
- `MONGODB_DB_NAME` — database name (default `repointel_ai`)
- `SECRET_KEY` — long random JWT signing key
- `ENCRYPTION_KEY` — 32-byte URL-safe base64 Fernet key (encrypts GitHub tokens)
- `LLM_PROVIDER` — `vercel_gateway`, `openai`, `anthropic`, `gemini`, `ollama`, or `local_synthesizer`
- `EMBEDDING_PROVIDER` — `local_tfidf`, `sentence_transformers`, or `openai`

`frontend/.env` uses `VITE_API_BASE_URL=/api/v1`, which Vite proxies to `http://127.0.0.1:8000` during local development. Keep real `.env` files out of git.

### 2. Start the Backend

```bash
cd backend
python -m venv .venv
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> **Windows / OneDrive note:** If Windows Application Control blocks `.exe` launchers inside OneDrive, keep your virtual environment in `%LOCALAPPDATA%\repointel-venv-312` and run:
>
> ```powershell
> cd backend
> $env:PYTHONPATH = ".;$env:LOCALAPPDATA\repointel-venv-312\Lib\site-packages"
> C:\Users\nnith\AppData\Local\Python\pythoncore-3.12-64\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
> ```
>
> If port `8000` reports `WinError 10013`, stop the conflicting listener or use another port such as `--port 8001` and update `frontend/vite.config.ts` accordingly.

### 3. Start the Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173`. Or on Windows, launch both together with `.\start-dev.ps1`.

### 4. Docker Compose (Optional)

```bash
docker compose up --build
```

---

## Core API Endpoints (`/api/v1`)

| Group | Endpoints |
| --- | --- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/github/start`, `POST /auth/github/callback`, `POST /auth/github/connect-token` |
| **Repositories & Commits** | `GET /repositories`, `POST /repositories/connect`, `GET /repositories/{id}`, `POST /repositories/{id}/branch`, `DELETE /repositories/{id}`, `POST /repositories/{id}/index`, `GET /repositories/{id}/index-status`, `GET /repositories/{id}/commits`, `POST /repositories/{id}/commits/sync` |
| **AI Assistant** | `POST /assistant/chat`, `POST /assistant/chat/stream` (SSE), `GET /assistant/conversations`, `GET /assistant/conversations/{id}`, `DELETE /assistant/conversations/{id}`, `POST /assistant/feedback` |
| **Code & Architecture** | `GET /repositories/{id}/files`, `GET /repositories/{id}/files/content`, `GET /repositories/{id}/symbols`, `GET /repositories/{id}/dependencies`, `GET /repositories/{id}/architecture` |
| **Investigations, PRs, Risk, Eval & Settings** | `GET/POST /investigations`, `GET /repositories/{id}/pull-requests`, `POST /pull-requests/{id}/analyze`, `GET /analytics/overview`, `GET /analytics/risk`, `POST /repositories/{id}/risk/train`, `GET /repositories/{id}/security`, `GET /evaluations`, `POST /evaluations/run`, `GET/PATCH /settings` |

---

## Running Tests & Quality Checks

### Backend

```bash
cd backend
ruff check --select F,B --ignore F821 app tests
pytest -v
```

### Frontend

```bash
cd frontend
npm run build
npm test
```

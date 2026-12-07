# REPOINTEL AI — Technical Architecture & Implementation Plan

## 1. System Overview
REPOINTEL AI is a full-stack GitHub Repository Intelligence platform combining:
- **FastAPI Backend** (`backend/`): Async REST + SSE streaming API, Argon2id/JWT auth, encrypted GitHub token storage, SQLAlchemy 2.0 + Alembic + PostgreSQL (`pgvector`), Tree-sitter code parsing, hybrid RAG (Vector + BM25 + Symbol + Dependency expansion), LangGraph-style controlled agent workflow, static security analysis, and Scikit-learn/SHAP change-risk ML.
- **React + TypeScript Frontend** (`frontend/`): Vite, Tailwind CSS, shadcn-style accessible primitives, TanStack Query, React Router, React Hook Form + Zod, Recharts, Lucide icons, and a centralized typed API + SSE client.

## 2. Backend & Frontend Structure
- **Backend** follows `backend/app/{core,api/v1,models,schemas,repositories,services,ingestion,rag,llm,agents,code_intelligence,ml,integrations/github,tasks,db,utils}` plus `tests/{unit,integration,api,rag,security}`, `alembic/`, `Dockerfile`, `pyproject.toml`.
- **Frontend** follows `frontend/src/{app,components/{ui,layout,navigation,feedback,common},features/{auth,dashboard,repositories,assistant,code-explorer,architecture,bug-investigation,pull-requests,risk-analytics,security,settings,evaluation,dependencies},hooks,lib,services,stores,types,utils,styles}` plus `tests/`.

## 3. Required Environment Variables & Services
- **PostgreSQL 16 + pgvector** (`DATABASE_URL`, defaults to local async SQLite for zero-config test/dev fallback if Postgres is not running, with full `pgvector` support when connected to Postgres).
- **Redis** (`REDIS_URL`, optional for local single-process mode; used for Celery/background worker coordination & caching in Docker Compose).
- **Security**: `SECRET_KEY` (JWT signing), `ENCRYPTION_KEY` (Fernet key for GitHub tokens at rest), `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`.
- **GitHub**: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_REDIRECT_URI` (plus optional personal access token connection per user).
- **LLM / Embeddings**: `LLM_PROVIDER` (`openai`, `anthropic`, `ollama`, `gemini`, `local_synthesizer`), `LLM_API_KEY`, `LLM_MODEL`, `EMBEDDING_PROVIDER` (`sentence_transformers`, `openai`, `local_tfidf`), `EMBEDDING_MODEL`.

## 4. Integration Risks & Mitigations
1. **Python 3.15 wheel compatibility**: Pin/verify `uv` Python 3.12 if C-extension wheels (`scikit-learn`, `tree-sitter`, `pydantic-core`) are not yet built for 3.15.
2. **Untrusted Repository Prompt Injection**: Wrap all retrieved code/docs in `<untrusted_repo_evidence>` tags, enforce system-level prompt boundaries, and validate citations against actual retrieved `code_chunks`.
3. **Zero-Fake-Data Guarantee**: Dashboard metrics, ML predictions, PR analyses, and AI citations derive strictly from indexed DB rows and real backend computation; untrained ML models explicitly state insufficient historical defect labels rather than fabricating scores.
4. **Windows Local Execution**: Support both Docker Compose (Postgres+pgvector, Redis, Celery, FastAPI, Frontend) and local single-command dev mode (`uv run` + `npm run dev`).

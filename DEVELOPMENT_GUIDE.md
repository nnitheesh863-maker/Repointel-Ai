# Development & Deployment Guide

## Running Tests
### Backend
```bash
cd backend
pytest -v
ruff check app tests
```
*(Note on Windows environments with Smart App Control blocking unsigned `.pyd` C-extensions under `OneDrive`: set `DISABLE_SQLALCHEMY_CEXT=1` or run inside Docker Compose.)*

### Frontend
```bash
cd frontend
npm run build
npm test
```

## Production Deployment
1. Copy `.env.example` to `.env` and set strong `SECRET_KEY`, `ENCRYPTION_KEY`, `GITHUB_WEBHOOK_SECRET`, and PostgreSQL credentials.
2. Run `docker compose up -d --build`.
3. Apply Alembic migrations inside the backend container:
   ```bash
   docker compose exec backend alembic upgrade head
   ```
4. Verify `/health` returns `{"status": "ok"}`.

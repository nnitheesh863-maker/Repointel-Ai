# Deployment Guide

See [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md) and [docker-compose.yml](docker-compose.yml) for containerized deployment with PostgreSQL 16 + `pgvector`, Redis, Celery worker, FastAPI, and Nginx-served React frontend.

## Checklist Before Production
- Set `ENVIRONMENT=production`, `DEBUG=false`, and restrict `CORS_ORIGINS` to your production domain.
- Terminate TLS/HTTPS at your reverse proxy or load balancer.
- Store `SECRET_KEY`, `ENCRYPTION_KEY`, `LLM_API_KEY`, and `GITHUB_CLIENT_SECRET` in a secret manager.
- Run `alembic upgrade head` on release.

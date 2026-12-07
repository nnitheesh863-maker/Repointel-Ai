# API Documentation

Base URL: `/api/v1` (OpenAPI interactive docs available at `/docs` and `/redoc`).

## Authentication (`/api/v1/auth`)
- `POST /auth/register` — Register a user (Argon2id hashed password) and issue access + refresh JWTs.
- `POST /auth/login` — Authenticate with JSON `{email, password}`.
- `POST /auth/token` — OAuth2 password form login for OpenAPI Swagger.
- `POST /auth/refresh` — Rotate session JTIs and issue fresh access + refresh tokens.
- `POST /auth/logout` — Revoke active `UserSession`.
- `GET /auth/me` — Return authenticated user profile.
- `GET /auth/github/start` & `POST /auth/github/callback` — GitHub OAuth flow with CSRF state validation.
- `POST /auth/github/connect-token` — Verify & store encrypted GitHub PAT server-side.

## Repositories & Ingestion (`/api/v1/repositories`, `/api/v1/webhooks`)
- `GET /repositories` — List repositories owned by the current user.
- `POST /repositories/connect` — Connect a GitHub `owner/repo` or local directory.
- `GET /repositories/{repository_id}` — Fetch repository details & branches.
- `POST /repositories/{repository_id}/branch` — Switch active branch.
- `DELETE /repositories/{repository_id}` — Delete repository and cascade indexed chunks/symbols.
- `POST /repositories/{repository_id}/index` — Trigger full or incremental (`{incremental: true}`) ingestion.
- `GET /repositories/{repository_id}/index-status` — List recent indexing jobs.
- `POST /webhooks/github` — HMAC-SHA256 verified, delivery-ID idempotent GitHub webhook receiver.

## AI Assistant (`/api/v1/assistant`)
- `POST /assistant/chat` — Run LangGraph repository Q&A and persist sources.
- `POST /assistant/chat/stream` — Server-Sent Events (`text/event-stream`) streaming `status`, `metadata`, `token`, and `done` events.
- `GET /assistant/conversations` & `GET /assistant/conversations/{id}` — Load history & retrieved sources.
- `DELETE /assistant/conversations/{id}` — Delete conversation.
- `POST /assistant/feedback` — Submit thumbs up/down feedback on an assistant message.

## Code Explorer, Architecture & Dependencies
- `GET /repositories/{repository_id}/files` & `GET /repositories/{repository_id}/files/content?path=...`
- `GET /repositories/{repository_id}/symbols`
- `GET /repositories/{repository_id}/dependencies`
- `GET /repositories/{repository_id}/architecture`

## Investigations, PRs, Security, ML Risk & Evaluations
- `GET /investigations`, `POST /investigations`, `GET /investigations/{id}`
- `GET /repositories/{repository_id}/pull-requests`, `POST /pull-requests/{id}/analyze`
- `GET /repositories/{repository_id}/security`
- `GET /analytics/overview`, `GET /analytics/risk`, `POST /repositories/{repository_id}/risk/train`
- `GET /evaluations`, `POST /evaluations/run`
- `GET /settings`, `PATCH /settings`

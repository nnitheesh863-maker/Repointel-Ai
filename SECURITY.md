# Security Architecture

- **Password Hashing**: Argon2id via `pwdlib[argon2]`.
- **Token & Session Security**: Short-lived JWT access tokens (`type="access"`) + refresh tokens (`type="refresh"`) backed by revocable `user_sessions` rows. Refresh tokens are rejected on access endpoints.
- **GitHub Token Protection**: GitHub OAuth & PAT tokens are encrypted at rest with Fernet (`ENCRYPTION_KEY` / derived from `SECRET_KEY`) and never exposed to frontend `localStorage` or API responses.
- **Tenant Isolation**: Every repository, file, symbol, conversation, investigation, PR, security scan, and evaluation endpoint enforces `repository.owner_id == current_user.id`.
- **API Hardening**: Request body size limits (`max_body_size`), sliding-window per-IP rate limiting (stricter on `/auth/login` and `/auth/register`), security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`), structured secret-redacted logging, and HMAC-SHA256 webhook signature validation.
- **AI Safety**: Untrusted repository evidence is isolated inside `<untrusted_repo_evidence>` delimiters, instruction-override strings are neutralized, agents have no shell execution tools, and citations are verified post-synthesis.

# Database Schema (MongoDB Atlas)

REPOINTEL AI stores normalized, tenant-isolated documents in **MongoDB Atlas** (`MONGODB_DB_NAME`, default `repointel_ai`) with atomic integer sequence counters (`counters` collection) and compound unique indexes initialized in `app/db/mongo.py`.

## Collections
1. `users` — User accounts, Argon2id password hashes, roles, LLM/embedding overrides (`id`, `email` unique).
2. `user_sessions` — Active JWT `jti` / `refresh_jti` tracking for session revocation & logout.
3. `github_installations` — Fernet-encrypted GitHub OAuth/PAT tokens bound to `user_id`.
4. `repositories` — Connected repositories, tenant owner (`owner_id`), active branch, stats.
5. `repository_branches` — Synced branch names and head commit SHAs.
6. `commits` — Commit metadata, churn stats, `is_bug_fix` label, changed paths JSON.
7. `repository_files` — Indexed source files with `content_hash`, language, line count, complexity.
8. `code_chunks` — Semantic AST chunks with `start_line`, `end_line`, `symbol_name`, and 384-d `embedding` vectors.
9. `code_symbols` — Functions, classes, methods, interfaces with signatures and complexity.
10. `dependency_edges` — Parsed imports (`source_file_path` → `target_file_path`).
11. `conversations` — User-scoped repository chat threads.
12. `messages` — User and assistant messages with workflow intent, confidence, latency, feedback.
13. `retrieved_sources` — Ranked retrieval evidence snapshots linked to each assistant message.
14. `indexing_jobs` — Progress, file counts, incremental flag, and idempotent `webhook_delivery_id`.
15. `pull_requests` — Synced PRs, diff metrics, risk score, missing tests, affected layers.
16. `risk_predictions` — File-level ML risk scores, model status, temporal metrics, top attributions.
17. `security_findings` — Static CWE security issues with file, line, snippet, and remediation.
18. `investigation_reports` — Persisted root-cause reports separating confirmed findings and hypotheses.
19. `evaluation_runs` — Recall@K, MRR, citation accuracy, faithfulness, correctness, and latency runs.

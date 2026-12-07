import hashlib
import json
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.code_intelligence.dependency_analyzer import resolve_import_to_repo_file
from app.code_intelligence.security_scanner import scan_file_for_security_issues
from app.code_intelligence.symbol_extractor import build_semantic_chunks
from app.code_intelligence.tree_sitter_parser import parse_source_file
from app.core.config import get_settings
from app.core.logging import get_logger
from app.core.security import decrypt_secret
from app.db.mongo import next_id
from app.integrations.github.client import GitHubClient
from app.rag.embeddings import generate_embeddings

logger = get_logger(__name__)

_IGNORED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    ".pytest_cache",
    ".ruff_cache",
    "coverage",
    "htmlcov",
    ".agents",
}

_ALLOWED_EXTENSIONS = {
    ".py",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".go",
    ".rs",
    ".java",
    ".sql",
    ".md",
    ".yml",
    ".yaml",
    ".toml",
    ".json",
    ".css",
    ".html",
    ".sh",
}

_IGNORED_FILENAMES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock", "uv.lock"}


def should_index_path(rel_path: str) -> bool:
    normalized = rel_path.replace("\\", "/").lstrip("./")
    parts = normalized.split("/")
    if any(part in _IGNORED_DIRS for part in parts[:-1]):
        return False
    filename = parts[-1]
    if filename in _IGNORED_FILENAMES:
        return False
    lower = filename.lower()
    return any(lower.endswith(ext) for ext in _ALLOWED_EXTENSIONS) or filename in {"Dockerfile", "Makefile"}


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="replace")).hexdigest()


def _is_bug_fix_commit(message: str) -> bool:
    lower = message.lower()
    return any(kw in lower for kw in ("fix", "bug", "hotfix", "patch", "resolve", "crash", "defect"))


async def _get_user_github_token(db: Any, user_id: int) -> str | None:
    inst = await db.github_installations.find_one(
        {"user_id": user_id, "is_active": True},
        sort=[("id", -1)],
    )
    if inst is None:
        return None
    return decrypt_secret(inst["encrypted_access_token"])


def _scan_local_repository(local_path: str) -> tuple[str, list[tuple[str, str]], list[dict]]:
    root = Path(local_path).resolve()
    if not root.exists() or not root.is_dir():
        raise FileNotFoundError(f"Local repository path not found: {local_path}")

    settings = get_settings()
    files: list[tuple[str, str]] = []
    for path in sorted(root.rglob("*")):
        if len(files) >= settings.max_repo_files:
            break
        if not path.is_file():
            continue
        rel = path.relative_to(root).as_posix()
        if not should_index_path(rel):
            continue
        if path.stat().st_size > settings.max_file_size_bytes:
            continue
        try:
            content = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        files.append((rel, content))

    commit_sha = "local-head"
    commits: list[dict] = []
    if (root / ".git").exists():
        try:
            head_out = subprocess.check_output(
                ["git", "-C", str(root), "rev-parse", "HEAD"],
                text=True,
                stderr=subprocess.DEVNULL,
            ).strip()
            if head_out:
                commit_sha = head_out

            log_out = subprocess.check_output(
                [
                    "git",
                    "-C",
                    str(root),
                    "log",
                    "-n",
                    "40",
                    "--numstat",
                    "--pretty=format:COMMIT|%H|%an|%ae|%aI|%s",
                ],
                text=True,
                stderr=subprocess.DEVNULL,
            )
            current: dict | None = None
            for line in log_out.splitlines():
                if line.startswith("COMMIT|"):
                    if current is not None:
                        commits.append(current)
                    _, sha, author, email, iso_dt, msg = (line.split("|", 5) + ["", "", "", "", ""])[:6]
                    current = {
                        "sha": sha,
                        "author_name": author or "unknown",
                        "author_email": email or None,
                        "committed_at": datetime.fromisoformat(iso_dt.replace("Z", "+00:00")),
                        "message": msg,
                        "additions": 0,
                        "deletions": 0,
                        "paths": [],
                    }
                elif current is not None and "\t" in line:
                    parts = line.split("\t")
                    if len(parts) == 3:
                        add_s, del_s, fpath = parts
                        current["additions"] += int(add_s) if add_s.isdigit() else 0
                        current["deletions"] += int(del_s) if del_s.isdigit() else 0
                        current["paths"].append(fpath)
            if current is not None:
                commits.append(current)
        except Exception:
            pass

    return commit_sha, files, commits


async def run_repository_indexing(
    db: Any,
    repository: dict[str, Any],
    job: dict[str, Any],
    incremental: bool = False,
) -> dict[str, Any]:
    """Ingest, Tree-sitter parse, chunk, embed, dependency-link, and security-scan a repository."""
    settings = get_settings()
    repo_id = repository["id"]
    now = datetime.now(UTC)

    await db.indexing_jobs.update_one(
        {"id": job["id"]},
        {"$set": {"status": "running", "started_at": now, "updated_at": now}},
    )
    await db.repositories.update_one(
        {"id": repo_id},
        {"$set": {"index_status": "running", "last_error": None, "updated_at": now}},
    )

    try:
        branch = job.get("branch") or repository["active_branch"]
        commit_sha = "head"
        source_files: list[tuple[str, str]] = []
        raw_commits: list[dict] = []

        if repository.get("local_path"):
            commit_sha, source_files, raw_commits = _scan_local_repository(repository["local_path"])
        else:
            token = await _get_user_github_token(db, repository["owner_id"])
            gh = GitHubClient(access_token=token)
            commit_sha, tree_entries = await gh.get_tree(repository["full_name"], branch)
            candidate_paths = [
                entry["path"]
                for entry in tree_entries
                if entry.get("type") == "blob"
                and int(entry.get("size", 0)) <= settings.max_file_size_bytes
                and should_index_path(str(entry["path"]))
            ][: min(settings.max_repo_files, 160)]

            for rel_path in candidate_paths:
                content = await gh.get_file_content(repository["full_name"], rel_path, commit_sha)
                if content:
                    source_files.append((rel_path, content))

            gh_commits = await gh.list_commits(repository["full_name"], branch, limit=25)
            for c_item in gh_commits[:15]:
                sha = str(c_item["sha"])
                detail = await gh.get_commit_detail(repository["full_name"], sha)
                stats = detail.get("stats", {})
                commit_meta = c_item.get("commit", {})
                author_meta = commit_meta.get("author", {})
                dt_str = str(author_meta.get("date") or datetime.now(UTC).isoformat())
                raw_commits.append(
                    {
                        "sha": sha,
                        "author_name": str(author_meta.get("name") or "unknown"),
                        "author_email": author_meta.get("email"),
                        "committed_at": datetime.fromisoformat(dt_str.replace("Z", "+00:00")),
                        "message": str(commit_meta.get("message") or ""),
                        "additions": int(stats.get("additions", 0)),
                        "deletions": int(stats.get("deletions", 0)),
                        "paths": [f["filename"] for f in detail.get("files", []) if "filename" in f],
                    }
                )

            gh_prs = await gh.list_pull_requests(repository["full_name"], state="all", limit=10)
            for pr_item in gh_prs:
                pr_num = int(pr_item["number"])
                pr_files = await gh.list_pull_request_files(repository["full_name"], pr_num)
                existing_pr = await db.pull_requests.find_one(
                    {"repository_id": repo_id, "pr_number": pr_num}
                )
                pr_payload = {
                    "repository_id": repo_id,
                    "pr_number": pr_num,
                    "title": str(pr_item.get("title") or "")[:400],
                    "author": str((pr_item.get("user") or {}).get("login") or "unknown"),
                    "state": str(pr_item.get("state") or "open"),
                    "head_branch": str((pr_item.get("head") or {}).get("ref") or ""),
                    "base_branch": str((pr_item.get("base") or {}).get("ref") or branch),
                    "html_url": str(pr_item.get("html_url") or ""),
                    "changed_files_count": len(pr_files),
                    "additions": sum(int(f.get("additions", 0)) for f in pr_files),
                    "deletions": sum(int(f.get("deletions", 0)) for f in pr_files),
                    "changed_files_json": [
                        {
                            "filename": f.get("filename"),
                            "status": f.get("status"),
                            "additions": f.get("additions", 0),
                            "deletions": f.get("deletions", 0),
                            "patch": (f.get("patch") or "")[:1500],
                        }
                        for f in pr_files
                    ],
                    "updated_at": datetime.now(UTC),
                }
                if existing_pr is None:
                    pr_payload["id"] = await next_id(db, "pull_requests")
                    pr_payload["created_at"] = datetime.now(UTC)
                    await db.pull_requests.insert_one(pr_payload)
                else:
                    await db.pull_requests.update_one(
                        {"id": existing_pr["id"]}, {"$set": pr_payload}
                    )

        # Upsert branch record
        existing_branch = await db.repository_branches.find_one(
            {"repository_id": repo_id, "name": branch}
        )
        if existing_branch is None:
            await db.repository_branches.insert_one(
                {
                    "id": await next_id(db, "repository_branches"),
                    "repository_id": repo_id,
                    "name": branch,
                    "head_sha": commit_sha,
                    "is_default": branch == repository["default_branch"],
                    "created_at": datetime.now(UTC),
                    "updated_at": datetime.now(UTC),
                }
            )
        else:
            await db.repository_branches.update_one(
                {"id": existing_branch["id"]},
                {"$set": {"head_sha": commit_sha, "updated_at": datetime.now(UTC)}},
            )

        # Upsert commits
        for c_data in raw_commits:
            exists_c = await db.commits.find_one(
                {"repository_id": repo_id, "sha": c_data["sha"]}
            )
            if exists_c is None:
                await db.commits.insert_one(
                    {
                        "id": await next_id(db, "commits"),
                        "repository_id": repo_id,
                        "sha": c_data["sha"],
                        "author_name": c_data["author_name"][:120],
                        "author_email": c_data.get("author_email"),
                        "message": c_data["message"],
                        "committed_at": c_data["committed_at"],
                        "additions": c_data["additions"],
                        "deletions": c_data["deletions"],
                        "files_changed": len(c_data["paths"]),
                        "is_bug_fix": _is_bug_fix_commit(c_data["message"]),
                        "changed_paths_json": json.dumps(c_data["paths"]),
                        "created_at": datetime.now(UTC),
                        "updated_at": datetime.now(UTC),
                    }
                )

        existing_files_rows = await db.repository_files.find(
            {"repository_id": repo_id, "branch": branch}
        ).to_list(length=5000)
        existing_by_path = {f["path"]: f for f in existing_files_rows}
        current_paths = {p for p, _ in source_files}

        # Delete removed files and their chunks/symbols
        removed_paths = [p for p in existing_by_path if p not in current_paths]
        if removed_paths:
            await db.repository_files.delete_many(
                {"repository_id": repo_id, "branch": branch, "path": {"$in": removed_paths}}
            )
            await db.code_chunks.delete_many(
                {"repository_id": repo_id, "branch": branch, "file_path": {"$in": removed_paths}}
            )
            await db.code_symbols.delete_many(
                {"repository_id": repo_id, "file_path": {"$in": removed_paths}}
            )

        await db.dependency_edges.delete_many({"repository_id": repo_id})
        await db.security_findings.delete_many({"repository_id": repo_id})

        owner = await db.users.find_one({"id": repository["owner_id"]})
        emb_provider = owner.get("embedding_provider_override") if owner else None

        files_total = len(source_files)
        total_chunks_created = 0
        pending_imports: list[tuple[str, str, str | None, int]] = []
        sec_docs: list[dict[str, Any]] = []

        for idx, (rel_path, content) in enumerate(source_files, start=1):
            c_hash = _sha256_text(content)
            parsed = parse_source_file(rel_path, content)

            for imp in parsed.imports:
                pending_imports.append((rel_path, imp.target, imp.symbol_name, imp.line_number))

            for sec in scan_file_for_security_issues(rel_path, content):
                sec_docs.append(
                    {
                        "id": await next_id(db, "security_findings"),
                        "repository_id": repo_id,
                        "file_path": sec.file_path,
                        "line_number": sec.line_number,
                        "rule_id": sec.rule_id,
                        "title": sec.title,
                        "severity": sec.severity,
                        "cwe_id": sec.cwe_id,
                        "evidence_snippet": sec.evidence_snippet,
                        "remediation": sec.remediation,
                        "finding_status": sec.finding_status,
                        "created_at": datetime.now(UTC),
                        "updated_at": datetime.now(UTC),
                    }
                )

            existing_file = existing_by_path.get(rel_path)
            if incremental and existing_file is not None and existing_file["content_hash"] == c_hash:
                continue

            if existing_file is not None:
                await db.repository_files.delete_one({"id": existing_file["id"]})
                await db.code_chunks.delete_many(
                    {"repository_id": repo_id, "branch": branch, "file_path": rel_path}
                )
                await db.code_symbols.delete_many(
                    {"repository_id": repo_id, "file_path": rel_path}
                )

            module_name = rel_path.rsplit(".", 1)[0].replace("/", ".")
            file_id = await next_id(db, "repository_files")
            file_doc = {
                "id": file_id,
                "repository_id": repo_id,
                "branch": branch,
                "path": rel_path,
                "language": parsed.language,
                "module_name": module_name[:255],
                "content_hash": c_hash,
                "commit_sha": commit_sha,
                "size_bytes": len(content.encode("utf-8", errors="replace")),
                "line_count": parsed.line_count,
                "complexity_score": parsed.complexity_score,
                "content": content,
                "created_at": datetime.now(UTC),
                "updated_at": datetime.now(UTC),
            }
            await db.repository_files.insert_one(file_doc)

            if parsed.symbols:
                sym_docs = []
                for sym in parsed.symbols:
                    sym_docs.append(
                        {
                            "id": await next_id(db, "code_symbols"),
                            "repository_id": repo_id,
                            "file_id": file_id,
                            "file_path": rel_path,
                            "name": sym.name[:255],
                            "qualified_name": sym.qualified_name[:500],
                            "kind": sym.kind,
                            "signature": sym.signature[:500] if sym.signature else None,
                            "docstring": sym.docstring,
                            "start_line": sym.start_line,
                            "end_line": sym.end_line,
                            "complexity": sym.complexity,
                            "created_at": datetime.now(UTC),
                            "updated_at": datetime.now(UTC),
                        }
                    )
                await db.code_symbols.insert_many(sym_docs)

            semantic_chunks = build_semantic_chunks(
                file_path=rel_path,
                content=content,
                branch=branch,
                commit_hash=commit_sha,
                parsed=parsed,
            )
            if semantic_chunks:
                vectors = await generate_embeddings(
                    [f"{ch.file_path}\n{ch.symbol_name or ''}\n{ch.content}" for ch in semantic_chunks],
                    provider_override=emb_provider,
                )
                chunk_docs = []
                for ch, vec in zip(semantic_chunks, vectors, strict=True):
                    chunk_docs.append(
                        {
                            "id": await next_id(db, "code_chunks"),
                            "repository_id": repo_id,
                            "file_id": file_id,
                            "file_path": ch.file_path,
                            "branch": ch.branch,
                            "commit_hash": ch.commit_hash,
                            "language": ch.language,
                            "chunk_type": ch.chunk_type,
                            "symbol_name": ch.symbol_name,
                            "parent_module": ch.parent_module,
                            "start_line": ch.start_line,
                            "end_line": ch.end_line,
                            "content": ch.content,
                            "content_hash": ch.content_hash,
                            "token_estimate": ch.token_estimate,
                            "embedding": vec,
                            "created_at": datetime.now(UTC),
                            "updated_at": datetime.now(UTC),
                        }
                    )
                    total_chunks_created += 1
                await db.code_chunks.insert_many(chunk_docs)

        if sec_docs:
            await db.security_findings.insert_many(sec_docs)

        seen_edges: set[tuple[str, str, str]] = set()
        edge_docs: list[dict[str, Any]] = []
        for src_path, target, sym_name, line_no in pending_imports:
            edge_key = (src_path, target, "import")
            if edge_key in seen_edges:
                continue
            seen_edges.add(edge_key)
            resolved_target = resolve_import_to_repo_file(src_path, target, current_paths)
            edge_docs.append(
                {
                    "id": await next_id(db, "dependency_edges"),
                    "repository_id": repo_id,
                    "source_file_path": src_path,
                    "target_path_or_module": target[:500],
                    "target_file_path": resolved_target,
                    "edge_type": "import",
                    "symbol_name": sym_name[:255] if sym_name else None,
                    "line_number": line_no,
                    "created_at": datetime.now(UTC),
                    "updated_at": datetime.now(UTC),
                }
            )
        if edge_docs:
            await db.dependency_edges.insert_many(edge_docs)

        total_chunks_in_db = await db.code_chunks.count_documents(
            {"repository_id": repo_id, "branch": branch}
        )
        total_symbols_in_db = await db.code_symbols.count_documents({"repository_id": repo_id})

        finished_at = datetime.now(UTC)
        await db.repositories.update_one(
            {"id": repo_id},
            {
                "$set": {
                    "index_status": "completed",
                    "last_indexed_at": finished_at,
                    "last_indexed_commit": commit_sha,
                    "total_files": files_total,
                    "total_chunks": total_chunks_in_db,
                    "total_symbols": total_symbols_in_db,
                    "updated_at": finished_at,
                }
            },
        )
        await db.indexing_jobs.update_one(
            {"id": job["id"]},
            {
                "$set": {
                    "status": "completed",
                    "commit_sha": commit_sha,
                    "files_total": files_total,
                    "files_processed": files_total,
                    "chunks_created": total_chunks_created,
                    "progress_percent": 100,
                    "completed_at": finished_at,
                    "updated_at": finished_at,
                }
            },
        )
        updated_job = await db.indexing_jobs.find_one({"id": job["id"]})
        logger.info(
            "repository_indexed",
            repository_id=repo_id,
            files=files_total,
            chunks=total_chunks_in_db,
        )
        return updated_job

    except Exception as exc:
        logger.error("repository_indexing_failed", repository_id=repo_id, error=str(exc))
        err_now = datetime.now(UTC)
        await db.repositories.update_one(
            {"id": repo_id},
            {"$set": {"index_status": "failed", "last_error": str(exc)[:1000], "updated_at": err_now}},
        )
        await db.indexing_jobs.update_one(
            {"id": job["id"]},
            {
                "$set": {
                    "status": "failed",
                    "error_message": str(exc)[:1000],
                    "completed_at": err_now,
                    "updated_at": err_now,
                }
            },
        )
        return await db.indexing_jobs.find_one({"id": job["id"]})

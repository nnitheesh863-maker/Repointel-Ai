import hashlib
import json
import shutil
import subprocess
import tempfile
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
from app.db.mongo import allocate_ids, next_id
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
    ".txt",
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
    return any(lower.endswith(ext) for ext in _ALLOWED_EXTENSIONS) or filename in {
        "Dockerfile",
        "Makefile",
        "README",
        "LICENSE",
        "CHANGELOG",
    }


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
                        "files_detail": [],
                    }
                elif current is not None and "\t" in line:
                    parts = line.split("\t")
                    if len(parts) == 3:
                        add_s, del_s, fpath = parts
                        add_i = int(add_s) if add_s.isdigit() else 0
                        del_i = int(del_s) if del_s.isdigit() else 0
                        current["additions"] += add_i
                        current["deletions"] += del_i
                        current["paths"].append(fpath)
                        current["files_detail"].append(
                            {
                                "filename": fpath,
                                "status": "modified",
                                "additions": add_i,
                                "deletions": del_i,
                            }
                        )
            if current is not None:
                commits.append(current)
        except Exception:
            pass

    return commit_sha, files, commits


def _clone_github_repo_to_temp(
    full_name: str,
    branch: str,
    access_token: str | None = None,
    depth: int = 50,
) -> tuple[str, list[tuple[str, str]], list[dict]]:
    """Shallow-clone a GitHub repository locally to read all files and git log commits without REST rate limits."""
    tmp_dir = tempfile.mkdtemp(prefix="repointel_clone_")
    try:
        clone_url = (
            f"https://x-access-token:{access_token}@github.com/{full_name}.git"
            if access_token
            else f"https://github.com/{full_name}.git"
        )
        try:
            subprocess.check_call(
                [
                    "git",
                    "clone",
                    "--depth",
                    str(depth),
                    "--single-branch",
                    "--branch",
                    branch,
                    clone_url,
                    tmp_dir,
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=60,
            )
        except subprocess.CalledProcessError:
            shutil.rmtree(tmp_dir, ignore_errors=True)
            Path(tmp_dir).mkdir(parents=True, exist_ok=True)
            subprocess.check_call(
                ["git", "clone", "--depth", str(depth), clone_url, tmp_dir],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=60,
            )
        return _scan_local_repository(tmp_dir)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


async def sync_repository_commits(
    db: Any,
    repository: dict[str, Any],
    branch: str | None = None,
    limit: int = 50,
    detail_limit: int = 20,
) -> int:
    """Fetch commits from GitHub or local git and upsert them into MongoDB."""
    repo_id = repository["id"]
    target_branch = branch or repository["active_branch"]
    raw_commits: list[dict] = []

    if repository.get("local_path"):
        _, _, raw_commits = _scan_local_repository(repository["local_path"])
    else:
        token = await _get_user_github_token(db, repository["owner_id"])
        effective_detail_limit = detail_limit if token else 5
        try:
            gh = GitHubClient(access_token=token)
            gh_commits = await gh.list_commits(repository["full_name"], target_branch, limit=limit)
            for idx, c_item in enumerate(gh_commits):
                sha = str(c_item["sha"])
                commit_meta = c_item.get("commit", {})
                author_meta = commit_meta.get("author", {})
                dt_str = str(author_meta.get("date") or datetime.now(UTC).isoformat())
                additions = 0
                deletions = 0
                paths: list[str] = []
                files_detail: list[dict] = []

                if idx < effective_detail_limit:
                    try:
                        detail = await gh.get_commit_detail(repository["full_name"], sha)
                        stats = detail.get("stats", {})
                        additions = int(stats.get("additions", 0))
                        deletions = int(stats.get("deletions", 0))
                        for f in detail.get("files", []):
                            if "filename" in f:
                                paths.append(f["filename"])
                                files_detail.append(
                                    {
                                        "filename": f["filename"],
                                        "status": f.get("status", "modified"),
                                        "additions": int(f.get("additions", 0)),
                                        "deletions": int(f.get("deletions", 0)),
                                    }
                                )
                    except Exception:
                        pass

                raw_commits.append(
                    {
                        "sha": sha,
                        "author_name": str(author_meta.get("name") or "unknown"),
                        "author_email": author_meta.get("email"),
                        "committed_at": datetime.fromisoformat(dt_str.replace("Z", "+00:00")),
                        "message": str(commit_meta.get("message") or ""),
                        "additions": additions,
                        "deletions": deletions,
                        "paths": paths,
                        "files_detail": files_detail,
                        "html_url": c_item.get("html_url")
                        or f"https://github.com/{repository['full_name']}/commit/{sha}",
                    }
                )
        except Exception:
            # Fall back to git clone log if GitHub REST API is unauthenticated/rate-limited
            _, _, raw_commits = _clone_github_repo_to_temp(
                repository["full_name"], target_branch, access_token=token, depth=limit
            )

    inserted_or_updated = 0
    now = datetime.now(UTC)
    for c_data in raw_commits:
        exists_c = await db.commits.find_one({"repository_id": repo_id, "sha": c_data["sha"]})
        payload = {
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
            "changed_files_detail": c_data.get("files_detail", []),
            "html_url": c_data.get("html_url"),
            "updated_at": now,
        }
        if exists_c is None:
            payload["id"] = await next_id(db, "commits")
            payload["created_at"] = now
            await db.commits.insert_one(payload)
            inserted_or_updated += 1
        elif not exists_c.get("changed_files_detail") and payload["changed_files_detail"]:
            await db.commits.update_one({"id": exists_c["id"]}, {"$set": payload})
            inserted_or_updated += 1
    return inserted_or_updated


async def sync_repository_pull_requests(
    db: Any,
    repository: dict[str, Any],
    limit: int = 10,
) -> int:
    """Fetch pull requests and changed file diffs from GitHub and upsert into MongoDB."""
    if repository.get("local_path"):
        return 0
    repo_id = repository["id"]
    token = await _get_user_github_token(db, repository["owner_id"])
    gh = GitHubClient(access_token=token)
    try:
        gh_prs = await gh.list_pull_requests(repository["full_name"], state="all", limit=limit)
    except Exception:
        return 0

    synced = 0
    for pr_item in gh_prs:
        pr_num = int(pr_item["number"])
        try:
            pr_files = await gh.list_pull_request_files(repository["full_name"], pr_num)
        except Exception:
            pr_files = []
        existing_pr = await db.pull_requests.find_one({"repository_id": repo_id, "pr_number": pr_num})
        pr_payload = {
            "repository_id": repo_id,
            "pr_number": pr_num,
            "title": str(pr_item.get("title") or "")[:400],
            "author": str((pr_item.get("user") or {}).get("login") or "unknown"),
            "state": str(pr_item.get("state") or "open"),
            "head_branch": str((pr_item.get("head") or {}).get("ref") or ""),
            "base_branch": str((pr_item.get("base") or {}).get("ref") or repository["active_branch"]),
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
            await db.pull_requests.update_one({"id": existing_pr["id"]}, {"$set": pr_payload})
        synced += 1
    return synced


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
            try:
                commit_sha, source_files, raw_commits = _clone_github_repo_to_temp(
                    repository["full_name"], branch, access_token=token, depth=50
                )
            except Exception:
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

            await sync_repository_pull_requests(db, repository, limit=10)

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

        # Bulk upsert commits
        existing_commits = await db.commits.find({"repository_id": repo_id}).to_list(length=5000)
        existing_commit_by_sha = {c["sha"]: c for c in existing_commits}
        new_commit_shas = [c["sha"] for c in raw_commits if c["sha"] not in existing_commit_by_sha]
        new_commit_ids = await allocate_ids(db, "commits", len(new_commit_shas))
        new_commit_id_iter = iter(new_commit_ids)
        commits_to_insert: list[dict[str, Any]] = []

        for c_data in raw_commits:
            exists_c = existing_commit_by_sha.get(c_data["sha"])
            commit_payload = {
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
                "changed_files_detail": c_data.get("files_detail", []),
                "html_url": c_data.get("html_url")
                or f"https://github.com/{repository['full_name']}/commit/{c_data['sha']}",
                "updated_at": datetime.now(UTC),
            }
            if exists_c is None:
                commit_payload["id"] = next(new_commit_id_iter)
                commit_payload["created_at"] = datetime.now(UTC)
                commits_to_insert.append(commit_payload)
            elif not exists_c.get("changed_files_detail") and commit_payload["changed_files_detail"]:
                await db.commits.update_one({"id": exists_c["id"]}, {"$set": commit_payload})
        if commits_to_insert:
            await db.commits.insert_many(commits_to_insert)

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
        pending_imports: list[tuple[str, str, str | None, int]] = []
        raw_sec_issues: list[Any] = []
        paths_to_replace: list[str] = []
        staged_files: list[tuple[dict[str, Any], list[Any], list[Any]]] = []

        for rel_path, content in source_files:
            c_hash = _sha256_text(content)
            parsed = parse_source_file(rel_path, content)

            for imp in parsed.imports:
                pending_imports.append((rel_path, imp.target, imp.symbol_name, imp.line_number))

            raw_sec_issues.extend(scan_file_for_security_issues(rel_path, content))

            existing_file = existing_by_path.get(rel_path)
            if incremental and existing_file is not None and existing_file["content_hash"] == c_hash:
                continue

            if existing_file is not None:
                paths_to_replace.append(rel_path)

            module_name = rel_path.rsplit(".", 1)[0].replace("/", ".")
            file_meta = {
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
            semantic_chunks = build_semantic_chunks(
                file_path=rel_path,
                content=content,
                branch=branch,
                commit_hash=commit_sha,
                parsed=parsed,
            )
            staged_files.append((file_meta, parsed.symbols, semantic_chunks))

        if paths_to_replace:
            await db.repository_files.delete_many(
                {"repository_id": repo_id, "branch": branch, "path": {"$in": paths_to_replace}}
            )
            await db.code_chunks.delete_many(
                {"repository_id": repo_id, "branch": branch, "file_path": {"$in": paths_to_replace}}
            )
            await db.code_symbols.delete_many(
                {"repository_id": repo_id, "file_path": {"$in": paths_to_replace}}
            )

        file_ids = await allocate_ids(db, "repository_files", len(staged_files))
        total_sym_count = sum(len(syms) for _, syms, _ in staged_files)
        sym_ids = iter(await allocate_ids(db, "code_symbols", total_sym_count))
        total_chunk_count = sum(len(chs) for _, _, chs in staged_files)
        chunk_ids = iter(await allocate_ids(db, "code_chunks", total_chunk_count))

        all_chunks_flat: list[tuple[int, Any]] = []
        file_docs: list[dict[str, Any]] = []
        sym_docs: list[dict[str, Any]] = []

        for file_id, (file_meta, parsed_syms, sem_chunks) in zip(file_ids, staged_files, strict=True):
            file_meta["id"] = file_id
            file_docs.append(file_meta)
            for sym in parsed_syms:
                sym_docs.append(
                    {
                        "id": next(sym_ids),
                        "repository_id": repo_id,
                        "file_id": file_id,
                        "file_path": file_meta["path"],
                        "name": sym.name[:255],
                        "qualified_name": sym.qualified_name[:500],
                        "kind": sym.kind,
                        "signature": sym.signature[:500] if sym.signature else None,
                        "docstring": sym.docstring,
                        "start_line": sym.start_line,
                        "end_line": sym.end_line,
                        "complexity": sym.complexity,
                        "created_at": file_meta["created_at"],
                        "updated_at": file_meta["updated_at"],
                    }
                )
            for ch in sem_chunks:
                all_chunks_flat.append((file_id, ch))

        if file_docs:
            await db.repository_files.insert_many(file_docs)
        if sym_docs:
            await db.code_symbols.insert_many(sym_docs)

        total_chunks_created = 0
        if all_chunks_flat:
            vectors = await generate_embeddings(
                [
                    f"{ch.file_path}\n{ch.symbol_name or ''}\n{ch.content}"
                    for _, ch in all_chunks_flat
                ],
                provider_override=emb_provider,
            )
            chunk_docs = []
            chunk_now = datetime.now(UTC)
            for (file_id, ch), vec in zip(all_chunks_flat, vectors, strict=True):
                chunk_docs.append(
                    {
                        "id": next(chunk_ids),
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
                        "created_at": chunk_now,
                        "updated_at": chunk_now,
                    }
                )
                total_chunks_created += 1
            await db.code_chunks.insert_many(chunk_docs)

        if raw_sec_issues:
            sec_ids = iter(await allocate_ids(db, "security_findings", len(raw_sec_issues)))
            sec_now = datetime.now(UTC)
            sec_docs = [
                {
                    "id": next(sec_ids),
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
                    "created_at": sec_now,
                    "updated_at": sec_now,
                }
                for sec in raw_sec_issues
            ]
            await db.security_findings.insert_many(sec_docs)

        seen_edges: set[tuple[str, str, str]] = set()
        unique_imports: list[tuple[str, str, str | None, int]] = []
        for src_path, target, sym_name, line_no in pending_imports:
            edge_key = (src_path, target, "import")
            if edge_key not in seen_edges:
                seen_edges.add(edge_key)
                unique_imports.append((src_path, target, sym_name, line_no))

        if unique_imports:
            edge_ids = iter(await allocate_ids(db, "dependency_edges", len(unique_imports)))
            edge_now = datetime.now(UTC)
            edge_docs = [
                {
                    "id": next(edge_ids),
                    "repository_id": repo_id,
                    "source_file_path": src_path,
                    "target_path_or_module": target[:500],
                    "target_file_path": resolve_import_to_repo_file(src_path, target, current_paths),
                    "edge_type": "import",
                    "symbol_name": sym_name[:255] if sym_name else None,
                    "line_number": line_no,
                    "created_at": edge_now,
                    "updated_at": edge_now,
                }
                for src_path, target, sym_name, line_no in unique_imports
            ]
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

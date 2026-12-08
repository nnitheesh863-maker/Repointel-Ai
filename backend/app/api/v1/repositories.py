import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, status

from app.api.dependencies import CurrentUserDep, OwnedRepositoryDep, get_current_user
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationAppError
from app.core.security import decrypt_secret, verify_github_webhook_signature
from app.db.mongo import DbDep, next_id
from app.ingestion.pipeline import (
    run_repository_indexing,
    sync_repository_commits,
    sync_repository_pull_requests,
)
from app.integrations.github.client import GitHubClient
from app.schemas.repository import (
    BranchSwitchRequest,
    CommitResponse,
    IndexingJobResponse,
    RepositoryConnectRequest,
    RepositoryDetailResponse,
    RepositoryResponse,
    TriggerIndexRequest,
)

router = APIRouter(
    prefix="/repositories",
    tags=["repositories"],
    dependencies=[Depends(get_current_user)],
)

webhook_router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.get("", response_model=list[RepositoryResponse])
async def list_repositories(
    current_user: CurrentUserDep,
    db: DbDep,
) -> list[RepositoryResponse]:
    repos = (
        await db.repositories.find({"owner_id": current_user["id"]})
        .sort("updated_at", -1)
        .to_list(length=200)
    )
    return [RepositoryResponse.model_validate(r) for r in repos]


def _extract_repo_and_branch(raw_value: str) -> tuple[str, str | None]:
    value = raw_value.strip().split("?", 1)[0].split("#", 1)[0].strip().strip("/")
    for prefix in ("https://github.com/", "http://github.com/", "github.com/"):
        if value.lower().startswith(prefix):
            value = value[len(prefix) :]
            break
    if value.endswith(".git"):
        value = value[:-4]
    parts = [p for p in value.split("/") if p]
    if len(parts) < 2:
        raise ValidationAppError("Repository must be in 'owner/repo' format or a GitHub repository URL")
    branch_from_url: str | None = None
    if len(parts) >= 4 and parts[2] == "tree":
        branch_from_url = "/".join(parts[3:])
    return f"{parts[0]}/{parts[1]}", branch_from_url


def _normalize_repo_full_name(raw_value: str) -> str:
    full_name, _ = _extract_repo_and_branch(raw_value)
    return full_name


@router.post("/connect", response_model=RepositoryDetailResponse, status_code=status.HTTP_201_CREATED)
async def connect_repository(
    payload: RepositoryConnectRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> RepositoryDetailResponse:
    full_name, url_branch = _extract_repo_and_branch(payload.full_name)
    requested_branch = payload.branch.strip() if payload.branch and payload.branch.strip() else url_branch

    existing = await db.repositories.find_one(
        {"owner_id": current_user["id"], "full_name": full_name}
    )
    if existing is not None:
        raise ConflictError(f"Repository '{full_name}' is already connected")

    github_owner, repo_name = full_name.split("/", 1)
    now = datetime.now(UTC)
    repo_id = await next_id(db, "repositories")

    if payload.local_path:
        resolved = Path(payload.local_path).resolve()
        if not resolved.exists() or not resolved.is_dir():
            raise ValidationAppError("Provided local_path does not exist or is not a directory")
        default_branch = requested_branch or "main"
        repo_doc = {
            "id": repo_id,
            "owner_id": current_user["id"],
            "installation_id": None,
            "github_repo_id": None,
            "full_name": full_name,
            "name": repo_name,
            "github_owner": github_owner,
            "description": f"Local repository connected from {resolved.name}",
            "html_url": f"https://github.com/{full_name}",
            "default_branch": default_branch,
            "active_branch": default_branch,
            "is_private": False,
            "primary_language": "Python",
            "stars_count": 0,
            "index_status": "pending",
            "last_indexed_at": None,
            "last_indexed_commit": None,
            "last_error": None,
            "total_files": 0,
            "total_chunks": 0,
            "total_symbols": 0,
            "local_path": str(resolved),
            "created_at": now,
            "updated_at": now,
        }
        await db.repositories.insert_one(repo_doc)
        branch_doc = {
            "id": await next_id(db, "repository_branches"),
            "repository_id": repo_id,
            "name": default_branch,
            "head_sha": "local-head",
            "is_default": True,
            "created_at": now,
            "updated_at": now,
        }
        await db.repository_branches.insert_one(branch_doc)
        branches_rows = [branch_doc]
    else:
        inst = await db.github_installations.find_one(
            {"user_id": current_user["id"], "is_active": True},
            sort=[("id", -1)],
        )
        token = decrypt_secret(inst["encrypted_access_token"]) if inst else None
        gh = GitHubClient(access_token=token)
        try:
            meta = await gh.get_repository(full_name)
            branches = await gh.list_branches(meta.full_name)
            active_branch = requested_branch or meta.default_branch
            repo_doc = {
                "id": repo_id,
                "owner_id": current_user["id"],
                "installation_id": inst["id"] if inst else None,
                "github_repo_id": meta.github_repo_id,
                "full_name": meta.full_name,
                "name": meta.name,
                "github_owner": meta.owner,
                "description": meta.description,
                "html_url": meta.html_url,
                "default_branch": meta.default_branch,
                "active_branch": active_branch,
                "is_private": meta.is_private,
                "primary_language": meta.primary_language,
                "stars_count": meta.stars_count,
                "index_status": "pending",
                "last_indexed_at": None,
                "last_indexed_commit": None,
                "last_error": None,
                "total_files": 0,
                "total_chunks": 0,
                "total_symbols": 0,
                "local_path": None,
                "created_at": now,
                "updated_at": now,
            }
        except Exception as exc:
            # Fallback via git ls-remote when unauthenticated GitHub REST API hits 403 rate limit
            import subprocess

            remote_url = (
                f"https://x-access-token:{token}@github.com/{full_name}.git"
                if token
                else f"https://github.com/{full_name}.git"
            )
            ls_head = subprocess.check_output(
                ["git", "ls-remote", "--symref", remote_url, "HEAD"],
                text=True,
                stderr=subprocess.DEVNULL,
                timeout=15,
            )
            ls_heads = subprocess.check_output(
                ["git", "ls-remote", "--heads", remote_url],
                text=True,
                stderr=subprocess.DEVNULL,
                timeout=15,
            )
            default_branch = ""
            for line in ls_head.splitlines():
                if line.startswith("ref: refs/heads/"):
                    default_branch = line.split("\t", 1)[0].removeprefix("ref: refs/heads/").strip()
                    break
            branches = []
            for line in ls_heads.splitlines():
                if "\trefs/heads/" in line:
                    sha, ref = line.split("\t", 1)
                    branches.append({"name": ref.removeprefix("refs/heads/").strip(), "head_sha": sha.strip()})
            if not branches:
                raise NotFoundError("Repository not found or has no branches") from exc
            branch_names = [b["name"] for b in branches]
            if not default_branch or default_branch not in branch_names:
                default_branch = "main" if "main" in branch_names else branch_names[0]
            active_branch = requested_branch or default_branch
            repo_doc = {
                "id": repo_id,
                "owner_id": current_user["id"],
                "installation_id": inst["id"] if inst else None,
                "github_repo_id": None,
                "full_name": full_name,
                "name": repo_name,
                "github_owner": github_owner,
                "description": f"GitHub repository {full_name}",
                "html_url": f"https://github.com/{full_name}",
                "default_branch": default_branch,
                "active_branch": active_branch,
                "is_private": bool(token),
                "primary_language": None,
                "stars_count": 0,
                "index_status": "pending",
                "last_indexed_at": None,
                "last_indexed_commit": None,
                "last_error": None,
                "total_files": 0,
                "total_chunks": 0,
                "total_symbols": 0,
                "local_path": None,
                "created_at": now,
                "updated_at": now,
            }
        await db.repositories.insert_one(repo_doc)
        branches_rows = []
        for b in branches:
            b_doc = {
                "id": await next_id(db, "repository_branches"),
                "repository_id": repo_id,
                "name": b["name"],
                "head_sha": b["head_sha"],
                "is_default": b["name"] == repo_doc["default_branch"],
                "created_at": now,
                "updated_at": now,
            }
            branches_rows.append(b_doc)
        if branches_rows:
            await db.repository_branches.insert_many(branches_rows)

    try:
        await sync_repository_commits(db, repo_doc, branch=repo_doc["active_branch"], limit=30, detail_limit=10)
    except Exception as exc:
        # Commit sync failure should not block initial repository connection
        from app.core.logging import get_logger
        get_logger(__name__).warning("initial_commit_sync_failed", repository=full_name, error=str(exc))

    if not payload.local_path:
        try:
            await sync_repository_pull_requests(db, repo_doc, limit=10)
        except Exception as exc:
            from app.core.logging import get_logger
            get_logger(__name__).warning("initial_pr_sync_failed", repository=full_name, error=str(exc))

    return RepositoryDetailResponse.model_validate({**repo_doc, "branches": branches_rows})


@router.post("/{repository_id}/github/sync", response_model=RepositoryDetailResponse)
async def sync_github_repository(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> RepositoryDetailResponse:
    """Refresh repository metadata, branches, commits, and pull requests from GitHub."""
    now = datetime.now(UTC)
    if not repo.get("local_path"):
        inst = await db.github_installations.find_one(
            {"user_id": repo["owner_id"], "is_active": True},
            sort=[("id", -1)],
        )
        token = decrypt_secret(inst["encrypted_access_token"]) if inst else None
        gh = GitHubClient(access_token=token)
        try:
            meta = await gh.get_repository(repo["full_name"])
            branches = await gh.list_branches(meta.full_name)
            await db.repositories.update_one(
                {"id": repo["id"]},
                {
                    "$set": {
                        "description": meta.description,
                        "stars_count": meta.stars_count,
                        "primary_language": meta.primary_language,
                        "default_branch": meta.default_branch,
                        "updated_at": now,
                    }
                },
            )
            for b in branches:
                existing_b = await db.repository_branches.find_one(
                    {"repository_id": repo["id"], "name": b["name"]}
                )
                if existing_b is None:
                    await db.repository_branches.insert_one(
                        {
                            "id": await next_id(db, "repository_branches"),
                            "repository_id": repo["id"],
                            "name": b["name"],
                            "head_sha": b["head_sha"],
                            "is_default": b["name"] == meta.default_branch,
                            "created_at": now,
                            "updated_at": now,
                        }
                    )
                else:
                    await db.repository_branches.update_one(
                        {"id": existing_b["id"]},
                        {"$set": {"head_sha": b["head_sha"], "updated_at": now}},
                    )
        except Exception:
            pass

    updated_repo = await db.repositories.find_one({"id": repo["id"]}) or repo
    await sync_repository_commits(
        db, updated_repo, branch=updated_repo["active_branch"], limit=50, detail_limit=20
    )
    if not updated_repo.get("local_path"):
        await sync_repository_pull_requests(db, updated_repo, limit=15)

    branches_rows = await db.repository_branches.find({"repository_id": repo["id"]}).to_list(length=100)
    return RepositoryDetailResponse.model_validate({**updated_repo, "branches": branches_rows})


@router.get("/{repository_id}", response_model=RepositoryDetailResponse)
async def get_repository(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> RepositoryDetailResponse:
    branches = await db.repository_branches.find({"repository_id": repo["id"]}).to_list(length=100)
    return RepositoryDetailResponse.model_validate({**repo, "branches": branches})


@router.post("/{repository_id}/branch", response_model=RepositoryResponse)
async def switch_repository_branch(
    payload: BranchSwitchRequest,
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> RepositoryResponse:
    now = datetime.now(UTC)
    new_branch = payload.branch.strip()
    await db.repositories.update_one(
        {"id": repo["id"]},
        {"$set": {"active_branch": new_branch, "updated_at": now}},
    )
    updated = await db.repositories.find_one({"id": repo["id"]})
    return RepositoryResponse.model_validate(updated)


@router.delete("/{repository_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_repository(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> None:
    repo_id = repo["id"]
    await db.repositories.delete_one({"id": repo_id})
    for col_name in (
        "repository_branches",
        "commits",
        "repository_files",
        "code_chunks",
        "code_symbols",
        "dependency_edges",
        "indexing_jobs",
        "pull_requests",
        "risk_predictions",
        "security_findings",
        "investigation_reports",
        "evaluation_runs",
        "conversations",
    ):
        await db[col_name].delete_many({"repository_id": repo_id})


@router.post("/{repository_id}/index", response_model=IndexingJobResponse)
async def trigger_repository_index(
    repo: OwnedRepositoryDep,
    db: DbDep,
    payload: TriggerIndexRequest | None = None,
) -> IndexingJobResponse:
    branch = payload.branch if payload and payload.branch else repo["active_branch"]
    incremental = payload.incremental if payload else False
    now = datetime.now(UTC)
    job_doc = {
        "id": await next_id(db, "indexing_jobs"),
        "repository_id": repo["id"],
        "branch": branch,
        "commit_sha": None,
        "status": "pending",
        "progress_percent": 0,
        "files_processed": 0,
        "files_total": 0,
        "chunks_created": 0,
        "incremental": incremental,
        "webhook_delivery_id": None,
        "error_message": None,
        "started_at": None,
        "completed_at": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.indexing_jobs.insert_one(job_doc)

    completed_job = await run_repository_indexing(db, repo, job_doc, incremental=incremental)
    return IndexingJobResponse.model_validate(completed_job)


@router.get("/{repository_id}/index-status", response_model=list[IndexingJobResponse])
async def get_index_status(
    repo: OwnedRepositoryDep,
    db: DbDep,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
) -> list[IndexingJobResponse]:
    jobs = (
        await db.indexing_jobs.find({"repository_id": repo["id"]})
        .sort("id", -1)
        .limit(limit)
        .to_list(length=limit)
    )
    return [IndexingJobResponse.model_validate(j) for j in jobs]


def _serialize_commit(doc: dict) -> CommitResponse:
    raw_paths = doc.get("changed_paths_json")
    paths = json.loads(raw_paths) if isinstance(raw_paths, str) and raw_paths else []
    return CommitResponse.model_validate(
        {
            **doc,
            "changed_paths": paths,
            "changed_files_detail": doc.get("changed_files_detail") or [],
        }
    )


@router.get("/{repository_id}/commits", response_model=list[CommitResponse])
async def list_repository_commits(
    repo: OwnedRepositoryDep,
    db: DbDep,
    q: Annotated[str | None, Query(max_length=200)] = None,
    bug_fix_only: bool = False,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[CommitResponse]:
    filt: dict = {"repository_id": repo["id"]}
    if bug_fix_only:
        filt["is_bug_fix"] = True
    commits = (
        await db.commits.find(filt)
        .sort("committed_at", -1)
        .limit(limit)
        .to_list(length=limit)
    )
    if q:
        ql = q.lower()
        commits = [
            c
            for c in commits
            if ql in c["message"].lower()
            or ql in c["author_name"].lower()
            or ql in c["sha"].lower()
        ]
    return [_serialize_commit(c) for c in commits]


@router.post("/{repository_id}/commits/sync", response_model=list[CommitResponse])
async def sync_commits_endpoint(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> list[CommitResponse]:
    await sync_repository_commits(db, repo, branch=repo["active_branch"], limit=50, detail_limit=20)
    commits = (
        await db.commits.find({"repository_id": repo["id"]})
        .sort("committed_at", -1)
        .limit(50)
        .to_list(length=50)
    )
    return [_serialize_commit(c) for c in commits]


@webhook_router.post("/github")
async def github_webhook(
    request: Request,
    db: DbDep,
    x_hub_signature_256: Annotated[str | None, Header()] = None,
    x_github_event: Annotated[str | None, Header()] = None,
    x_github_delivery: Annotated[str | None, Header()] = None,
) -> dict[str, str]:
    body = await request.body()
    if not verify_github_webhook_signature(body, x_hub_signature_256):
        raise ForbiddenError("Invalid GitHub webhook signature")

    if x_github_delivery:
        existing_job = await db.indexing_jobs.find_one(
            {"webhook_delivery_id": x_github_delivery}
        )
        if existing_job is not None:
            return {"status": "duplicate_ignored", "delivery_id": x_github_delivery}

    payload = json.loads(body.decode("utf-8"))
    repo_full_name = (payload.get("repository") or {}).get("full_name")
    if not repo_full_name:
        return {"status": "ignored", "reason": "missing_repository"}

    repo = await db.repositories.find_one({"full_name": repo_full_name})
    if repo is None:
        raise NotFoundError("Connected repository not found for webhook")

    if x_github_event == "push":
        ref = str(payload.get("ref") or "")
        branch = ref.removeprefix("refs/heads/") or repo["active_branch"]
        now = datetime.now(UTC)
        job_doc = {
            "id": await next_id(db, "indexing_jobs"),
            "repository_id": repo["id"],
            "branch": branch,
            "commit_sha": payload.get("after"),
            "status": "pending",
            "progress_percent": 0,
            "files_processed": 0,
            "files_total": 0,
            "chunks_created": 0,
            "incremental": True,
            "webhook_delivery_id": x_github_delivery,
            "error_message": None,
            "started_at": now,
            "completed_at": None,
            "created_at": now,
            "updated_at": now,
        }
        await db.indexing_jobs.insert_one(job_doc)
        await run_repository_indexing(db, repo, job_doc, incremental=True)
        return {"status": "indexed", "repository": repo["full_name"]}

    return {"status": "acknowledged", "event": x_github_event or "unknown"}

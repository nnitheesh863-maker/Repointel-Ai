from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import CurrentUserDep, OwnedRepositoryDep, get_current_user
from app.core.config import get_settings
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.mongo import DbDep
from app.ml.risk_model import train_and_predict_repository_risk
from app.schemas.auth import UserResponse
from app.schemas.intelligence import (
    EvaluationRunRequest,
    EvaluationRunResponse,
    OverviewAnalyticsResponse,
    PlatformSettingsResponse,
    RiskAnalyticsSummaryResponse,
    RiskPredictionResponse,
    SecurityFindingResponse,
    UserSettingsUpdateRequest,
)
from app.services.evaluation_service import run_repository_rag_evaluation

router = APIRouter(tags=["analytics_and_settings"], dependencies=[Depends(get_current_user)])


@router.get("/analytics/overview", response_model=OverviewAnalyticsResponse)
async def get_overview_analytics(
    current_user: CurrentUserDep,
    db: DbDep,
) -> OverviewAnalyticsResponse:
    repos = (
        await db.repositories.find({"owner_id": current_user["id"]})
        .sort("updated_at", -1)
        .to_list(length=200)
    )
    repo_ids = [r["id"] for r in repos]

    open_security = 0
    high_risk_count = 0
    recent_jobs: list[dict] = []
    pr_summary: list[dict] = []

    if repo_ids:
        open_security = await db.security_findings.count_documents(
            {"repository_id": {"$in": repo_ids}}
        )
        high_risk_count = await db.risk_predictions.count_documents(
            {"repository_id": {"$in": repo_ids}, "risk_category": {"$in": ["high", "critical"]}}
        )
        jobs = (
            await db.indexing_jobs.find({"repository_id": {"$in": repo_ids}})
            .sort("id", -1)
            .limit(6)
            .to_list(length=6)
        )
        recent_jobs = [
            {
                "id": j["id"],
                "repository_id": j["repository_id"],
                "branch": j["branch"],
                "status": j["status"],
                "progress_percent": j["progress_percent"],
                "chunks_created": j["chunks_created"],
                "created_at": j["created_at"].isoformat()
                if hasattr(j["created_at"], "isoformat")
                else str(j["created_at"]),
            }
            for j in jobs
        ]
        prs = (
            await db.pull_requests.find({"repository_id": {"$in": repo_ids}})
            .sort("id", -1)
            .limit(6)
            .to_list(length=6)
        )
        pr_summary = [
            {
                "id": p["id"],
                "pr_number": p["pr_number"],
                "title": p["title"],
                "state": p["state"],
                "risk_score": p.get("risk_score"),
                "risk_category": p.get("risk_category"),
            }
            for p in prs
        ]

    investigations = (
        await db.investigation_reports.find({"user_id": current_user["id"]})
        .sort("id", -1)
        .limit(5)
        .to_list(length=5)
    )

    settings = get_settings()
    return OverviewAnalyticsResponse(
        connected_repositories=len(repos),
        total_indexed_files=sum(int(r.get("total_files", 0)) for r in repos),
        total_indexed_chunks=sum(int(r.get("total_chunks", 0)) for r in repos),
        total_symbols=sum(int(r.get("total_symbols", 0)) for r in repos),
        open_security_findings=open_security,
        high_risk_files_count=high_risk_count,
        recent_repositories=[
            {
                "id": r["id"],
                "full_name": r["full_name"],
                "active_branch": r["active_branch"],
                "index_status": r["index_status"],
                "total_files": r.get("total_files", 0),
                "total_chunks": r.get("total_chunks", 0),
            }
            for r in repos[:6]
        ],
        recent_investigations=[
            {
                "id": inv["id"],
                "repository_id": inv["repository_id"],
                "title": inv["title"],
                "created_at": inv["created_at"].isoformat()
                if hasattr(inv["created_at"], "isoformat")
                else str(inv["created_at"]),
            }
            for inv in investigations
        ],
        recent_indexing_jobs=recent_jobs,
        pull_request_risk_summary=pr_summary,
        system_health={
            "api_status": "healthy",
            "llm_provider": current_user.get("llm_provider_override") or settings.llm_provider,
            "embedding_provider": current_user.get("embedding_provider_override")
            or settings.embedding_provider,
            "database_dialect": "mongodb_atlas",
        },
    )


@router.get("/analytics/risk", response_model=RiskAnalyticsSummaryResponse)
async def get_risk_analytics(
    current_user: CurrentUserDep,
    db: DbDep,
    repository_id: Annotated[int | None, Query(ge=1)] = None,
) -> RiskAnalyticsSummaryResponse:
    user_repos = await db.repositories.find({"owner_id": current_user["id"]}).to_list(length=200)
    owned_ids = [r["id"] for r in user_repos]
    if repository_id is not None:
        if repository_id not in owned_ids:
            return RiskAnalyticsSummaryResponse(
                repository_id=repository_id,
                model_status="not_yet_trained",
                model_name="none",
                evaluation_metrics=None,
                predictions=[],
            )
        target_ids = [repository_id]
    else:
        target_ids = owned_ids

    preds = (
        await db.risk_predictions.find({"repository_id": {"$in": target_ids}})
        .sort("risk_score", -1)
        .to_list(length=1000)
        if target_ids
        else []
    )
    if not preds:
        return RiskAnalyticsSummaryResponse(
            repository_id=repository_id,
            model_status="not_yet_trained",
            model_name="none",
            evaluation_metrics=None,
            predictions=[],
        )
    first = preds[0]
    return RiskAnalyticsSummaryResponse(
        repository_id=repository_id,
        model_status=first["model_status"],
        model_name=first["model_name"],
        evaluation_metrics=first.get("evaluation_metrics_json"),
        predictions=[RiskPredictionResponse.model_validate(p) for p in preds],
    )


@router.post("/repositories/{repository_id}/risk/train", response_model=RiskAnalyticsSummaryResponse)
async def train_risk_model(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> RiskAnalyticsSummaryResponse:
    model_status, model_name, eval_metrics, preds = await train_and_predict_repository_risk(db, repo)
    return RiskAnalyticsSummaryResponse(
        repository_id=repo["id"],
        model_status=model_status,
        model_name=model_name,
        evaluation_metrics=eval_metrics,
        predictions=[RiskPredictionResponse.model_validate(p) for p in preds],
    )


@router.get("/repositories/{repository_id}/security", response_model=list[SecurityFindingResponse])
async def list_security_findings(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> list[SecurityFindingResponse]:
    items = (
        await db.security_findings.find({"repository_id": repo["id"]})
        .sort("id", 1)
        .to_list(length=500)
    )
    return [SecurityFindingResponse.model_validate(item) for item in items]


@router.get("/evaluations", response_model=list[EvaluationRunResponse])
async def list_evaluations(
    current_user: CurrentUserDep,
    db: DbDep,
    repository_id: int | None = None,
) -> list[EvaluationRunResponse]:
    filt: dict[str, Any] = {"user_id": current_user["id"]}
    if repository_id is not None:
        filt["repository_id"] = repository_id
    runs = await db.evaluation_runs.find(filt).sort("id", -1).to_list(length=50)
    return [EvaluationRunResponse.model_validate(r) for r in runs]


@router.post("/evaluations/run", response_model=EvaluationRunResponse)
async def run_evaluation(
    payload: EvaluationRunRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> EvaluationRunResponse:
    repo = await db.repositories.find_one({"id": payload.repository_id})
    if repo is None:
        raise NotFoundError("Repository not found")
    if repo["owner_id"] != current_user["id"]:
        raise ForbiddenError("Access denied")
    run = await run_repository_rag_evaluation(db, repo, current_user["id"], top_k=payload.top_k)
    return EvaluationRunResponse.model_validate(run)


@router.get("/settings", response_model=PlatformSettingsResponse)
async def get_platform_settings(
    current_user: CurrentUserDep,
    db: DbDep,
) -> PlatformSettingsResponse:
    settings = get_settings()
    inst = await db.github_installations.find_one(
        {"user_id": current_user["id"], "is_active": True},
        sort=[("id", -1)],
    )

    return PlatformSettingsResponse(
        llm_provider=current_user.get("llm_provider_override") or settings.llm_provider,
        llm_model=current_user.get("llm_model_override") or settings.llm_model,
        embedding_provider=current_user.get("embedding_provider_override")
        or settings.embedding_provider,
        embedding_model=settings.embedding_model,
        github_oauth_configured=bool(settings.github_client_id and settings.github_client_secret),
        github_connected_account=inst["github_account_login"]
        if inst
        else current_user.get("github_username"),
        rate_limit_per_minute=settings.rate_limit_per_minute,
    )


@router.patch("/settings", response_model=UserResponse)
async def update_user_settings(
    payload: UserSettingsUpdateRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> UserResponse:
    updates: dict[str, Any] = {"updated_at": datetime.now(UTC)}
    if payload.full_name is not None:
        updates["full_name"] = payload.full_name.strip()
    if payload.llm_provider_override is not None:
        updates["llm_provider_override"] = payload.llm_provider_override or None
    if payload.llm_model_override is not None:
        updates["llm_model_override"] = payload.llm_model_override or None
    if payload.embedding_provider_override is not None:
        updates["embedding_provider_override"] = payload.embedding_provider_override or None

    await db.users.update_one({"id": current_user["id"]}, {"$set": updates})
    updated = await db.users.find_one({"id": current_user["id"]})
    return UserResponse.model_validate(updated)

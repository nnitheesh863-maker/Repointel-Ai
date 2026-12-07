from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path

from app.agents.graph import run_repository_agent
from app.api.dependencies import CurrentUserDep, get_current_user
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.mongo import DbDep, next_id
from app.schemas.intelligence import InvestigationCreateRequest, InvestigationReportResponse

router = APIRouter(
    prefix="/investigations",
    tags=["investigations"],
    dependencies=[Depends(get_current_user)],
)


@router.get("", response_model=list[InvestigationReportResponse])
async def list_investigations(
    current_user: CurrentUserDep,
    db: DbDep,
    repository_id: int | None = None,
) -> list[InvestigationReportResponse]:
    filt: dict[str, Any] = {"user_id": current_user["id"]}
    if repository_id is not None:
        filt["repository_id"] = repository_id
    items = await db.investigation_reports.find(filt).sort("id", -1).to_list(length=100)
    return [InvestigationReportResponse.model_validate(i) for i in items]


@router.post("", response_model=InvestigationReportResponse)
async def create_investigation(
    payload: InvestigationCreateRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> InvestigationReportResponse:
    repo = await db.repositories.find_one({"id": payload.repository_id})
    if repo is None:
        raise NotFoundError("Repository not found")
    if repo["owner_id"] != current_user["id"]:
        raise ForbiddenError("Access denied")

    state = await run_repository_agent(
        db=db,
        repository_id=repo["id"],
        question=f"Bug Investigation: {payload.symptom_or_error}",
        branch=repo["active_branch"],
        top_k=8,
        provider_override=current_user.get("llm_provider_override"),
        model_override=current_user.get("llm_model_override"),
        embedding_provider_override=current_user.get("embedding_provider_override"),
    )

    chunks = state["retrieved_chunks"]
    affected_files = list(dict.fromkeys(c.file_path for c in chunks))

    if affected_files:
        edges = await db.dependency_edges.find(
            {
                "repository_id": repo["id"],
                "$or": [
                    {"source_file_path": {"$in": affected_files}},
                    {"target_file_path": {"$in": affected_files}},
                ],
            }
        ).to_list(length=6)
        for edge in edges:
            tgt = edge.get("target_file_path")
            if tgt and tgt not in affected_files:
                affected_files.append(tgt)

    confirmed_findings = [
        {
            "file_path": c.file_path,
            "lines": f"L{c.start_line}-L{c.end_line}",
            "symbol": c.symbol_name,
            "detail": f"Matched code block ({c.retrieval_method}, rerank score {c.rerank_score:.2f})",
        }
        for c in chunks[:3]
    ]
    hypotheses = [
        {
            "hypothesis": (
                f"Inspect error handling and inputs around `{chunks[0].file_path}:L{chunks[0].start_line}-L{chunks[0].end_line}`"
                if chunks
                else "Insufficient indexed evidence; index repository first."
            ),
            "confidence": "medium" if chunks else "low",
        },
        {
            "hypothesis": (
                f"Check callers/dependencies across {len(affected_files)} linked file(s) for state or schema mismatch."
            ),
            "confidence": "medium" if len(affected_files) > 1 else "low",
        },
    ]
    recommendations = [
        f"Add a regression test targeting `{affected_files[0]}` reproducing: {payload.symptom_or_error[:120]}"
        if affected_files
        else "Index the repository before running a targeted reproduction.",
        "Verify boundary validation, null/None guards, and exception propagation along the traced call chain.",
    ]
    evidence = [
        {
            "file_path": c.file_path,
            "start_line": c.start_line,
            "end_line": c.end_line,
            "symbol_name": c.symbol_name,
            "snippet": c.content[:700],
        }
        for c in chunks[:5]
    ]

    now = datetime.now(UTC)
    report_doc = {
        "id": await next_id(db, "investigation_reports"),
        "repository_id": repo["id"],
        "user_id": current_user["id"],
        "title": payload.title.strip(),
        "symptom_or_error": payload.symptom_or_error.strip(),
        "confirmed_findings_json": confirmed_findings,
        "hypotheses_json": hypotheses,
        "affected_files_json": affected_files,
        "recommendations_json": recommendations,
        "evidence_json": evidence,
        "summary_markdown": state["final_answer"],
        "created_at": now,
        "updated_at": now,
    }
    await db.investigation_reports.insert_one(report_doc)
    return InvestigationReportResponse.model_validate(report_doc)


@router.get("/{investigation_id}", response_model=InvestigationReportResponse)
async def get_investigation(
    investigation_id: Annotated[int, Path(ge=1)],
    current_user: CurrentUserDep,
    db: DbDep,
) -> InvestigationReportResponse:
    report = await db.investigation_reports.find_one({"id": investigation_id})
    if report is None:
        raise NotFoundError("Investigation report not found")
    if report["user_id"] != current_user["id"]:
        raise ForbiddenError("Access denied")
    return InvestigationReportResponse.model_validate(report)

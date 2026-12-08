from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import OwnedRepositoryDep, get_current_user
from app.code_intelligence.dependency_analyzer import classify_architecture_layer
from app.core.exceptions import NotFoundError
from app.db.mongo import DbDep
from app.schemas.intelligence import (
    ArchitectureNode,
    ArchitectureOverviewResponse,
    CodeSymbolResponse,
    DependencyEdgeResponse,
    RepoFileDetail,
    RepoFileSummary,
)

router = APIRouter(
    prefix="/repositories",
    tags=["code_explorer"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/{repository_id}/files", response_model=list[RepoFileSummary])
async def list_repository_files(
    repo: OwnedRepositoryDep,
    db: DbDep,
    q: Annotated[str | None, Query(max_length=200)] = None,
    language: Annotated[str | None, Query(max_length=40)] = None,
) -> list[RepoFileSummary]:
    files = (
        await db.repository_files.find(
            {"repository_id": repo["id"], "branch": repo["active_branch"]}
        )
        .sort("path", 1)
        .to_list(length=5000)
    )
    if not files:
        files = (
            await db.repository_files.find({"repository_id": repo["id"]})
            .sort("path", 1)
            .to_list(length=5000)
        )
    if q:
        ql = q.lower()
        files = [f for f in files if ql in f["path"].lower()]
    if language:
        files = [f for f in files if f["language"].lower() == language.lower()]
    return [RepoFileSummary.model_validate(f) for f in files]


@router.get("/{repository_id}/files/content", response_model=RepoFileDetail)
async def get_repository_file_content(
    repo: OwnedRepositoryDep,
    db: DbDep,
    path: Annotated[str, Query(min_length=1, max_length=500)],
) -> RepoFileDetail:
    file_row = await db.repository_files.find_one(
        {"repository_id": repo["id"], "branch": repo["active_branch"], "path": path}
    )
    if file_row is None:
        file_row = await db.repository_files.find_one(
            {"repository_id": repo["id"], "path": path}
        )
    if file_row is None:
        raise NotFoundError(f"File '{path}' not found on branch '{repo['active_branch']}'")
    return RepoFileDetail.model_validate(file_row)


@router.get("/{repository_id}/symbols", response_model=list[CodeSymbolResponse])
async def list_repository_symbols(
    repo: OwnedRepositoryDep,
    db: DbDep,
    q: Annotated[str | None, Query(max_length=200)] = None,
    kind: Annotated[str | None, Query(max_length=40)] = None,
) -> list[CodeSymbolResponse]:
    symbols = (
        await db.code_symbols.find({"repository_id": repo["id"]})
        .sort([("file_path", 1), ("start_line", 1)])
        .to_list(length=5000)
    )
    if q:
        ql = q.lower()
        symbols = [s for s in symbols if ql in s["name"].lower() or ql in s["file_path"].lower()]
    if kind:
        symbols = [s for s in symbols if s["kind"] == kind]
    return [CodeSymbolResponse.model_validate(s) for s in symbols]


@router.get("/{repository_id}/dependencies", response_model=list[DependencyEdgeResponse])
async def list_repository_dependencies(
    repo: OwnedRepositoryDep,
    db: DbDep,
    file_path: Annotated[str | None, Query(max_length=500)] = None,
) -> list[DependencyEdgeResponse]:
    filt: dict[str, Any] = {"repository_id": repo["id"]}
    if file_path:
        filt["$or"] = [{"source_file_path": file_path}, {"target_file_path": file_path}]
    edges = await db.dependency_edges.find(filt).to_list(length=5000)
    return [DependencyEdgeResponse.model_validate(e) for e in edges]


@router.get("/{repository_id}/architecture", response_model=ArchitectureOverviewResponse)
async def get_repository_architecture(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> ArchitectureOverviewResponse:
    files = await db.repository_files.find(
        {"repository_id": repo["id"], "branch": repo["active_branch"]}
    ).to_list(length=5000)
    if not files:
        files = await db.repository_files.find({"repository_id": repo["id"]}).to_list(length=5000)
    edges = await db.dependency_edges.find({"repository_id": repo["id"]}).to_list(length=5000)

    in_deg: dict[str, int] = {}
    out_deg: dict[str, int] = {}
    for e in edges:
        src = e["source_file_path"]
        out_deg[src] = out_deg.get(src, 0) + 1
        tgt = e.get("target_file_path")
        if tgt:
            in_deg[tgt] = in_deg.get(tgt, 0) + 1

    layers: dict[str, int] = {}
    nodes: list[ArchitectureNode] = []
    entry_points: list[str] = []

    for f in files:
        fpath = f["path"]
        layer = classify_architecture_layer(fpath)
        layers[layer] = layers.get(layer, 0) + 1
        fname = fpath.rsplit("/", 1)[-1].lower()
        if fname in {"main.py", "app.py", "server.py", "index.ts", "index.tsx", "main.tsx", "app.tsx"}:
            entry_points.append(fpath)
        nodes.append(
            ArchitectureNode(
                id=fpath,
                label=fpath.rsplit("/", 1)[-1],
                layer=layer,
                language=f["language"],
                in_degree=in_deg.get(fpath, 0),
                out_degree=out_deg.get(fpath, 0),
                complexity=float(f.get("complexity_score", 1.0)),
            )
        )

    internal_edges = [DependencyEdgeResponse.model_validate(e) for e in edges if e.get("target_file_path")]
    summary = (
        f"Repository `{repo['full_name']}` contains {len(files)} indexed files across "
        f"{len(layers)} architectural layers with {len(internal_edges)} resolved internal dependency edges."
    )
    return ArchitectureOverviewResponse(
        repository_id=repo["id"],
        layers=layers,
        entry_points=entry_points[:10],
        nodes=nodes,
        edges=internal_edges,
        summary=summary,
    )

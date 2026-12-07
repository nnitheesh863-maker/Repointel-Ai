from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Path

from app.api.dependencies import CurrentUserDep, OwnedRepositoryDep, get_current_user
from app.code_intelligence.dependency_analyzer import classify_architecture_layer
from app.code_intelligence.security_scanner import scan_file_for_security_issues
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.mongo import DbDep
from app.schemas.intelligence import PullRequestResponse

router = APIRouter(tags=["pull_requests"], dependencies=[Depends(get_current_user)])


@router.get(
    "/repositories/{repository_id}/pull-requests",
    response_model=list[PullRequestResponse],
)
async def list_pull_requests(
    repo: OwnedRepositoryDep,
    db: DbDep,
) -> list[PullRequestResponse]:
    prs = (
        await db.pull_requests.find({"repository_id": repo["id"]})
        .sort("pr_number", -1)
        .to_list(length=100)
    )
    return [PullRequestResponse.model_validate(pr) for pr in prs]


@router.post(
    "/pull-requests/{pull_request_id}/analyze",
    response_model=PullRequestResponse,
)
async def analyze_pull_request(
    pull_request_id: Annotated[int, Path(ge=1)],
    current_user: CurrentUserDep,
    db: DbDep,
) -> PullRequestResponse:
    pr = await db.pull_requests.find_one({"id": pull_request_id})
    if pr is None:
        raise NotFoundError("Pull request not found")
    repo = await db.repositories.find_one({"id": pr["repository_id"]})
    if repo is None or repo["owner_id"] != current_user["id"]:
        raise ForbiddenError("Access denied")

    changed_files = pr.get("changed_files_json") or []
    changed_paths = [str(f.get("filename", "")) for f in changed_files if f.get("filename")]
    has_test_changes = any(
        "test" in p.lower() or p.lower().endswith((".spec.ts", ".spec.tsx", ".test.ts", ".test.tsx"))
        for p in changed_paths
    )
    missing_tests: list[str] = []
    if changed_paths and not has_test_changes:
        missing_tests = [
            p for p in changed_paths if classify_architecture_layer(p) in {"api", "services", "data", "ai_ml"}
        ][:6]

    affected_modules = sorted({classify_architecture_layer(p) for p in changed_paths})

    patch_findings = []
    for f in changed_files:
        fname = str(f.get("filename") or "")
        patch = str(f.get("patch") or "")
        if fname and patch:
            added_lines = "\n".join(
                ln[1:] for ln in patch.splitlines() if ln.startswith("+") and not ln.startswith("+++")
            )
            patch_findings.extend(scan_file_for_security_issues(fname, added_lines))

    dep_hits = 0
    if changed_paths:
        dep_hits = await db.dependency_edges.count_documents(
            {"repository_id": repo["id"], "target_file_path": {"$in": changed_paths}}
        )

    additions = int(pr.get("additions", 0))
    deletions = int(pr.get("deletions", 0))
    churn_factor = min(0.4, (additions + deletions) / 1200.0)
    test_penalty = 0.2 if missing_tests else 0.0
    sec_penalty = min(0.3, len(patch_findings) * 0.15)
    dep_factor = min(0.2, dep_hits * 0.04)
    score = round(min(0.98, 0.12 + churn_factor + test_penalty + sec_penalty + dep_factor), 3)

    category = (
        "critical"
        if score >= 0.7
        else "high"
        if score >= 0.45
        else "medium"
        if score >= 0.25
        else "low"
    )

    reasons = []
    if additions + deletions > 300:
        reasons.append(
            f"Large diff size (+{additions}/-{deletions} across {pr['changed_files_count']} files)."
        )
    if missing_tests:
        reasons.append(
            f"No accompanying test file modifications detected for {len(missing_tests)} core module file(s)."
        )
    if dep_hits:
        reasons.append(f"Modified files are imported by {dep_hits} downstream dependency edge(s).")
    if patch_findings:
        reasons.append(f"Static patch scan flagged {len(patch_findings)} potential security issue(s).")
    if not reasons:
        reasons.append("Scoped change with modest diff volume and low structural blast radius.")

    now = datetime.now(UTC)
    summary = (
        f"### PR #{pr['pr_number']}: {pr['title']}\n"
        f"- **Risk Score:** `{score:.2f}` ({category.upper()})\n"
        f"- **Affected Layers:** {', '.join(affected_modules) if affected_modules else 'none'}\n"
        f"- **Key Risk Factors:**\n" + "\n".join(f"  - {r}" for r in reasons)
    )
    await db.pull_requests.update_one(
        {"id": pr["id"]},
        {
            "$set": {
                "risk_score": score,
                "risk_category": category,
                "missing_tests_json": missing_tests,
                "affected_modules_json": affected_modules,
                "summary_markdown": summary,
                "analyzed_at": now,
                "updated_at": now,
            }
        },
    )
    updated = await db.pull_requests.find_one({"id": pr["id"]})
    return PullRequestResponse.model_validate(updated)

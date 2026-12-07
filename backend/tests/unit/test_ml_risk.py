from datetime import UTC, datetime, timedelta

import pytest

from app.ml.risk_model import train_and_predict_repository_risk
from tests.conftest import InMemoryAsyncDatabase


@pytest.mark.asyncio
async def test_ml_risk_model_trains_with_temporal_split_when_labels_sufficient() -> None:
    db = InMemoryAsyncDatabase()
    repo = {
        "id": 1,
        "owner_id": 1,
        "full_name": "acme/ml-repo",
        "name": "ml-repo",
        "github_owner": "acme",
        "active_branch": "main",
    }
    await db.repositories.insert_one(repo)

    file_paths = [f"src/mod_{i}.py" for i in range(8)]
    for idx, p in enumerate(file_paths):
        await db.repository_files.insert_one(
            {
                "id": idx + 1,
                "repository_id": 1,
                "branch": "main",
                "path": p,
                "language": "python",
                "content_hash": f"h{idx}",
                "line_count": 120 if idx < 4 else 25,
                "complexity_score": 9.5 if idx < 4 else 1.5,
                "content": "pass",
            }
        )

    base_dt = datetime.now(UTC) - timedelta(days=20)
    for c_idx in range(10):
        is_fix = c_idx % 2 == 0
        target_file = (
            file_paths[(c_idx // 2) % 4] if is_fix else file_paths[4 + ((c_idx // 2) % 4)]
        )
        await db.commits.insert_one(
            {
                "id": c_idx + 1,
                "repository_id": 1,
                "sha": f"sha-{c_idx}",
                "author_name": "dev",
                "message": "fix: resolve null crash" if is_fix else "chore: refactor docs",
                "committed_at": base_dt + timedelta(days=c_idx),
                "additions": 40 if is_fix else 8,
                "deletions": 15 if is_fix else 2,
                "files_changed": 1,
                "is_bug_fix": is_fix,
                "changed_paths_json": f'["{target_file}"]',
            }
        )

    status, model_name, metrics, preds = await train_and_predict_repository_risk(db, repo)
    assert status == "trained"
    assert "Ensemble" in model_name
    assert metrics is not None
    assert "pr_auc" in metrics
    assert "confusion_matrix" in metrics
    assert len(preds) == 8

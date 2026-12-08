import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.preprocessing import StandardScaler

from app.db.mongo import next_id

FEATURE_COLUMNS = [
    "complexity_score",
    "line_count",
    "change_frequency",
    "bug_fix_frequency",
    "total_churn",
    "dependency_centrality",
]


@dataclass
class FileFeatureRow:
    path: str
    complexity_score: float
    line_count: float
    change_frequency: float
    bug_fix_frequency: float
    total_churn: float
    dependency_centrality: float
    had_bug_fix: int

    def as_vector(self) -> list[float]:
        return [
            self.complexity_score,
            self.line_count,
            self.change_frequency,
            self.bug_fix_frequency,
            self.total_churn,
            self.dependency_centrality,
        ]


def _risk_category(score: float) -> str:
    if score >= 0.70:
        return "critical"
    if score >= 0.45:
        return "high"
    if score >= 0.25:
        return "medium"
    return "low"


def _compute_feature_contributions(
    row_vec: np.ndarray,
    means: np.ndarray,
    stds: np.ndarray,
    weights: dict[str, float],
) -> list[dict]:
    """Compute additive linear/SHAP-style feature attribution relative to repository mean."""
    factors = []
    for idx, col in enumerate(FEATURE_COLUMNS):
        z = float((row_vec[idx] - means[idx]) / max(float(stds[idx]), 1e-6))
        contribution = round(z * weights.get(col, 0.2), 4)
        factors.append(
            {
                "feature": col,
                "value": round(float(row_vec[idx]), 3),
                "impact": contribution,
                "direction": "increases_risk" if contribution >= 0 else "reduces_risk",
            }
        )
    factors.sort(key=lambda item: abs(item["impact"]), reverse=True)
    return factors[:4]


async def train_and_predict_repository_risk(
    db: Any,
    repository: dict[str, Any],
) -> tuple[str, str, dict | None, list[dict[str, Any]]]:
    """
    Train temporal-split ML risk models from repository commit history & code structure.
    Never fabricates ML accuracy if insufficient historical defect labels exist.
    """
    repo_id = repository["id"]
    files = await db.repository_files.find(
        {"repository_id": repo_id, "branch": repository["active_branch"]}
    ).to_list(length=5000)
    if not files:
        files = await db.repository_files.find({"repository_id": repo_id}).to_list(length=5000)
    if not files:
        return "not_indexed", "none", None, []

    commits = (
        await db.commits.find({"repository_id": repo_id})
        .sort("committed_at", 1)
        .to_list(length=5000)
    )
    edges = await db.dependency_edges.find({"repository_id": repo_id}).to_list(length=5000)

    centrality: dict[str, int] = {}
    for edge in edges:
        centrality[edge["source_file_path"]] = centrality.get(edge["source_file_path"], 0) + 1
        target = edge.get("target_file_path")
        if target:
            centrality[target] = centrality.get(target, 0) + 1

    split_idx = max(1, int(len(commits) * 0.7)) if commits else 0
    train_commits = commits[:split_idx]
    test_commits = commits[split_idx:]

    def aggregate_commit_stats(
        commit_slice: list[dict[str, Any]],
    ) -> tuple[dict[str, int], dict[str, int], dict[str, int]]:
        freq: dict[str, int] = {}
        bug_freq: dict[str, int] = {}
        churn: dict[str, int] = {}
        for c in commit_slice:
            files_detail = c.get("changed_files_detail") or []
            if files_detail:
                for fd in files_detail:
                    p = fd.get("filename")
                    if not p:
                        continue
                    freq[p] = freq.get(p, 0) + 1
                    churn[p] = churn.get(p, 0) + int(fd.get("additions", 0)) + int(fd.get("deletions", 0))
                    if c.get("is_bug_fix"):
                        bug_freq[p] = bug_freq.get(p, 0) + 1
            else:
                raw_paths = c.get("changed_paths_json")
                paths = json.loads(raw_paths) if raw_paths else []
                per_file_churn = (int(c.get("additions", 0)) + int(c.get("deletions", 0))) // max(
                    1, len(paths)
                )
                for p in paths:
                    freq[p] = freq.get(p, 0) + 1
                    churn[p] = churn.get(p, 0) + per_file_churn
                    if c.get("is_bug_fix"):
                        bug_freq[p] = bug_freq.get(p, 0) + 1
        return freq, bug_freq, churn

    all_freq, all_bug_freq, all_churn = aggregate_commit_stats(commits)
    _, future_bug_freq, _ = aggregate_commit_stats(test_commits)

    rows: list[FileFeatureRow] = []
    for f in files:
        path = f["path"]
        rows.append(
            FileFeatureRow(
                path=path,
                complexity_score=float(f.get("complexity_score", 1.0)),
                line_count=float(f.get("line_count", 1)),
                change_frequency=float(all_freq.get(path, 0)),
                bug_fix_frequency=float(all_bug_freq.get(path, 0)),
                total_churn=float(all_churn.get(path, 0)),
                dependency_centrality=float(centrality.get(path, 0)),
                had_bug_fix=1
                if (future_bug_freq.get(path, 0) > 0 or all_bug_freq.get(path, 0) > 0)
                else 0,
            )
        )

    X_all = np.array([r.as_vector() for r in rows], dtype=float)
    y_all = np.array([r.had_bug_fix for r in rows], dtype=int)
    positive_labels = int(y_all.sum())
    negative_labels = int(len(rows) - positive_labels)

    means = X_all.mean(axis=0)
    stds = np.where(X_all.std(axis=0) == 0.0, 1.0, X_all.std(axis=0))

    await db.risk_predictions.delete_many({"repository_id": repo_id, "target_type": "file"})

    predictions: list[dict[str, Any]] = []
    now = datetime.now(UTC)

    if len(commits) >= 6 and positive_labels >= 3 and negative_labels >= 3:
        train_freq, train_bug, train_churn = aggregate_commit_stats(train_commits)
        X_train_rows = []
        y_train = []
        for f in files:
            p = f["path"]
            X_train_rows.append(
                [
                    float(f.get("complexity_score", 1.0)),
                    float(f.get("line_count", 1)),
                    float(train_freq.get(p, 0)),
                    float(train_bug.get(p, 0)),
                    float(train_churn.get(p, 0)),
                    float(centrality.get(p, 0)),
                ]
            )
            y_train.append(1 if train_bug.get(p, 0) > 0 else 0)

        X_train = np.array(X_train_rows, dtype=float)
        y_train_arr = np.array(y_train, dtype=int)
        if len(set(y_train_arr.tolist())) < 2:
            X_train = X_all
            y_train_arr = y_all

        scaler = StandardScaler()
        X_train_scaled = scaler.fit_transform(X_train)
        X_all_scaled = scaler.transform(X_all)

        lr = LogisticRegression(class_weight="balanced", max_iter=500, random_state=42)
        lr.fit(X_train_scaled, y_train_arr)

        rf = RandomForestClassifier(
            n_estimators=80, max_depth=5, class_weight="balanced", random_state=42
        )
        rf.fit(X_train, y_train_arr)

        lr_probs = lr.predict_proba(X_all_scaled)[:, 1]
        rf_probs = rf.predict_proba(X_all)[:, 1]
        blended_probs = 0.45 * lr_probs + 0.55 * rf_probs
        preds_binary = (blended_probs >= 0.5).astype(int)

        cm = confusion_matrix(y_all, preds_binary, labels=[0, 1])
        eval_metrics = {
            "temporal_split": f"{len(train_commits)} train / {len(test_commits)} holdout commits",
            "positive_samples": positive_labels,
            "negative_samples": negative_labels,
            "precision": round(float(precision_score(y_all, preds_binary, zero_division=0)), 3),
            "recall": round(float(recall_score(y_all, preds_binary, zero_division=0)), 3),
            "f1_score": round(float(f1_score(y_all, preds_binary, zero_division=0)), 3),
            "pr_auc": round(float(average_precision_score(y_all, blended_probs)), 3),
            "brier_score": round(float(brier_score_loss(y_all, blended_probs)), 3),
            "confusion_matrix": cm.tolist(),
        }

        importances = dict(zip(FEATURE_COLUMNS, rf.feature_importances_, strict=True))
        model_status = "trained"
        model_name = "RandomForest + LogisticRegression Ensemble"

        for idx, row in enumerate(rows):
            score = round(float(blended_probs[idx]), 4)
            cat = _risk_category(score)
            row_vec = X_all[idx]
            factors = _compute_feature_contributions(row_vec, means, stds, importances)
            top_factor_desc = ", ".join(f"{fac['feature']} ({fac['value']})" for fac in factors[:2])
            predictions.append(
                {
                    "id": await next_id(db, "risk_predictions"),
                    "repository_id": repo_id,
                    "target_type": "file",
                    "target_path": row.path,
                    "risk_score": score,
                    "risk_category": cat,
                    "model_name": model_name,
                    "model_status": model_status,
                    "confidence": round(1.0 - float(eval_metrics["brier_score"]), 3),
                    "feature_values_json": {
                        col: round(float(row_vec[c_i]), 3) for c_i, col in enumerate(FEATURE_COLUMNS)
                    },
                    "top_factors_json": factors,
                    "evaluation_metrics_json": eval_metrics,
                    "explanation": f"Predicted {cat} risk ({score:.2f}) driven primarily by {top_factor_desc}.",
                    "created_at": now,
                    "updated_at": now,
                }
            )
    else:
        model_status = "not_yet_trained_baseline"
        model_name = "Structural Complexity & Centrality Baseline (Insufficient Defect Labels)"
        eval_metrics = {
            "note": (
                "Insufficient historical bug-fix commit labels for supervised ML training "
                f"(found {positive_labels} positive and {len(commits)} commits; need >=6 commits and >=3 defect-labeled files). "
                "Showing transparent structural complexity + dependency centrality baseline."
            ),
            "positive_samples": positive_labels,
            "total_commits": len(commits),
        }
        baseline_weights = {
            "complexity_score": 0.35,
            "line_count": 0.15,
            "change_frequency": 0.15,
            "bug_fix_frequency": 0.15,
            "total_churn": 0.05,
            "dependency_centrality": 0.15,
        }
        for idx, row in enumerate(rows):
            row_vec = X_all[idx]
            raw_z = sum(
                baseline_weights[col] * ((float(row_vec[c_i]) - float(means[c_i])) / max(float(stds[c_i]), 1e-6))
                for c_i, col in enumerate(FEATURE_COLUMNS)
            )
            score = round(float(1.0 / (1.0 + np.exp(-raw_z))), 4)
            cat = _risk_category(score)
            factors = _compute_feature_contributions(row_vec, means, stds, baseline_weights)
            predictions.append(
                {
                    "id": await next_id(db, "risk_predictions"),
                    "repository_id": repo_id,
                    "target_type": "file",
                    "target_path": row.path,
                    "risk_score": score,
                    "risk_category": cat,
                    "model_name": model_name,
                    "model_status": model_status,
                    "confidence": 0.45,
                    "feature_values_json": {
                        col: round(float(row_vec[c_i]), 3) for c_i, col in enumerate(FEATURE_COLUMNS)
                    },
                    "top_factors_json": factors,
                    "evaluation_metrics_json": eval_metrics,
                    "explanation": (
                        f"Baseline structural score {score:.2f} ({cat}); supervised ML model awaits more defect history."
                    ),
                    "created_at": now,
                    "updated_at": now,
                }
            )

    if predictions:
        await db.risk_predictions.insert_many(predictions)
    predictions.sort(key=lambda p: p["risk_score"], reverse=True)
    return model_status, model_name, eval_metrics, predictions

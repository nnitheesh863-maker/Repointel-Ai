from datetime import datetime

from sqlalchemy import (
    JSON,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class PullRequest(TimestampMixin, Base):
    __tablename__ = "pull_requests"
    __table_args__ = (
        UniqueConstraint("repository_id", "pr_number", name="uq_repo_pr_number"),
        Index("ix_pull_requests_repo_state", "repository_id", "state"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    pr_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(400), nullable=False)
    author: Mapped[str] = mapped_column(String(120), nullable=False)
    state: Mapped[str] = mapped_column(String(30), default="open", nullable=False)
    head_branch: Mapped[str] = mapped_column(String(150), default="", nullable=False)
    base_branch: Mapped[str] = mapped_column(String(150), default="main", nullable=False)
    html_url: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    additions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deletions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    changed_files_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    changed_files_json: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    summary_markdown: Mapped[str | None] = mapped_column(Text, nullable=True)
    risk_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    risk_category: Mapped[str | None] = mapped_column(String(30), nullable=True)
    missing_tests_json: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    affected_modules_json: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    analyzed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    repository: Mapped["Repository"] = relationship(back_populates="pull_requests")


class RiskPrediction(TimestampMixin, Base):
    __tablename__ = "risk_predictions"
    __table_args__ = (
        Index("ix_risk_predictions_repo_score", "repository_id", "risk_score"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_type: Mapped[str] = mapped_column(String(30), default="file", nullable=False)
    target_path: Mapped[str] = mapped_column(String(500), nullable=False)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    risk_category: Mapped[str] = mapped_column(String(30), nullable=False)
    model_name: Mapped[str] = mapped_column(String(80), nullable=False)
    model_status: Mapped[str] = mapped_column(String(40), default="trained", nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    feature_values_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    top_factors_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    evaluation_metrics_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)

    repository: Mapped["Repository"] = relationship(back_populates="risk_predictions")


class SecurityFinding(TimestampMixin, Base):
    __tablename__ = "security_findings"
    __table_args__ = (
        Index("ix_security_findings_repo_sev", "repository_id", "severity"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    line_number: Mapped[int] = mapped_column(Integer, nullable=False)
    rule_id: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    cwe_id: Mapped[str | None] = mapped_column(String(30), nullable=True)
    evidence_snippet: Mapped[str] = mapped_column(Text, nullable=False)
    remediation: Mapped[str] = mapped_column(Text, nullable=False)
    finding_status: Mapped[str] = mapped_column(String(30), default="confirmed", nullable=False)

    repository: Mapped["Repository"] = relationship(back_populates="security_findings")


class InvestigationReport(TimestampMixin, Base):
    __tablename__ = "investigation_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    symptom_or_error: Mapped[str] = mapped_column(Text, nullable=False)
    confirmed_findings_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    hypotheses_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    affected_files_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    recommendations_json: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    evidence_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    summary_markdown: Mapped[str] = mapped_column(Text, default="", nullable=False)

    repository: Mapped["Repository"] = relationship(back_populates="investigations")


class EvaluationRun(TimestampMixin, Base):
    __tablename__ = "evaluation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dataset_name: Mapped[str] = mapped_column(String(120), default="auto_repo_benchmark", nullable=False)
    total_cases: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    recall_at_k: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    mrr: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    citation_accuracy: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    answer_faithfulness: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    answer_correctness: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    avg_latency_ms: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    details_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)

    repository: Mapped["Repository"] = relationship(back_populates="evaluation_runs")

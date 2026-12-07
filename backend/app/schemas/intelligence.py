from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class RepoFileSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    path: str
    language: str
    module_name: str
    line_count: int
    size_bytes: int
    complexity_score: float


class RepoFileDetail(RepoFileSummary):
    content: str
    branch: str
    commit_sha: str | None = None


class CodeSymbolResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    file_path: str
    name: str
    qualified_name: str
    kind: str
    signature: str | None = None
    docstring: str | None = None
    start_line: int
    end_line: int
    complexity: int


class DependencyEdgeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source_file_path: str
    target_path_or_module: str
    target_file_path: str | None = None
    edge_type: str
    symbol_name: str | None = None
    line_number: int | None = None


class ArchitectureNode(BaseModel):
    id: str
    label: str
    layer: str
    language: str
    in_degree: int
    out_degree: int
    complexity: float


class ArchitectureOverviewResponse(BaseModel):
    repository_id: int
    layers: dict[str, int]
    entry_points: list[str]
    nodes: list[ArchitectureNode]
    edges: list[DependencyEdgeResponse]
    summary: str


class InvestigationCreateRequest(BaseModel):
    repository_id: int = Field(gt=0)
    title: str = Field(default="Bug investigation", min_length=2, max_length=255)
    symptom_or_error: str = Field(min_length=5, max_length=5000)


class InvestigationReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    title: str
    symptom_or_error: str
    confirmed_findings_json: list[dict]
    hypotheses_json: list[dict]
    affected_files_json: list[str]
    recommendations_json: list[str]
    evidence_json: list[dict]
    summary_markdown: str
    created_at: datetime


class PullRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    pr_number: int
    title: str
    author: str
    state: str
    head_branch: str
    base_branch: str
    html_url: str
    additions: int
    deletions: int
    changed_files_count: int
    changed_files_json: list[dict] | None = None
    summary_markdown: str | None = None
    risk_score: float | None = None
    risk_category: str | None = None
    missing_tests_json: list[str] | None = None
    affected_modules_json: list[str] | None = None
    analyzed_at: datetime | None = None


class SecurityFindingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    file_path: str
    line_number: int
    rule_id: str
    title: str
    severity: str
    cwe_id: str | None = None
    evidence_snippet: str
    remediation: str
    finding_status: str


class RiskPredictionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    target_type: str
    target_path: str
    risk_score: float
    risk_category: str
    model_name: str
    model_status: str
    confidence: float
    feature_values_json: dict
    top_factors_json: list[dict]
    evaluation_metrics_json: dict | None = None
    explanation: str
    created_at: datetime


class RiskAnalyticsSummaryResponse(BaseModel):
    repository_id: int | None = None
    model_status: str
    model_name: str
    evaluation_metrics: dict | None = None
    predictions: list[RiskPredictionResponse]


class OverviewAnalyticsResponse(BaseModel):
    connected_repositories: int
    total_indexed_files: int
    total_indexed_chunks: int
    total_symbols: int
    open_security_findings: int
    high_risk_files_count: int
    recent_repositories: list[dict]
    recent_investigations: list[dict]
    recent_indexing_jobs: list[dict]
    pull_request_risk_summary: list[dict]
    system_health: dict


class EvaluationRunRequest(BaseModel):
    repository_id: int = Field(gt=0)
    top_k: int = Field(default=5, ge=1, le=20)


class EvaluationRunResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    dataset_name: str
    total_cases: int
    recall_at_k: float
    mrr: float
    citation_accuracy: float
    answer_faithfulness: float
    answer_correctness: float
    avg_latency_ms: float
    details_json: list[dict]
    created_at: datetime


class UserSettingsUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    llm_provider_override: str | None = Field(default=None, max_length=40)
    llm_model_override: str | None = Field(default=None, max_length=120)
    embedding_provider_override: str | None = Field(default=None, max_length=40)


class PlatformSettingsResponse(BaseModel):
    llm_provider: str
    llm_model: str
    embedding_provider: str
    embedding_model: str
    github_oauth_configured: bool
    github_connected_account: str | None = None
    rate_limit_per_minute: int

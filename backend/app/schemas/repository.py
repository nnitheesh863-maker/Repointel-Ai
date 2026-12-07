from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class RepositoryConnectRequest(BaseModel):
    full_name: str = Field(
        min_length=3,
        max_length=255,
        description="GitHub repository in owner/repo format or local directory identifier",
    )
    branch: str | None = Field(default=None, max_length=120)
    local_path: str | None = Field(default=None, max_length=500)


class BranchSwitchRequest(BaseModel):
    branch: str = Field(min_length=1, max_length=120)


class TriggerIndexRequest(BaseModel):
    branch: str | None = Field(default=None, max_length=120)
    incremental: bool = False


class RepositoryBranchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    head_sha: str
    is_default: bool


class RepositoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    full_name: str
    name: str
    github_owner: str
    description: str | None = None
    html_url: str
    default_branch: str
    active_branch: str
    is_private: bool
    primary_language: str | None = None
    stars_count: int
    index_status: str
    last_indexed_at: datetime | None = None
    last_indexed_commit: str | None = None
    last_error: str | None = None
    total_files: int
    total_chunks: int
    total_symbols: int
    created_at: datetime
    updated_at: datetime


class RepositoryDetailResponse(RepositoryResponse):
    branches: list[RepositoryBranchResponse] = Field(default_factory=list)


class CommitFileChange(BaseModel):
    filename: str
    status: str = "modified"
    additions: int = 0
    deletions: int = 0


class CommitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    sha: str
    author_name: str
    author_email: str | None = None
    message: str
    committed_at: datetime
    additions: int
    deletions: int
    files_changed: int
    is_bug_fix: bool
    html_url: str | None = None
    changed_paths: list[str] = Field(default_factory=list)
    changed_files_detail: list[CommitFileChange] = Field(default_factory=list)


class IndexingJobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    branch: str
    commit_sha: str | None = None
    status: str
    progress_percent: int
    files_processed: int
    files_total: int
    chunks_created: int
    incremental: bool
    error_message: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime

from sqlalchemy import Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, EmbeddingVector, TimestampMixin


class RepositoryFile(TimestampMixin, Base):
    __tablename__ = "repository_files"
    __table_args__ = (
        UniqueConstraint("repository_id", "branch", "path", name="uq_repo_branch_file_path"),
        Index("ix_repo_files_repo_lang", "repository_id", "language"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    branch: Mapped[str] = mapped_column(String(150), nullable=False)
    path: Mapped[str] = mapped_column(String(500), nullable=False)
    language: Mapped[str] = mapped_column(String(50), default="text", nullable=False)
    module_name: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    commit_sha: Mapped[str | None] = mapped_column(String(64), nullable=True)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    line_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    complexity_score: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)

    repository: Mapped["Repository"] = relationship(back_populates="files")
    chunks: Mapped[list["CodeChunk"]] = relationship(
        back_populates="file", cascade="all, delete-orphan"
    )
    symbols: Mapped[list["CodeSymbol"]] = relationship(
        back_populates="file", cascade="all, delete-orphan"
    )


class CodeChunk(TimestampMixin, Base):
    __tablename__ = "code_chunks"
    __table_args__ = (
        UniqueConstraint(
            "repository_id",
            "branch",
            "file_path",
            "start_line",
            "end_line",
            "content_hash",
            name="uq_code_chunk_identity",
        ),
        Index("ix_code_chunks_repo_file", "repository_id", "file_path"),
        Index("ix_code_chunks_repo_symbol", "repository_id", "symbol_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_id: Mapped[int] = mapped_column(
        ForeignKey("repository_files.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    branch: Mapped[str] = mapped_column(String(150), nullable=False)
    commit_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    language: Mapped[str] = mapped_column(String(50), nullable=False)
    chunk_type: Mapped[str] = mapped_column(String(40), default="module", nullable=False)
    symbol_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    parent_module: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    start_line: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    token_estimate: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingVector(384), nullable=True)

    file: Mapped["RepositoryFile"] = relationship(back_populates="chunks")


class CodeSymbol(TimestampMixin, Base):
    __tablename__ = "code_symbols"
    __table_args__ = (
        Index("ix_code_symbols_repo_name", "repository_id", "name"),
        Index("ix_code_symbols_repo_kind", "repository_id", "kind"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_id: Mapped[int] = mapped_column(
        ForeignKey("repository_files.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    qualified_name: Mapped[str] = mapped_column(String(500), nullable=False)
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    signature: Mapped[str | None] = mapped_column(String(500), nullable=True)
    docstring: Mapped[str | None] = mapped_column(Text, nullable=True)
    start_line: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[int] = mapped_column(Integer, nullable=False)
    complexity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    file: Mapped["RepositoryFile"] = relationship(back_populates="symbols")


class DependencyEdge(TimestampMixin, Base):
    __tablename__ = "dependency_edges"
    __table_args__ = (
        UniqueConstraint(
            "repository_id",
            "source_file_path",
            "target_path_or_module",
            "edge_type",
            name="uq_dependency_edge",
        ),
        Index("ix_dependency_edges_repo_source", "repository_id", "source_file_path"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    target_path_or_module: Mapped[str] = mapped_column(String(500), nullable=False)
    target_file_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    edge_type: Mapped[str] = mapped_column(String(40), default="import", nullable=False)
    symbol_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    line_number: Mapped[int | None] = mapped_column(Integer, nullable=True)

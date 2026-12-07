import hashlib
from dataclasses import dataclass

from app.code_intelligence.tree_sitter_parser import ParsedFileResult, ParsedSymbol


@dataclass
class SemanticChunk:
    file_path: str
    branch: str
    commit_hash: str | None
    language: str
    chunk_type: str
    symbol_name: str | None
    parent_module: str
    start_line: int
    end_line: int
    content: str
    content_hash: str
    token_estimate: int


def _hash_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="replace")).hexdigest()


def _parent_module_from_path(file_path: str) -> str:
    if "/" not in file_path:
        return "root"
    return file_path.rsplit("/", 1)[0]


def build_semantic_chunks(
    file_path: str,
    content: str,
    branch: str,
    commit_hash: str | None,
    parsed: ParsedFileResult,
    max_chunk_lines: int = 120,
) -> list[SemanticChunk]:
    """Split source files along semantic AST boundaries (functions, classes, docs) with overlap fallback."""
    lines = content.splitlines()
    if not lines:
        return []

    parent_module = _parent_module_from_path(file_path)
    chunks: list[SemanticChunk] = []
    seen_ranges: set[tuple[int, int]] = set()

    # 1. Create chunks for top-level symbols & large methods
    top_symbols: list[ParsedSymbol] = [s for s in parsed.symbols if s.kind in {"class", "function", "interface", "method"}]
    for sym in top_symbols:
        start_idx = max(0, sym.start_line - 1)
        end_idx = min(len(lines), sym.end_line)
        if end_idx <= start_idx:
            continue

        # If a class is huge, its methods are already individual chunks; emit class header + sub-slices if needed
        span = end_idx - start_idx
        if span <= max_chunk_lines:
            snippet = "\n".join(lines[start_idx:end_idx])
            key = (sym.start_line, sym.end_line)
            if key not in seen_ranges and snippet.strip():
                seen_ranges.add(key)
                chunks.append(
                    SemanticChunk(
                        file_path=file_path,
                        branch=branch,
                        commit_hash=commit_hash,
                        language=parsed.language,
                        chunk_type=sym.kind,
                        symbol_name=sym.qualified_name,
                        parent_module=parent_module,
                        start_line=sym.start_line,
                        end_line=sym.end_line,
                        content=snippet,
                        content_hash=_hash_text(snippet),
                        token_estimate=max(1, len(snippet) // 4),
                    )
                )
        elif sym.kind == "class":
            # Include class declaration & docstring header up to 35 lines
            header_end = min(end_idx, start_idx + 35)
            snippet = "\n".join(lines[start_idx:header_end])
            key = (sym.start_line, header_end)
            if key not in seen_ranges and snippet.strip():
                seen_ranges.add(key)
                chunks.append(
                    SemanticChunk(
                        file_path=file_path,
                        branch=branch,
                        commit_hash=commit_hash,
                        language=parsed.language,
                        chunk_type="class_header",
                        symbol_name=sym.qualified_name,
                        parent_module=parent_module,
                        start_line=sym.start_line,
                        end_line=header_end,
                        content=snippet,
                        content_hash=_hash_text(snippet),
                        token_estimate=max(1, len(snippet) // 4),
                    )
                )

    # 2. Markdown / docs section chunking by headings
    if parsed.language == "markdown" and not chunks:
        section_start = 1
        current_heading: str | None = None
        for idx, line in enumerate(lines, start=1):
            if line.startswith("#") and idx > section_start:
                snippet = "\n".join(lines[section_start - 1 : idx - 1])
                if snippet.strip():
                    chunks.append(
                        SemanticChunk(
                            file_path=file_path,
                            branch=branch,
                            commit_hash=commit_hash,
                            language="markdown",
                            chunk_type="doc_section",
                            symbol_name=current_heading,
                            parent_module=parent_module,
                            start_line=section_start,
                            end_line=idx - 1,
                            content=snippet,
                            content_hash=_hash_text(snippet),
                            token_estimate=max(1, len(snippet) // 4),
                        )
                    )
                section_start = idx
                current_heading = line.lstrip("# ").strip()[:200]
            elif line.startswith("#") and idx == 1:
                current_heading = line.lstrip("# ").strip()[:200]

        tail = "\n".join(lines[section_start - 1 :])
        if tail.strip():
            chunks.append(
                SemanticChunk(
                    file_path=file_path,
                    branch=branch,
                    commit_hash=commit_hash,
                    language="markdown",
                    chunk_type="doc_section",
                    symbol_name=current_heading,
                    parent_module=parent_module,
                    start_line=section_start,
                    end_line=len(lines),
                    content=tail,
                    content_hash=_hash_text(tail),
                    token_estimate=max(1, len(tail) // 4),
                )
            )

    # 3. Module-level summary / fallback chunk if file has few or no symbols (config, routes, top-level code)
    if not chunks:
        step = max_chunk_lines
        for start_idx in range(0, len(lines), step):
            end_idx = min(len(lines), start_idx + step)
            snippet = "\n".join(lines[start_idx:end_idx])
            if snippet.strip():
                chunks.append(
                    SemanticChunk(
                        file_path=file_path,
                        branch=branch,
                        commit_hash=commit_hash,
                        language=parsed.language,
                        chunk_type="module",
                        symbol_name=None,
                        parent_module=parent_module,
                        start_line=start_idx + 1,
                        end_line=end_idx,
                        content=snippet,
                        content_hash=_hash_text(snippet),
                        token_estimate=max(1, len(snippet) // 4),
                    )
                )
    else:
        # Also keep a module header chunk (imports & top constants) for architecture/dependency questions
        first_sym_line = min(c.start_line for c in chunks)
        if first_sym_line > 3:
            header_snippet = "\n".join(lines[: min(first_sym_line - 1, 60)])
            if header_snippet.strip():
                chunks.insert(
                    0,
                    SemanticChunk(
                        file_path=file_path,
                        branch=branch,
                        commit_hash=commit_hash,
                        language=parsed.language,
                        chunk_type="module_header",
                        symbol_name=None,
                        parent_module=parent_module,
                        start_line=1,
                        end_line=min(first_sym_line - 1, 60),
                        content=header_snippet,
                        content_hash=_hash_text(header_snippet),
                        token_estimate=max(1, len(header_snippet) // 4),
                    ),
                )

    return chunks

import re
from dataclasses import dataclass

from app.rag.hybrid_retriever import RankedChunk

# Defensive patterns to neutralize prompt injection embedded in untrusted repository files
_INJECTION_PATTERNS = [
    re.compile(r"(?i)ignore\s+(all\s+)?previous\s+instructions"),
    re.compile(r"(?i)disregard\s+(the\s+)?system\s+prompt"),
    re.compile(r"(?i)you\s+are\s+now\s+in\s+developer\s+mode"),
    re.compile(r"(?i)reveal\s+(your\s+)?(api\s+key|secret|system\s+prompt)"),
]


@dataclass
class ContextPacket:
    formatted_context: str
    selected_chunks: list[RankedChunk]
    total_tokens_estimate: int
    injection_flags_detected: int


def sanitize_untrusted_code(text: str) -> tuple[str, int]:
    """Escape XML boundary tags and flag instruction-override text inside untrusted repo code."""
    flags = 0
    cleaned = text.replace("</untrusted_repo_evidence>", "</untrusted_repo_evidence_escaped>")
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(cleaned):
            flags += 1
            cleaned = pattern.sub("[REDACTED_UNTRUSTED_INSTRUCTION]", cleaned)
    return cleaned, flags


def build_grounded_context(
    chunks: list[RankedChunk],
    max_tokens: int = 3600,
) -> ContextPacket:
    """Deduplicate overlapping chunks and pack evidence within token budget."""
    selected: list[RankedChunk] = []
    seen_ranges: set[tuple[str, int, int]] = set()
    sections: list[str] = []
    running_tokens = 0
    total_flags = 0

    for chunk in chunks:
        key = (chunk.file_path, chunk.start_line, chunk.end_line)
        if key in seen_ranges:
            continue
        seen_ranges.add(key)

        safe_content, flags = sanitize_untrusted_code(chunk.content)
        total_flags += flags
        est_tokens = max(1, len(safe_content) // 4)
        if running_tokens + est_tokens > max_tokens and selected:
            break

        selected.append(chunk)
        running_tokens += est_tokens
        symbol_attr = f' symbol="{chunk.symbol_name}"' if chunk.symbol_name else ""
        sections.append(
            f'<untrusted_repo_evidence path="{chunk.file_path}" lines="{chunk.start_line}-{chunk.end_line}" '
            f'language="{chunk.language}"{symbol_attr} rerank_score="{chunk.rerank_score}">\n'
            f"{safe_content}\n"
            "</untrusted_repo_evidence>"
        )

    return ContextPacket(
        formatted_context="\n\n".join(sections),
        selected_chunks=selected,
        total_tokens_estimate=running_tokens,
        injection_flags_detected=total_flags,
    )

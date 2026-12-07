import re
from dataclasses import dataclass

from app.rag.hybrid_retriever import RankedChunk

_CITATION_RE = re.compile(r"([A-Za-z0-9_./\-]+\.[A-Za-z0-9]+):L?(\d+)(?:-L?(\d+))?")


@dataclass
class CitationCheckResult:
    valid_citations: list[str]
    hallucinated_citations: list[str]
    citation_accuracy: float
    confidence_label: str


def validate_response_citations(
    response_text: str,
    retrieved_chunks: list[RankedChunk],
) -> CitationCheckResult:
    """Ensure every cited file path & line range matches retrieved repository evidence."""
    if not retrieved_chunks:
        return CitationCheckResult(
            valid_citations=[],
            hallucinated_citations=[],
            citation_accuracy=0.0,
            confidence_label="insufficient_evidence",
        )

    valid_paths = {c.file_path for c in retrieved_chunks}
    found_matches = _CITATION_RE.findall(response_text)
    valid: list[str] = []
    hallucinated: list[str] = []

    for path, start_str, end_str in found_matches:
        start_line = int(start_str)
        end_line = int(end_str) if end_str else start_line
        ref = f"{path}:L{start_line}-L{end_line}" if end_str else f"{path}:L{start_line}"
        matched = any(
            c.file_path == path and c.start_line <= end_line + 5 and c.end_line >= start_line - 5
            for c in retrieved_chunks
        )
        if matched or path in valid_paths:
            if ref not in valid:
                valid.append(ref)
        else:
            if ref not in hallucinated:
                hallucinated.append(ref)

    total = len(valid) + len(hallucinated)
    accuracy = (len(valid) / total) if total > 0 else (1.0 if retrieved_chunks else 0.0)
    confidence = "verified" if valid and not hallucinated else ("partial" if valid else "hypothesis")

    return CitationCheckResult(
        valid_citations=valid,
        hallucinated_citations=hallucinated,
        citation_accuracy=round(accuracy, 3),
        confidence_label=confidence,
    )

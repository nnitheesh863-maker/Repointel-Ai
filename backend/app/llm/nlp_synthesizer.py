import re

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.rag.context_builder import ContextPacket
from app.rag.hybrid_retriever import RankedChunk

_GREETING_RE = re.compile(
    r"^\s*(hi+|hello+|hey+|good\s+(morning|afternoon|evening)|who\s+are\s+you|what\s+can\s+you\s+do|help)\b[!?.\s]*$",
    re.IGNORECASE,
)
_DEF_RE = re.compile(
    r"^\s*(?:async\s+)?(?:def|class|export\s+(?:async\s+)?function|export\s+interface|export\s+const|function)\s+([A-Za-z0-9_]+)"
)
_ROUTE_RE = re.compile(r"@(?:router|app)\.(get|post|put|patch|delete)\(\s*[\"']([^\"']+)[\"']")
_DOCSTRING_RE = re.compile(r'"""([\s\S]*?)"""|\'\'\'([\s\S]*?)\'\'\'')


def _is_greeting_or_meta(question: str) -> bool:
    return bool(_GREETING_RE.match(question.strip()))


def _extract_chunk_facts(chunk: RankedChunk) -> dict[str, object]:
    """Extract signatures, docstrings, API routes, and comments from a code chunk."""
    lines = chunk.content.splitlines()
    signatures: list[str] = []
    routes: list[str] = []
    comments: list[str] = []

    doc_match = _DOCSTRING_RE.search(chunk.content)
    docstring = ""
    if doc_match:
        raw_doc = (doc_match.group(1) or doc_match.group(2) or "").strip()
        docstring = " ".join(ln.strip() for ln in raw_doc.splitlines() if ln.strip())[:220]

    for ln in lines:
        stripped = ln.strip()
        if not stripped:
            continue
        route_m = _ROUTE_RE.search(stripped)
        if route_m:
            routes.append(f"{route_m.group(1).upper()} {route_m.group(2)}")
        def_m = _DEF_RE.match(stripped)
        if def_m:
            signatures.append(stripped.rstrip("{:")[:110])
        elif stripped.startswith(("#", "//")) and len(stripped) > 4:
            comments.append(stripped.lstrip("#/ ").strip())

    return {
        "docstring": docstring,
        "signatures": signatures[:3],
        "routes": routes[:3],
        "comments": comments[:2],
    }


def _select_salient_window(question: str, chunk: RankedChunk, window: int = 22) -> tuple[int, str]:
    """Use TF-IDF cosine similarity to locate the most question-relevant lines inside a chunk."""
    lines = chunk.content.splitlines()
    if len(lines) <= window:
        return chunk.start_line, chunk.content

    candidate_lines = [ln.strip() or "empty" for ln in lines]
    try:
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), lowercase=True)
        matrix = vectorizer.fit_transform([question, *candidate_lines])
        sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
        best_idx = int(sims.argmax()) if sims.size > 0 else 0
    except Exception:
        best_idx = 0

    half = window // 2
    start_offset = max(0, min(len(lines) - window, best_idx - half))
    snippet = "\n".join(lines[start_offset : start_offset + window])
    return chunk.start_line + start_offset, snippet


def _rank_evidence_sentences(question: str, chunks: list[RankedChunk]) -> list[str]:
    """Score non-trivial prose/comment/signature statements across retrieved chunks via TF-IDF."""
    candidates: list[tuple[str, RankedChunk]] = []
    for chunk in chunks[:6]:
        facts = _extract_chunk_facts(chunk)
        doc = str(facts["docstring"])
        if doc:
            candidates.append((doc, chunk))
        for sig in facts["signatures"]:  # type: ignore[attr-defined]
            candidates.append((str(sig), chunk))
        for cmt in facts["comments"]:  # type: ignore[attr-defined]
            candidates.append((str(cmt), chunk))

    if not candidates:
        return []

    texts = [c[0] for c in candidates]
    try:
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
        matrix = vectorizer.fit_transform([question, *texts])
        sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
        ordered = sorted(range(len(candidates)), key=lambda idx: float(sims[idx]), reverse=True)
        return [candidates[idx][0] for idx in ordered[:4]]
    except Exception:
        return texts[:4]


def _describe_chunk_in_plain_english(chunk: RankedChunk) -> str:
    facts = _extract_chunk_facts(chunk)
    cite = f"`{chunk.file_path}:L{chunk.start_line}-L{chunk.end_line}`"
    sym = f" (`{chunk.symbol_name}`)" if chunk.symbol_name else ""

    details: list[str] = []
    routes: list[str] = facts["routes"]  # type: ignore[assignment]
    sigs: list[str] = facts["signatures"]  # type: ignore[assignment]
    doc = str(facts["docstring"])
    comments: list[str] = facts["comments"]  # type: ignore[assignment]

    if doc:
        details.append(doc)
    if routes:
        details.append(f"exposes route(s) {', '.join(f'`{r}`' for r in routes)}")
    if sigs and not doc:
        details.append(f"defines `{sigs[0]}`")
    if not details and comments:
        details.append(comments[0])
    if not details:
        first_non_empty = next((ln.strip() for ln in chunk.content.splitlines() if ln.strip()), "")
        details.append(f"contains `{first_non_empty[:120]}`" if first_non_empty else "provides supporting logic")

    return f"- **{cite}**{sym}: {'; '.join(details)}."


def synthesize_chatgpt_nlp_answer(
    question: str,
    intent: str,
    packet: ContextPacket,
    specialist_notes: list[str],
) -> str:
    """
    Generate a conversational, ChatGPT-style natural-language engineering explanation
    from retrieved repository code chunks, AST symbols, and specialist metadata using TF-IDF NLP.
    """
    chunks = packet.selected_chunks
    clean_q = question.strip()

    if _is_greeting_or_meta(clean_q):
        return (
            "Hello! I am **REPOINTEL AI**. Ask a direct question about this repository's files, symbols, commits, or architecture.\n\n"
            "### Verified Findings\n"
            "- Ready to answer questions strictly from the active repository index."
        )

    if not chunks and not specialist_notes:
        return (
            "### Verified Findings\n"
            f"- No indexed code or commit records matched *{clean_q}*."
        )

    lines: list[str] = []
    q_lower = clean_q.lower()
    is_broad = intent == "repository_understanding" and "commit" not in q_lower
    wants_code_snippet = any(
        phrase in q_lower
        for phrase in ("show code", "code snippet", "source code", "show me the code", "print code", "example code")
    )
    chunk_limit = 4 if is_broad else 2

    if chunks:
        top = chunks[0]
        distinct_files = list(dict.fromkeys(c.file_path for c in chunks[:chunk_limit]))
        top_symbols = list(dict.fromkeys(c.symbol_name for c in chunks[:chunk_limit] if c.symbol_name))[:3]
        salient = _rank_evidence_sentences(clean_q, chunks[:chunk_limit])

        sym_phrase = (
            f" (`{', '.join(top_symbols)}`)"
            if top_symbols
            else ""
        )
        file_phrase = ", ".join(f"`{fp}`" for fp in distinct_files[:2])
        opening = f"Based on the repository's indexed source code, this is handled in {file_phrase}{sym_phrase}."
        if salient:
            opening += f" Key detail: {salient[0]}."
        lines.extend([opening, ""])

    lines.append("### Verified Findings")
    if chunks:
        for chunk in chunks[:chunk_limit]:
            lines.append(_describe_chunk_in_plain_english(chunk))

    if specialist_notes:
        lines.extend(specialist_notes[:5])

    if chunks and wants_code_snippet:
        top = chunks[0]
        win_start, win_code = _select_salient_window(clean_q, top, window=16)
        lines.extend(
            [
                "",
                f"From `{top.file_path}:L{top.start_line}-L{top.end_line}` (line {win_start}):",
                f"```{top.language}",
                win_code,
                "```",
            ]
        )

    return "\n".join(lines)
